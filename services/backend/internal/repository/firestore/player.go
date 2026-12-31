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
	starts  *fs.CollectionRef
}

func NewPlayerRepository(client *fs.Client) *PlayerRepository {
	return &PlayerRepository{client: client, players: client.Collection("players"), results: client.Collection("results"), starts: client.Collection("starts")}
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
	ref := r.results.Doc(dailyID(result.UserID, result.Game, result.Date))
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

func dailyID(userID, game, date string) string { return userID + "_" + game + "_" + date }

type startDocument struct {
	UserID string
}

func (r *PlayerRepository) Start(ctx context.Context, userID, game, date string) (bool, error) {
	id := dailyID(userID, game, date)
	_, err := r.results.Doc(id).Get(ctx)
	if err == nil {
		return true, nil
	}
	if status.Code(err) != codes.NotFound {
		return false, err
	}
	_, err = r.starts.Doc(id).Set(ctx, startDocument{UserID: userID})
	return false, err
}

func (r *PlayerRepository) Dailies(ctx context.Context, userID string, games, dates []string) (map[string]map[string]entity.Entry, error) {
	type key struct{ date, game string }
	var keys []key
	var refs []*fs.DocumentRef
	for _, date := range dates {
		for _, game := range games {
			keys = append(keys, key{date, game})
			refs = append(refs, r.results.Doc(dailyID(userID, game, date)), r.starts.Doc(dailyID(userID, game, date)))
		}
	}
	docs, err := r.client.GetAll(ctx, refs)
	if err != nil {
		return nil, err
	}
	found := map[string]map[string]entity.Entry{}
	put := func(k key, entry entity.Entry) {
		if found[k.date] == nil {
			found[k.date] = map[string]entity.Entry{}
		}
		found[k.date][k.game] = entry
	}
	for i, k := range keys {
		if result := docs[2*i]; result.Exists() {
			var stored resultDocument
			if err := result.DataTo(&stored); err != nil {
				return nil, err
			}
			put(k, entity.Entry{Score: &stored.Score})
		} else if docs[2*i+1].Exists() {
			put(k, entity.Entry{})
		}
	}
	return found, nil
}

func (r *PlayerRepository) Guard(ctx context.Context, userID string, change func(*entity.Guard) error) error {
	ref := r.players.Doc(userID)
	return r.client.RunTransaction(ctx, func(_ context.Context, tx *fs.Transaction) error {
		var player entity.Player
		doc, err := tx.Get(ref)
		if err == nil {
			err = doc.DataTo(&player)
		}
		if err != nil && status.Code(err) != codes.NotFound {
			return err
		}
		if err := change(&player.Guard); err != nil {
			return err
		}
		return tx.Set(ref, player)
	})
}

func (r *PlayerRepository) DeleteOwned(ctx context.Context, userID string) error {
	if err := deleteWhere(ctx, r.client, r.results.Where("UserID", "==", userID)); err != nil {
		return err
	}
	if err := deleteWhere(ctx, r.client, r.starts.Where("UserID", "==", userID)); err != nil {
		return err
	}
	_, err := r.players.Doc(userID).Delete(ctx)
	return err
}
