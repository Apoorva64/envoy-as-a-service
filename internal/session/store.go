package session

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"sync"
	"time"
)

// Tokens is the server-side token set returned by the OIDC provider.
type Tokens struct {
	AccessToken  string
	RefreshToken string
	IDToken      string
	Expiry       time.Time
	Subject      string
	Email        string
	Name         string
	Groups       []string
}

// Session is stored server-side; the browser only holds the opaque random ID.
// RefreshToken never leaves the server.
type Session struct {
	ID           string
	CSRF         string
	Subject      string
	Email        string
	Name         string
	Groups       []string
	AccessToken  string
	RefreshToken string
	IDToken      string
	TokenExpiry  time.Time
	CreatedAt    time.Time
	LastSeen     time.Time
	ExpiresAt    time.Time
}

// AuthTransaction holds the one-time PKCE, state and nonce for a login.
type AuthTransaction struct {
	State        string
	Nonce        string
	PKCEVerifier string
	ReturnTo     string
	ExpiresAt    time.Time
}

// Store is a concurrency-safe in-memory session and login-transaction store.
// A production multi-replica deployment can replace it with a shared store
// that preserves the same opaque-cookie and server-side refresh semantics.
type Store struct {
	mu       sync.Mutex
	sessions map[string]*Session
	txs      map[string]*AuthTransaction
	now      func() time.Time
	rand     func([]byte) (int, error)
}

// NewStore creates an empty session store.
func NewStore() *Store {
	return &Store{
		sessions: map[string]*Session{},
		txs:      map[string]*AuthTransaction{},
		now:      time.Now,
		rand:     rand.Read,
	}
}

func (s *Store) currentTime() time.Time {
	if s.now != nil {
		return s.now()
	}
	return time.Now()
}

func (s *Store) randomBytes(n int) ([]byte, error) {
	buf := make([]byte, n)
	r := s.rand
	if r == nil {
		r = rand.Read
	}
	if _, err := r(buf); err != nil {
		return nil, err
	}
	return buf, nil
}

func (s *Store) randomToken(n int) (string, error) {
	buf, err := s.randomBytes(n)
	if err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

// NewTransaction creates a fresh opaque transaction ID and authorization
// parameters. The browser receives only the transaction ID in a short-lived
// HttpOnly cookie.
func (s *Store) NewTransaction(returnTo string, ttl time.Duration) (txID string, tx *AuthTransaction, err error) {
	txID, err = s.randomToken(32)
	if err != nil {
		return "", nil, err
	}
	state, err := s.randomToken(32)
	if err != nil {
		return "", nil, err
	}
	nonce, err := s.randomToken(32)
	if err != nil {
		return "", nil, err
	}
	verifier, err := s.randomToken(64)
	if err != nil {
		return "", nil, err
	}
	tx = &AuthTransaction{
		State:        state,
		Nonce:        nonce,
		PKCEVerifier: verifier,
		ReturnTo:     returnTo,
		ExpiresAt:    s.currentTime().Add(ttl),
	}
	now := s.currentTime()
	s.mu.Lock()
	defer s.mu.Unlock()
	for id, existing := range s.txs {
		if now.After(existing.ExpiresAt) {
			delete(s.txs, id)
		}
	}
	s.txs[txID] = tx
	return txID, tx, nil
}

// ConsumeTransaction removes and returns a transaction exactly once.
func (s *Store) ConsumeTransaction(txID string) (*AuthTransaction, bool) {
	now := s.currentTime()
	s.mu.Lock()
	defer s.mu.Unlock()
	tx, ok := s.txs[txID]
	if !ok {
		return nil, false
	}
	delete(s.txs, txID)
	if now.After(tx.ExpiresAt) {
		return nil, false
	}
	copyTx := *tx
	return &copyTx, true
}

// CreateSession stores tokens under a fresh opaque session ID.
func (s *Store) CreateSession(tokens Tokens, ttl time.Duration) (Session, error) {
	id, err := s.randomToken(32)
	if err != nil {
		return Session{}, err
	}
	csrf, err := s.randomToken(32)
	if err != nil {
		return Session{}, err
	}
	now := s.currentTime()
	sess := &Session{
		ID:           id,
		CSRF:         csrf,
		Subject:      tokens.Subject,
		Email:        tokens.Email,
		Name:         tokens.Name,
		Groups:       append([]string(nil), tokens.Groups...),
		AccessToken:  tokens.AccessToken,
		RefreshToken: tokens.RefreshToken,
		IDToken:      tokens.IDToken,
		TokenExpiry:  tokens.Expiry,
		CreatedAt:    now,
		LastSeen:     now,
		ExpiresAt:    now.Add(ttl),
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for sid, existing := range s.sessions {
		if now.After(existing.ExpiresAt) {
			delete(s.sessions, sid)
		}
	}
	s.sessions[id] = sess
	out := *sess
	out.Groups = append([]string(nil), sess.Groups...)
	return out, nil
}

// GetSession returns a copy of an active session.
func (s *Store) GetSession(id string) (Session, bool) {
	if id == "" {
		return Session{}, false
	}
	now := s.currentTime()
	s.mu.Lock()
	defer s.mu.Unlock()
	sess, ok := s.sessions[id]
	if !ok {
		return Session{}, false
	}
	if now.After(sess.ExpiresAt) {
		delete(s.sessions, id)
		return Session{}, false
	}
	sess.LastSeen = now
	out := *sess
	out.Groups = append([]string(nil), sess.Groups...)
	return out, true
}

// UpdateTokens rotates tokens after a successful server-side refresh and
// extends the browser session according to the configured TTL.
func (s *Store) UpdateTokens(id string, tokens Tokens, ttl time.Duration) (Session, bool) {
	now := s.currentTime()
	s.mu.Lock()
	defer s.mu.Unlock()
	sess, ok := s.sessions[id]
	if !ok || now.After(sess.ExpiresAt) {
		if ok {
			delete(s.sessions, id)
		}
		return Session{}, false
	}
	sess.AccessToken = tokens.AccessToken
	sess.IDToken = tokens.IDToken
	if tokens.RefreshToken != "" {
		sess.RefreshToken = tokens.RefreshToken
	}
	sess.TokenExpiry = tokens.Expiry
	if tokens.Email != "" {
		sess.Email = tokens.Email
	}
	if tokens.Name != "" {
		sess.Name = tokens.Name
	}
	if len(tokens.Groups) > 0 {
		sess.Groups = append([]string(nil), tokens.Groups...)
	}
	sess.LastSeen = now
	sess.ExpiresAt = now.Add(ttl)
	out := *sess
	out.Groups = append([]string(nil), sess.Groups...)
	return out, true
}

// DeleteSession removes a session immediately.
func (s *Store) DeleteSession(id string) {
	if id == "" {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.sessions, id)
}

// PKCEChallenge computes the S256 code challenge for a verifier.
func PKCEChallenge(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}
