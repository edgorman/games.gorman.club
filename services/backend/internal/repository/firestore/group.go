package firestore

import (
	"context"

	fs "cloud.google.com/go/firestore"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

var _ repository.GroupRepository = (*GroupRepository)(nil)

// GroupRepository keeps a document for each group, one for its code, and one for each of its days, so
// that a board costs a read for each day shown.
type GroupRepository struct {
	client *fs.Client
	groups *fs.CollectionRef
	codes  *fs.CollectionRef
	days   *fs.CollectionRef
}

func NewGroupRepository(client *fs.Client) *GroupRepository {
	return &GroupRepository{client: client, groups: client.Collection("groups"), codes: client.Collection("codes"), days: client.Collection("days")}
}

// groupDocument lists the members' ids beside them, which is what a query can search.
type groupDocument struct {
	entity.Group
	MemberIDs []string
}

func groupToDocument(group entity.Group) groupDocument {
	ids := make([]string, 0, len(group.Members))
	for id := range group.Members {
		ids = append(ids, id)
	}
	return groupDocument{Group: group, MemberIDs: ids}
}

type codeDocument struct {
	GroupID string
}

type dayDocument struct {
	GroupID string
	Entries entity.Day
}

func documentToGroup(doc *fs.DocumentSnapshot) (entity.Group, error) {
	var stored groupDocument
	err := doc.DataTo(&stored)
	if stored.Members == nil {
		stored.Members = map[string]entity.Member{}
	}
	return stored.Group, err
}

func (r *GroupRepository) Create(ctx context.Context, group entity.Group) error {
	return r.client.RunTransaction(ctx, func(_ context.Context, tx *fs.Transaction) error {
		// Create fails on a code or id already in use.
		if err := tx.Create(r.codes.Doc(group.Code), codeDocument{GroupID: group.ID}); err != nil {
			return err
		}
		return tx.Create(r.groups.Doc(group.ID), groupToDocument(group))
	})
}

func (r *GroupRepository) Get(ctx context.Context, id string) (entity.Group, error) {
	doc, err := r.groups.Doc(id).Get(ctx)
	if err != nil {
		return entity.Group{}, notFound(err)
	}
	return documentToGroup(doc)
}

func (r *GroupRepository) ByCode(ctx context.Context, code string) (entity.Group, error) {
	doc, err := r.codes.Doc(code).Get(ctx)
	if err != nil {
		return entity.Group{}, notFound(err)
	}
	var stored codeDocument
	if err := doc.DataTo(&stored); err != nil {
		return entity.Group{}, err
	}
	return r.Get(ctx, stored.GroupID)
}

func (r *GroupRepository) find(ctx context.Context, field, userID string) ([]entity.Group, error) {
	docs, err := r.groups.Where(field, "array-contains", userID).Documents(ctx).GetAll()
	if err != nil {
		return nil, err
	}
	groups := make([]entity.Group, 0, len(docs))
	for _, doc := range docs {
		group, err := documentToGroup(doc)
		if err != nil {
			return nil, err
		}
		groups = append(groups, group)
	}
	return groups, nil
}

func (r *GroupRepository) Of(ctx context.Context, userID string) ([]entity.Group, error) {
	return r.find(ctx, "MemberIDs", userID)
}

func (r *GroupRepository) Blocking(ctx context.Context, userID string) ([]entity.Group, error) {
	return r.find(ctx, "Blocked", userID)
}

func (r *GroupRepository) Update(ctx context.Context, id string, change func(*entity.Group) error) (entity.Group, error) {
	var saved entity.Group
	err := r.client.RunTransaction(ctx, func(_ context.Context, tx *fs.Transaction) error {
		doc, err := tx.Get(r.groups.Doc(id))
		if err != nil {
			return notFound(err)
		}
		group, err := documentToGroup(doc)
		if err != nil {
			return err
		}
		if err := change(&group); err != nil {
			return err
		}
		saved = group
		return tx.Set(r.groups.Doc(id), groupToDocument(group))
	})
	if err != nil {
		return entity.Group{}, err
	}
	return saved, nil
}

func (r *GroupRepository) Delete(ctx context.Context, id string) error {
	group, err := r.Get(ctx, id)
	if err == repository.ErrNotFound {
		return nil
	}
	if err != nil {
		return err
	}
	// The group goes last, so that after a failure it is still there to delete.
	if err := deleteWhere(ctx, r.client, r.days.Where("GroupID", "==", id)); err != nil {
		return err
	}
	if _, err := r.codes.Doc(group.Code).Delete(ctx); err != nil {
		return err
	}
	_, err = r.groups.Doc(id).Delete(ctx)
	return err
}

func (r *GroupRepository) day(groupID, date string) *fs.DocumentRef {
	return r.days.Doc(groupID + "_" + date)
}

func (r *GroupRepository) Note(ctx context.Context, groupID, date, userID, game string, entry entity.Entry) error {
	ref := r.day(groupID, date)
	return r.client.RunTransaction(ctx, func(_ context.Context, tx *fs.Transaction) error {
		day := dayDocument{GroupID: groupID}
		doc, err := tx.Get(ref)
		if err == nil {
			err = doc.DataTo(&day)
		}
		if err != nil && status.Code(err) != codes.NotFound {
			return err
		}
		if day.Entries == nil {
			day.Entries = entity.Day{}
		}
		if day.Entries[userID] == nil {
			day.Entries[userID] = map[string]entity.Entry{}
		}
		if entry.Score == nil && day.Entries[userID][game].Score != nil {
			return nil
		}
		day.Entries[userID][game] = entry
		return tx.Set(ref, day)
	})
}

func (r *GroupRepository) Days(ctx context.Context, groupID string, dates []string) (map[string]entity.Day, error) {
	refs := make([]*fs.DocumentRef, len(dates))
	for i, date := range dates {
		refs[i] = r.day(groupID, date)
	}
	docs, err := r.client.GetAll(ctx, refs)
	if err != nil {
		return nil, err
	}
	days := map[string]entity.Day{}
	for i, doc := range docs {
		if !doc.Exists() {
			continue
		}
		var stored dayDocument
		if err := doc.DataTo(&stored); err != nil {
			return nil, err
		}
		days[dates[i]] = stored.Entries
	}
	return days, nil
}

func (r *GroupRepository) Forget(ctx context.Context, groupID, userID string) error {
	docs, err := r.days.Where("GroupID", "==", groupID).Documents(ctx).GetAll()
	if err != nil {
		return err
	}
	for _, doc := range docs {
		var stored dayDocument
		if err := doc.DataTo(&stored); err != nil {
			return err
		}
		if _, held := stored.Entries[userID]; !held {
			continue
		}
		if _, err := doc.Ref.Update(ctx, []fs.Update{{FieldPath: fs.FieldPath{"Entries", userID}, Value: fs.Delete}}); err != nil {
			return err
		}
	}
	return nil
}
