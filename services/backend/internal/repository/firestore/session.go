package firestore

import (
	"context"
	"time"

	fs "cloud.google.com/go/firestore"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

// Firestore deletes a session some time after expiresAt (infrastructure/env/backend.tf).
type sessionDocument struct {
	UserID    string    `firestore:"userId"`
	ExpiresAt time.Time `firestore:"expiresAt"`
}

var _ repository.SessionRepository = (*SessionRepository)(nil)

type SessionRepository struct {
	client   *fs.Client
	sessions *fs.CollectionRef
}

func NewSessionRepository(client *fs.Client) *SessionRepository {
	return &SessionRepository{client: client, sessions: client.Collection("sessions")}
}

func (r *SessionRepository) Get(ctx context.Context, id string) (entity.Session, error) {
	doc, err := r.sessions.Doc(id).Get(ctx)
	if err != nil {
		return entity.Session{}, notFound(err)
	}
	var stored sessionDocument
	if err := doc.DataTo(&stored); err != nil {
		return entity.Session{}, err
	}
	return entity.Session{ID: id, UserID: stored.UserID, ExpiresAt: stored.ExpiresAt}, nil
}

func (r *SessionRepository) Create(ctx context.Context, session entity.Session) error {
	_, err := r.sessions.Doc(session.ID).Create(ctx, sessionDocument{UserID: session.UserID, ExpiresAt: session.ExpiresAt})
	return err
}

func (r *SessionRepository) Renew(ctx context.Context, session entity.Session) error {
	_, err := r.sessions.Doc(session.ID).Update(ctx, []fs.Update{{Path: "expiresAt", Value: session.ExpiresAt}})
	return notFound(err)
}

func (r *SessionRepository) Delete(ctx context.Context, id string) error {
	_, err := r.sessions.Doc(id).Delete(ctx)
	return err
}

func (r *SessionRepository) DeleteOwned(ctx context.Context, userID string) error {
	return deleteWhere(ctx, r.client, r.sessions.Where("userId", "==", userID))
}

// deleteWhere deletes every document the query finds.
func deleteWhere(ctx context.Context, client *fs.Client, query fs.Query) error {
	docs, err := query.Select().Documents(ctx).GetAll()
	if err != nil {
		return err
	}
	writer := client.BulkWriter(ctx)
	defer writer.End()
	jobs := make([]*fs.BulkWriterJob, 0, len(docs))
	for _, doc := range docs {
		job, err := writer.Delete(doc.Ref)
		if err != nil {
			return err
		}
		jobs = append(jobs, job)
	}
	writer.Flush()
	for _, job := range jobs {
		if _, err := job.Results(); err != nil {
			return err
		}
	}
	return nil
}
