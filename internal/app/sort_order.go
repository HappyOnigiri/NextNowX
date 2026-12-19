package app

import (
	"context"
	"strings"

	"github.com/HappyOnigiri/NextNowX/internal/domain"
)

// positionAnchor は指定された基準と、後ろに置くかどうかを返す。
func positionAnchor(p domain.Position) (string, bool, error) {
	before, after := strings.TrimSpace(p.Before), strings.TrimSpace(p.After)
	switch {
	case before != "" && after != "":
		return "", false, domain.NewError(domain.DomainErrorCodeInvalidPosition, "specify only one of before or after")
	case before != "":
		return before, false, nil
	case after != "":
		return after, true, nil
	}
	return "", false, domain.NewError(domain.DomainErrorCodeInvalidPosition, "specify before or after")
}

// MoveProject は project を基準の project の前か後ろへ移す。アーカイブ済みの project は
// 対象にも基準にもできない。並びは全 project で 1 つ。
func (s *Service) MoveProject(ctx context.Context, id string, position domain.Position) (domain.Project, error) {
	anchorID, after, err := positionAnchor(position)
	if err != nil {
		return domain.Project{}, err
	}
	project, err := s.ResolveProject(ctx, id)
	if err != nil {
		return domain.Project{}, err
	}
	anchor, err := s.ResolveProject(ctx, anchorID)
	if err != nil {
		return domain.Project{}, err
	}
	if err := s.guardProject(project); err != nil {
		return domain.Project{}, err
	}
	if err := s.guardProject(anchor); err != nil {
		return domain.Project{}, err
	}
	if project.ID == anchor.ID {
		return domain.Project{}, domain.NewError(
			domain.DomainErrorCodeInvalidPosition, "project %q cannot be moved relative to itself", id,
		)
	}
	return s.repository.MoveProject(ctx, project.ID, anchor.ID, after)
}

// MoveFeature は feature を同じ project 内の基準の feature の前か後ろへ移す。読み取り専用の
// feature は動かせない。基準は同じ project に属していればアーカイブ済みでもよい。
func (s *Service) MoveFeature(ctx context.Context, id string, position domain.Position) (domain.Feature, error) {
	anchorID, after, err := positionAnchor(position)
	if err != nil {
		return domain.Feature{}, err
	}
	feature, err := s.ResolveFeature(ctx, id)
	if err != nil {
		return domain.Feature{}, err
	}
	anchor, err := s.ResolveFeature(ctx, anchorID)
	if err != nil {
		return domain.Feature{}, err
	}
	if err := s.guardFeature(ctx, feature); err != nil {
		return domain.Feature{}, err
	}
	if feature.ID == anchor.ID {
		return domain.Feature{}, domain.NewError(
			domain.DomainErrorCodeInvalidPosition, "feature %q cannot be moved relative to itself", id,
		)
	}
	if feature.ProjectID != anchor.ProjectID {
		return domain.Feature{}, domain.NewError(
			domain.DomainErrorCodeInvalidPosition,
			"feature %q belongs to project %s, not %s", anchorID, anchor.ProjectID, feature.ProjectID,
		)
	}
	moved, err := s.repository.MoveFeature(ctx, feature.ID, anchor.ID, after)
	if err != nil {
		return domain.Feature{}, err
	}
	return s.withReadOnly(ctx, moved)
}
