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

var _ repository.PlayerRepository = (*PlayerRepository)(nil)

// PlayerRepository keeps one document of figures for each player, apart from the account, which a rename
// rewrites, and one for each result. The entity types are stored under their Go field names.
type PlayerRepository struct {
	client  *fs.Client
	players *fs.CollectionRef
	results *fs.CollectionRef
}

func NewPlayerRepository(client *fs.Client) *PlayerRepository {
	return &PlayerRepository{client: client, players: client.Collection("players"), results: client.Collection("results")}
}

// resultDocument holds the rank beside the result, so that a day's results can be read in order.
type resultDocument struct {
	entity.Result
	Rank int64
}

func (r *PlayerRepository) Get(ctx context.Context, userID string) (entity.Player, error) {
	doc, err := r.players.Doc(userID).Get(ctx)
	if status.Code(err) == codes.NotFound {
		return entity.Player{}, nil
	}
	if err != nil {
		return entity.Player{}, err
	}
	var player entity.Player
	return player, doc.DataTo(&player)
}

func (r *PlayerRepository) AddResult(ctx context.Context, result entity.Result) (entity.Result, error) {
	result.CreatedAt = time.Now().UTC().Truncate(time.Microsecond)
	ref := r.results.Doc(result.UserID + "_" + result.Game + "_" + result.Date)
	var saved entity.Result
	err := r.client.RunTransaction(ctx, func(_ context.Context, tx *fs.Transaction) error {
		doc, err := tx.Get(ref)
		if err == nil {
			var stored resultDocument
			err = doc.DataTo(&stored)
			saved = stored.Result
			return err
		}
		if status.Code(err) != codes.NotFound {
			return err
		}
		var player entity.Player
		figures, err := tx.Get(r.players.Doc(result.UserID))
		if err == nil {
			err = figures.DataTo(&player)
		}
		if err != nil && status.Code(err) != codes.NotFound {
			return err
		}
		player.Add(result)
		saved = result
		if err := tx.Set(ref, resultDocument{Result: result, Rank: result.Rank()}); err != nil {
			return err
		}
		return tx.Set(r.players.Doc(result.UserID), player)
	})
	if err != nil {
		return entity.Result{}, err
	}
	return saved, nil
}

func (r *PlayerRepository) SetPublic(ctx context.Context, userID string, public bool) error {
	_, err := r.players.Doc(userID).Set(ctx, map[string]any{"Public": public}, fs.MergeAll)
	return err
}

func (r *PlayerRepository) SetFavourites(ctx context.Context, userID string, favourites []string) error {
	_, err := r.players.Doc(userID).Set(ctx, map[string]any{"Favourites": favourites}, fs.MergeAll)
	return err
}

func (r *PlayerRepository) DeleteOwned(ctx context.Context, userID string) error {
	if err := deleteWhere(ctx, r.client, r.results.Where("UserID", "==", userID)); err != nil {
		return err
	}
	_, err := r.players.Doc(userID).Delete(ctx)
	return err
}
