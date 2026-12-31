package entity

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"time"
)

const (
	// SessionLifetime is how long a session lasts after the last visit (ACCOUNTS-4).
	SessionLifetime = 90 * 24 * time.Hour
	// sessionRenewal spares a write on every request: a visit this soon after the last renewal doesn't count.
	sessionRenewal = time.Hour
)

type Session struct {
	// ID is a hash of the key in the browser's cookie, so reading the database signs nobody in.
	ID        string
	UserID    string
	ExpiresAt time.Time
}

// NewSession returns a session and the key that opens it, which is kept nowhere else.
func NewSession(userID string, now time.Time) (Session, string) {
	key := rand.Text()
	return Session{ID: SessionID(key), UserID: userID, ExpiresAt: now.Add(SessionLifetime)}, key
}

func SessionID(key string) string {
	hash := sha256.Sum256([]byte(key))
	return hex.EncodeToString(hash[:])
}

func (s Session) Expired(now time.Time) bool {
	return !now.Before(s.ExpiresAt)
}

// Renewed returns the session as a visit now leaves it, and whether that differs enough to save.
func (s Session) Renewed(now time.Time) (Session, bool) {
	expiresAt := now.Add(SessionLifetime)
	if expiresAt.Sub(s.ExpiresAt) < sessionRenewal {
		return s, false
	}
	s.ExpiresAt = expiresAt
	return s, true
}
