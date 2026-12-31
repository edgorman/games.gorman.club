package devauth

import (
	"context"
	"testing"
)

type nextVerifier struct{}

func (nextVerifier) Verify(context.Context, string) (string, error) { return "google-account", nil }

func TestTokenVerifier(t *testing.T) {
	for _, tt := range []struct {
		name, token, want string
		verifier          TokenVerifier
		wantErr           bool
	}{
		{name: "the fixed token", token: "dev", want: "dev"},
		{name: "a named account", token: "dev:ann", want: "ann"},
		{name: "an empty name", token: "dev:", wantErr: true},
		{name: "another token", token: "something", wantErr: true},
		{name: "another token with Google behind", token: "something", verifier: TokenVerifier{Next: nextVerifier{}}, want: "google-account"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			got, err := tt.verifier.Verify(t.Context(), tt.token)
			if got != tt.want || (err != nil) != tt.wantErr {
				t.Errorf("Verify(%q) = %q, %v; want %q (error: %v)", tt.token, got, err, tt.want, tt.wantErr)
			}
		})
	}
}
