package firestore

import (
	"context"
	"time"

	fs "cloud.google.com/go/firestore"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

type userDocument struct {
	Username  string    `firestore:"username"`
	CreatedAt time.Time `firestore:"createdAt"`
	UpdatedAt time.Time `firestore:"updatedAt"`
}

// usernameDocument, keyed by the username in lower case, is what makes a username unique.
type usernameDocument struct {
	UserID string `firestore:"userId"`
}

func documentToUser(doc *fs.DocumentSnapshot) (entity.User, error) {
	var stored userDocument
	if err := doc.DataTo(&stored); err != nil {
		return entity.User{}, err
	}
	return entity.User{ID: doc.Ref.ID, Username: stored.Username, CreatedAt: stored.CreatedAt, UpdatedAt: stored.UpdatedAt}, nil
}

func userToDocument(user entity.User) userDocument {
	return userDocument{Username: user.Username, CreatedAt: user.CreatedAt, UpdatedAt: user.UpdatedAt}
}

var _ repository.UserRepository = (*UserRepository)(nil)

type UserRepository struct {
	client    *fs.Client
	users     *fs.CollectionRef
	usernames *fs.CollectionRef
}

func NewUserRepository(client *fs.Client) *UserRepository {
	return &UserRepository{client: client, users: client.Collection("users"), usernames: client.Collection("usernames")}
}

func (r *UserRepository) Get(ctx context.Context, id string) (entity.User, error) {
	doc, err := r.users.Doc(id).Get(ctx)
	if err != nil {
		return entity.User{}, notFound(err)
	}
	return documentToUser(doc)
}

func (r *UserRepository) ByUsername(ctx context.Context, username string) (entity.User, error) {
	key := entity.User{Username: username}.UsernameKey()
	doc, err := r.usernames.Doc(key).Get(ctx)
	if err != nil {
		return entity.User{}, notFound(err)
	}
	var held usernameDocument
	if err := doc.DataTo(&held); err != nil {
		return entity.User{}, err
	}
	return r.Get(ctx, held.UserID)
}

func (r *UserRepository) Usernames(ctx context.Context, ids []string) (map[string]string, error) {
	refs := make([]*fs.DocumentRef, len(ids))
	for i, id := range ids {
		refs[i] = r.users.Doc(id)
	}
	docs, err := r.client.GetAll(ctx, refs)
	if err != nil {
		return nil, err
	}
	names := map[string]string{}
	for _, doc := range docs {
		if !doc.Exists() {
			continue
		}
		user, err := documentToUser(doc)
		if err != nil {
			return nil, err
		}
		names[user.ID] = user.Username
	}
	return names, nil
}

// Client lets the tests reach the same database.
func (r *UserRepository) Client() *fs.Client { return r.client }

func (r *UserRepository) Create(ctx context.Context, user entity.User) (entity.User, error) {
	user, err := user.Normalized()
	if err != nil {
		return entity.User{}, err
	}
	user.CreatedAt = time.Now().UTC().Truncate(time.Microsecond)
	user.UpdatedAt = user.CreatedAt

	var saved entity.User
	err = r.client.RunTransaction(ctx, func(_ context.Context, tx *fs.Transaction) error {
		doc, err := tx.Get(r.users.Doc(user.ID))
		if err == nil {
			saved, err = documentToUser(doc)
			return err
		}
		if status.Code(err) != codes.NotFound {
			return err
		}
		if err := r.checkFree(tx, user); err != nil {
			return err
		}
		saved = user
		if err := tx.Set(r.usernames.Doc(user.UsernameKey()), usernameDocument{UserID: user.ID}); err != nil {
			return err
		}
		return tx.Set(r.users.Doc(user.ID), userToDocument(user))
	})
	if err != nil {
		return entity.User{}, err
	}
	return saved, nil
}

func (r *UserRepository) Rename(ctx context.Context, id, username string) (entity.User, error) {
	var saved entity.User
	// A Firestore transaction must read everything before it writes anything.
	err := r.client.RunTransaction(ctx, func(_ context.Context, tx *fs.Transaction) error {
		doc, err := tx.Get(r.users.Doc(id))
		if err != nil {
			return notFound(err)
		}
		user, err := documentToUser(doc)
		if err != nil {
			return err
		}
		previous := user.UsernameKey()
		if err := user.SetUsername(username); err != nil {
			return err
		}
		if err := r.checkFree(tx, user); err != nil {
			return err
		}

		user.UpdatedAt = time.Now().UTC().Truncate(time.Microsecond)
		saved = user
		if key := user.UsernameKey(); key != previous {
			if err := tx.Delete(r.usernames.Doc(previous)); err != nil {
				return err
			}
			if err := tx.Set(r.usernames.Doc(key), usernameDocument{UserID: id}); err != nil {
				return err
			}
		}
		return tx.Set(r.users.Doc(id), userToDocument(user))
	})
	if err != nil {
		return entity.User{}, err
	}
	return saved, nil
}

func (r *UserRepository) checkFree(tx *fs.Transaction, user entity.User) error {
	doc, err := tx.Get(r.usernames.Doc(user.UsernameKey()))
	if status.Code(err) == codes.NotFound {
		return nil
	}
	if err != nil {
		return err
	}
	var held usernameDocument
	if err := doc.DataTo(&held); err != nil {
		return err
	}
	if held.UserID != user.ID {
		return repository.ErrUsernameTaken
	}
	return nil
}

func (r *UserRepository) Delete(ctx context.Context, id string) error {
	return r.client.RunTransaction(ctx, func(_ context.Context, tx *fs.Transaction) error {
		doc, err := tx.Get(r.users.Doc(id))
		if status.Code(err) == codes.NotFound {
			return nil
		}
		if err != nil {
			return err
		}
		user, err := documentToUser(doc)
		if err != nil {
			return err
		}
		if err := tx.Delete(r.usernames.Doc(user.UsernameKey())); err != nil {
			return err
		}
		return tx.Delete(r.users.Doc(id))
	})
}

func notFound(err error) error {
	if status.Code(err) == codes.NotFound {
		return repository.ErrNotFound
	}
	return err
}
