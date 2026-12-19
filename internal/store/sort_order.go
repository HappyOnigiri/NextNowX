package store

import (
	"context"
	"slices"

	"github.com/HappyOnigiri/NextNowX/internal/db"
	"github.com/HappyOnigiri/NextNowX/internal/domain"
)

// MoveProject は project を基準の project の前（after=false）か後ろへ移し、全 project の
// sort_order を 0 から振り直す。並べ替えは内容の変更ではないので updated_at は動かさない。
func (s *Store) MoveProject(ctx context.Context, id, anchorID string, after bool) (domain.Project, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return domain.Project{}, err
	}
	defer func() { _ = tx.Rollback() }()
	q := db.New(tx)
	target, err := q.GetProjectByPublicID(ctx, id)
	if err != nil {
		return domain.Project{}, mapNotFound(err, "project", id)
	}
	anchor, err := q.GetProjectByPublicID(ctx, anchorID)
	if err != nil {
		return domain.Project{}, mapNotFound(err, "project", anchorID)
	}
	rows, err := q.ListProjectsBySortOrder(ctx)
	if err != nil {
		return domain.Project{}, err
	}
	ids := make([]string, 0, len(rows))
	for _, row := range rows {
		ids = append(ids, row.ID)
	}
	for index, storageID := range placeRelative(ids, target.ID, anchor.ID, after) {
		params := db.SetProjectSortOrderParams{SortOrder: int64(index), ID: storageID}
		if err := q.SetProjectSortOrder(ctx, params); err != nil {
			return domain.Project{}, err
		}
	}
	value, err := q.GetProject(ctx, target.ID)
	if err != nil {
		return domain.Project{}, err
	}
	if err := tx.Commit(); err != nil {
		return domain.Project{}, err
	}
	return domainProject(value), nil
}

// MoveFeature は feature を同じ project 内の基準の feature の前か後ろへ移し、その project の
// feature の sort_order を振り直す。別 project の基準は application 層が先に拒否する。
func (s *Store) MoveFeature(ctx context.Context, id, anchorID string, after bool) (domain.Feature, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return domain.Feature{}, err
	}
	defer func() { _ = tx.Rollback() }()
	q := db.New(tx)
	target, err := q.GetFeatureByPublicID(ctx, id)
	if err != nil {
		return domain.Feature{}, mapNotFound(err, "feature", id)
	}
	anchor, err := q.GetFeatureByPublicID(ctx, anchorID)
	if err != nil {
		return domain.Feature{}, mapNotFound(err, "feature", anchorID)
	}
	if anchor.ProjectID != target.ProjectID {
		return domain.Feature{}, domain.NewError(
			domain.DomainErrorCodeInvalidPosition,
			"feature %q is in another project than %q", anchorID, id,
		)
	}
	rows, err := q.ListFeaturesByProject(ctx, target.ProjectID)
	if err != nil {
		return domain.Feature{}, err
	}
	ids := make([]string, 0, len(rows))
	for _, row := range rows {
		ids = append(ids, row.ID)
	}
	for index, storageID := range placeRelative(ids, target.ID, anchor.ID, after) {
		params := db.SetFeatureSortOrderParams{SortOrder: int64(index), ID: storageID}
		if err := q.SetFeatureSortOrder(ctx, params); err != nil {
			return domain.Feature{}, err
		}
	}
	value, err := q.GetFeature(ctx, target.ID)
	if err != nil {
		return domain.Feature{}, err
	}
	projectID := publicProjectID(ctx, q, value.ProjectID)
	if err := tx.Commit(); err != nil {
		return domain.Feature{}, err
	}
	return domainFeature(value, projectID), nil
}

// placeRelative は ids から target を取り除き、anchor の前か後ろへ挿し直した並びを返す。
func placeRelative(ids []string, target, anchor string, after bool) []string {
	result := slices.DeleteFunc(slices.Clone(ids), func(id string) bool { return id == target })
	index := slices.Index(result, anchor)
	if after {
		index++
	}
	return slices.Insert(result, index, target)
}
