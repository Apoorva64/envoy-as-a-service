package session

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
)

type tokenContextKey struct{}

// KubernetesProxy forwards same-origin requests to one fixed regional
// Kubernetes API server, replacing any client credential with the session's
// short-lived user token and stripping impersonation/forwarding headers.
type KubernetesProxy struct {
	target    *url.URL
	transport http.RoundTripper
	proxy     *httputil.ReverseProxy
}

// NewKubernetesProxy creates the fixed-target reverse proxy.
func NewKubernetesProxy(rawTarget string, transport http.RoundTripper) (*KubernetesProxy, error) {
	target, err := url.Parse(rawTarget)
	if err != nil || target.Scheme == "" || target.Host == "" {
		return nil, fmt.Errorf("invalid Kubernetes API URL")
	}
	if target.User != nil {
		return nil, fmt.Errorf("Kubernetes API URL must not contain user info")
	}
	if transport == nil {
		return nil, fmt.Errorf("Kubernetes transport is required")
	}
	kp := &KubernetesProxy{target: target, transport: transport}
	kp.proxy = &httputil.ReverseProxy{
		Rewrite:        kp.rewrite,
		Transport:      transport,
		FlushInterval:  -1, // preserve watches and streamed responses
		ErrorHandler:   kp.errorHandler,
		ModifyResponse: nil,
	}
	return kp, nil
}

func (p *KubernetesProxy) ServeHTTP(w http.ResponseWriter, r *http.Request, bearerToken string) {
	ctx := context.WithValue(r.Context(), tokenContextKey{}, bearerToken)
	p.proxy.ServeHTTP(w, r.WithContext(ctx))
}

func (p *KubernetesProxy) rewrite(pr *httputil.ProxyRequest) {
	pr.SetURL(p.target)
	pr.Out.Host = p.target.Host
	sanitizeAPIHeaders(pr.Out.Header)
	token, _ := pr.In.Context().Value(tokenContextKey{}).(string)
	if token != "" {
		pr.Out.Header.Set("Authorization", "Bearer "+token)
	}
	// Never forward browser cookies or client forwarding/impersonation hints
	// to the API server.
	pr.Out.Header.Del("Cookie")
}

func sanitizeAPIHeaders(h http.Header) {
	for key := range h {
		lower := strings.ToLower(key)
		switch {
		case lower == "authorization",
			lower == "cookie",
			lower == "forwarded",
			lower == "x-real-ip",
			lower == "proxy-authorization",
			lower == "x-original-url",
			lower == "x-rewrite-url",
			strings.HasPrefix(lower, "impersonate-"),
			strings.HasPrefix(lower, "x-remote-"),
			strings.HasPrefix(lower, "x-forwarded-"):
			h.Del(key)
		}
	}
	// Also remove headers named by Connection (hop-by-hop headers should be
	// stripped by ReverseProxy, but a malicious request may try to preserve
	// spoofed headers through this mechanism).
	for _, value := range h.Values("Connection") {
		for _, name := range strings.Split(value, ",") {
			if name = strings.TrimSpace(name); name != "" {
				sanitizeHeaderName(h, name)
			}
		}
	}
}

func sanitizeHeaderName(h http.Header, name string) {
	lower := strings.ToLower(name)
	if lower == "authorization" || lower == "cookie" || lower == "forwarded" ||
		lower == "x-real-ip" || strings.HasPrefix(lower, "impersonate-") ||
		strings.HasPrefix(lower, "x-remote-") || strings.HasPrefix(lower, "x-forwarded-") {
		h.Del(name)
	}
}

func (p *KubernetesProxy) errorHandler(w http.ResponseWriter, r *http.Request, err error) {
	if r.Context().Err() != nil {
		// Client cancellation: do not attempt to write a misleading upstream
		// error; the connection is already gone.
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusBadGateway)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": "kubernetes_unavailable"})
}

// Do performs a direct, fixed-target Kubernetes API request with the supplied
// per-user bearer token. The caller is responsible for validating resource
// names/paths and for never pointing at a client-supplied URL.
func (p *KubernetesProxy) Do(ctx context.Context, method, path string, query url.Values, body []byte, contentType, token string) (*http.Response, error) {
	if p == nil || p.target == nil || p.transport == nil {
		return nil, fmt.Errorf("Kubernetes API is not configured")
	}
	if !strings.HasPrefix(path, "/") {
		return nil, fmt.Errorf("Kubernetes API path must be absolute")
	}
	base := strings.TrimRight(p.target.String(), "/")
	rawURL := base + path
	if len(query) > 0 {
		rawURL += "?" + query.Encode()
	}
	req, err := http.NewRequestWithContext(ctx, method, rawURL, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Host = p.target.Host
	req.Header.Set("Accept", "application/json")
	if body != nil && contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	return p.transport.RoundTrip(req)
}
