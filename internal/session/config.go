// Package session implements the optional edge portal browser session service:
// OIDC authorization-code + PKCE sign-in, server-side refresh credentials,
// secure cookies, CSRF-protected renewal/logout and a fixed-target Kubernetes
// reverse proxy that forwards a short-lived per-user credential.
package session

import (
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

const (
	// DefaultSessionCookie carries the opaque server-side session identifier.
	DefaultSessionCookie = "edge_portal_session"
	// DefaultTransactionCookie binds an authorization request to the browser.
	DefaultTransactionCookie = "edge_portal_tx"
	// DefaultSessionTTL is the authenticated browser session lifetime.
	DefaultSessionTTL = 8 * time.Hour
	// DefaultTransactionTTL is the login transaction lifetime.
	DefaultTransactionTTL = 10 * time.Minute
	// DefaultRefreshLeeway refreshes a user token before it expires.
	DefaultRefreshLeeway = 30 * time.Second
)

// Config configures the optional browser session service.
type Config struct {
	ListenAddr      string
	Issuer          string
	ClientID        string
	ClientSecret    string
	RedirectURL     string
	Scopes          []string
	PostLoginPath   string
	SessionTTL      time.Duration
	TransactionTTL  time.Duration
	SecureCookies   bool
	KubeAPIURL      string
	KubeCAFile      string
	KubeTokenSource string // access_token (default) or id_token
	// AllowInsecureIssuer and AllowInsecureKubeAPI exist only for local tests
	// and disposable development clusters. Production must use https.
	AllowInsecureIssuer  bool
	AllowInsecureKubeAPI bool
}

// Normalize applies defaults and validates the service configuration.
func (c *Config) Normalize() error {
	if c.ListenAddr == "" {
		c.ListenAddr = ":8084"
	}
	if !c.SecureCookies && !c.AllowInsecureIssuer {
		return fmt.Errorf("secure cookies are required outside local insecure development")
	}
	if len(c.Scopes) == 0 {
		c.Scopes = []string{"openid", "profile", "email", "offline_access"}
	}
	if c.PostLoginPath == "" {
		c.PostLoginPath = "/"
	}
	if !strings.HasPrefix(c.PostLoginPath, "/") || strings.HasPrefix(c.PostLoginPath, "//") {
		return fmt.Errorf("post-login path must be a local absolute path")
	}
	if c.SessionTTL <= 0 {
		c.SessionTTL = DefaultSessionTTL
	}
	if c.TransactionTTL <= 0 {
		c.TransactionTTL = DefaultTransactionTTL
	}
	if c.KubeTokenSource == "" {
		c.KubeTokenSource = "access_token"
	}
	if c.KubeTokenSource != "access_token" && c.KubeTokenSource != "id_token" {
		return fmt.Errorf("kube token source must be access_token or id_token")
	}
	if c.Issuer == "" || c.ClientID == "" || c.RedirectURL == "" {
		return fmt.Errorf("issuer, client ID and redirect URL are required")
	}
	if err := validateURL(c.Issuer, c.AllowInsecureIssuer, "issuer"); err != nil {
		return err
	}
	if err := validateURL(c.RedirectURL, c.AllowInsecureIssuer, "redirect URL"); err != nil {
		return err
	}
	if c.KubeAPIURL != "" {
		if err := validateURL(c.KubeAPIURL, c.AllowInsecureKubeAPI, "Kubernetes API URL"); err != nil {
			return err
		}
		if c.KubeTokenSource != "access_token" && c.KubeTokenSource != "id_token" {
			return fmt.Errorf("invalid Kubernetes token source")
		}
	}
	return nil
}

func validateURL(raw string, allowInsecure bool, label string) error {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme == "" || u.Host == "" {
		return fmt.Errorf("%s must be an absolute URL", label)
	}
	if u.Scheme != "https" && !(allowInsecure && u.Scheme == "http") {
		return fmt.Errorf("%s must use https", label)
	}
	if u.User != nil {
		return fmt.Errorf("%s must not contain user info", label)
	}
	return nil
}

// NewKubeTransport builds a fixed-target Kubernetes API transport. It never
// reads proxy settings from the request and never disables TLS verification.
func NewKubeTransport(cfg Config) (*http.Transport, error) {
	if cfg.KubeAPIURL == "" {
		return nil, fmt.Errorf("Kubernetes API URL is not configured")
	}
	pool, err := x509.SystemCertPool()
	if err != nil || pool == nil {
		pool = x509.NewCertPool()
	}
	if cfg.KubeCAFile != "" {
		pemBytes, err := os.ReadFile(cfg.KubeCAFile)
		if err != nil {
			return nil, fmt.Errorf("read Kubernetes CA file: %w", err)
		}
		if !pool.AppendCertsFromPEM(pemBytes) {
			return nil, fmt.Errorf("Kubernetes CA file contains no certificates")
		}
	}
	transport := &http.Transport{
		Proxy:               nil,
		ForceAttemptHTTP2:   true,
		MaxIdleConns:        100,
		IdleConnTimeout:     90 * time.Second,
		TLSHandshakeTimeout: 10 * time.Second,
		TLSClientConfig: &tls.Config{
			MinVersion: tls.VersionTLS12,
			RootCAs:    pool,
		},
	}
	return transport, nil
}
