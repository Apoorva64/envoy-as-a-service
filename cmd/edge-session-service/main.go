package main

import (
	"context"
	"errors"
	"flag"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"edge.example.com/platform/internal/session"
)

func env(key, fallback string) string {
	if value, ok := os.LookupEnv(key); ok {
		return value
	}
	return fallback
}

func envBool(key string, fallback bool) bool {
	value, ok := os.LookupEnv(key)
	if !ok {
		return fallback
	}
	parsed, err := strconv.ParseBool(value)
	if err != nil {
		return fallback
	}
	return parsed
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo}))
	slog.SetDefault(logger)

	var cfg session.Config
	var sessionTTL, transactionTTL time.Duration
	flag.StringVar(&cfg.ListenAddr, "listen-addr", env("LISTEN_ADDR", ":8084"), "HTTP listen address")
	flag.StringVar(&cfg.Issuer, "issuer", env("OIDC_ISSUER", ""), "OIDC issuer URL")
	flag.StringVar(&cfg.ClientID, "client-id", env("OIDC_CLIENT_ID", ""), "OIDC client ID")
	flag.StringVar(&cfg.ClientSecret, "client-secret", env("OIDC_CLIENT_SECRET", ""), "OIDC client secret (prefer OIDC_CLIENT_SECRET environment)")
	flag.StringVar(&cfg.RedirectURL, "redirect-url", env("OIDC_REDIRECT_URL", ""), "OIDC redirect URL for /auth/callback")
	flag.StringVar(&cfg.PostLoginPath, "post-login-path", env("POST_LOGIN_PATH", "/"), "Local path to redirect to after sign-in")
	flag.DurationVar(&sessionTTL, "session-ttl", session.DefaultSessionTTL, "Browser session lifetime")
	flag.DurationVar(&transactionTTL, "transaction-ttl", session.DefaultTransactionTTL, "Login transaction lifetime")
	flag.BoolVar(&cfg.SecureCookies, "secure-cookies", envBool("SECURE_COOKIES", true), "Set Secure on session and transaction cookies")
	flag.StringVar(&cfg.KubeAPIURL, "kube-api-url", env("KUBE_API_URL", ""), "Fixed regional Kubernetes API URL for the same-origin proxy (empty disables proxy)")
	flag.StringVar(&cfg.KubeCAFile, "kube-ca-file", env("KUBE_CA_FILE", ""), "PEM CA bundle for the Kubernetes API server")
	flag.StringVar(&cfg.KubeTokenSource, "kube-token-source", env("KUBE_TOKEN_SOURCE", "access_token"), "Per-user credential forwarded to Kubernetes: access_token or id_token")
	flag.BoolVar(&cfg.AllowInsecureIssuer, "allow-insecure-issuer", envBool("ALLOW_INSECURE_ISSUER", false), "Allow http OIDC endpoints for disposable local development only")
	flag.BoolVar(&cfg.AllowInsecureKubeAPI, "allow-insecure-kube-api", envBool("ALLOW_INSECURE_KUBE_API", false), "Allow http Kubernetes API URL for disposable local development only")
	scopes := flag.String("scopes", env("OIDC_SCOPES", "openid,profile,email,offline_access"), "Comma-separated OIDC scopes")
	flag.Parse()

	cfg.SessionTTL = sessionTTL
	cfg.TransactionTTL = transactionTTL
	if raw := strings.TrimSpace(*scopes); raw != "" {
		for _, scope := range strings.Split(raw, ",") {
			if scope = strings.TrimSpace(scope); scope != "" {
				cfg.Scopes = append(cfg.Scopes, scope)
			}
		}
	}
	if err := cfg.Normalize(); err != nil {
		logger.Error("invalid configuration", "error", err)
		os.Exit(2)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	provider, err := session.NewOIDCProvider(ctx, cfg)
	if err != nil {
		logger.Error("OIDC discovery failed", "error", err)
		os.Exit(1)
	}
	var kube *session.KubernetesProxy
	if cfg.KubeAPIURL != "" {
		transport, err := session.NewKubeTransport(cfg)
		if err != nil {
			logger.Error("Kubernetes proxy configuration failed", "error", err)
			os.Exit(1)
		}
		kube, err = session.NewKubernetesProxy(cfg.KubeAPIURL, transport)
		if err != nil {
			logger.Error("Kubernetes proxy configuration failed", "error", err)
			os.Exit(1)
		}
	}
	server, err := session.NewServer(cfg, provider, session.NewStore(), kube)
	if err != nil {
		logger.Error("session server configuration failed", "error", err)
		os.Exit(1)
	}

	httpServer := &http.Server{
		Addr:              cfg.ListenAddr,
		Handler:           server.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
		// No WriteTimeout: watches and streamed responses need long-lived
		// connections. Request contexts and upstream cancellation bound them.
	}
	errCh := make(chan error, 1)
	go func() {
		logger.Info("starting edge session service", "listen", cfg.ListenAddr, "kubernetesProxy", kube != nil)
		errCh <- httpServer.ListenAndServe()
	}()
	select {
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = httpServer.Shutdown(shutdownCtx)
	case err := <-errCh:
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("session service stopped", "error", err)
			os.Exit(1)
		}
	}
}
