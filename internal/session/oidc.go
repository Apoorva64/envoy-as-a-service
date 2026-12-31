package session

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

// OIDCProvider wraps discovery, OAuth2 authorization-code with PKCE, token
// verification and server-side refresh.
type OIDCProvider struct {
	provider *oidc.Provider
	oauth2   oauth2.Config
	verifier *oidc.IDTokenVerifier
}

type idTokenClaims struct {
	Nonce             string   `json:"nonce"`
	Email             string   `json:"email"`
	Name              string   `json:"name"`
	PreferredUsername string   `json:"preferred_username"`
	Groups            []string `json:"groups"`
}

// NewOIDCProvider performs OpenID discovery once and validates the provider
// endpoints.
func NewOIDCProvider(ctx context.Context, cfg Config) (*OIDCProvider, error) {
	discoveryCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	provider, err := oidc.NewProvider(discoveryCtx, cfg.Issuer)
	if err != nil {
		return nil, fmt.Errorf("OIDC discovery failed: %w", err)
	}
	endpoints := provider.Endpoint()
	if endpoints.AuthURL == "" || endpoints.TokenURL == "" {
		return nil, fmt.Errorf("OIDC discovery did not return authorization and token endpoints")
	}
	if !cfg.AllowInsecureIssuer {
		if !strings.HasPrefix(endpoints.AuthURL, "https://") || !strings.HasPrefix(endpoints.TokenURL, "https://") {
			return nil, fmt.Errorf("OIDC authorization and token endpoints must use https")
		}
	}
	return &OIDCProvider{
		provider: provider,
		oauth2: oauth2.Config{
			ClientID:     cfg.ClientID,
			ClientSecret: cfg.ClientSecret,
			Endpoint:     endpoints,
			RedirectURL:  cfg.RedirectURL,
			Scopes:       append([]string(nil), cfg.Scopes...),
		},
		verifier: provider.Verifier(&oidc.Config{ClientID: cfg.ClientID}),
	}, nil
}

// AuthCodeURL returns the provider authorization URL with state, nonce and
// S256 PKCE challenge.
func (p *OIDCProvider) AuthCodeURL(state, nonce, verifier string) string {
	return p.oauth2.AuthCodeURL(
		state,
		oauth2.SetAuthURLParam("nonce", nonce),
		oauth2.S256ChallengeOption(verifier),
	)
}

// Exchange redeems an authorization code using the PKCE verifier and verifies
// the ID token signature and nonce.
func (p *OIDCProvider) Exchange(ctx context.Context, code, pkceVerifier, expectedNonce string) (Tokens, error) {
	token, err := p.oauth2.Exchange(ctx, code, oauth2.VerifierOption(pkceVerifier))
	if err != nil {
		return Tokens{}, fmt.Errorf("authorization code exchange failed: %w", err)
	}
	return p.tokensFromOAuth2(ctx, token, expectedNonce, false)
}

// Refresh renews tokens server-side using the refresh token. The refresh token
// is never returned to the browser.
func (p *OIDCProvider) Refresh(ctx context.Context, refreshToken string) (Tokens, error) {
	if refreshToken == "" {
		return Tokens{}, fmt.Errorf("no refresh token is available")
	}
	source := p.oauth2.TokenSource(ctx, &oauth2.Token{RefreshToken: refreshToken})
	token, err := source.Token()
	if err != nil {
		return Tokens{}, fmt.Errorf("token refresh failed: %w", err)
	}
	return p.tokensFromOAuth2(ctx, token, "", true)
}

func (p *OIDCProvider) tokensFromOAuth2(ctx context.Context, token *oauth2.Token, expectedNonce string, allowMissingIDToken bool) (Tokens, error) {
	rawIDToken, ok := token.Extra("id_token").(string)
	if !ok || rawIDToken == "" {
		if allowMissingIDToken {
			return Tokens{
				AccessToken:  token.AccessToken,
				RefreshToken: token.RefreshToken,
				Expiry:       token.Expiry,
			}, nil
		}
		return Tokens{}, fmt.Errorf("OIDC token response did not include an id_token")
	}
	idToken, err := p.verifier.Verify(ctx, rawIDToken)
	if err != nil {
		return Tokens{}, fmt.Errorf("ID token verification failed: %w", err)
	}
	var claims idTokenClaims
	if err := idToken.Claims(&claims); err != nil {
		return Tokens{}, fmt.Errorf("parse ID token claims: %w", err)
	}
	if expectedNonce != "" && claims.Nonce != expectedNonce {
		return Tokens{}, fmt.Errorf("ID token nonce mismatch")
	}
	name := claims.Name
	if name == "" {
		name = claims.PreferredUsername
	}
	refreshToken := token.RefreshToken
	if refreshToken == "" {
		// Returning an empty refresh token means "keep the existing one" during
		// refresh, which preserves the original grant when providers omit it.
		refreshToken = ""
	}
	return Tokens{
		AccessToken:  token.AccessToken,
		RefreshToken: refreshToken,
		IDToken:      rawIDToken,
		Expiry:       token.Expiry,
		Subject:      idToken.Subject,
		Email:        claims.Email,
		Name:         name,
		Groups:       append([]string(nil), claims.Groups...),
	}, nil
}
