package store_test

import (
	"context"
	"path/filepath"
	"slices"
	"testing"

	"github.com/HappyOnigiri/NextNowX/internal/store"
)

// 移行直後の一覧は、移行前の返却順（archived, updated_at DESC, public_id）と同じになる。
func TestSortOrderMigrationKeepsPreviousListOrder(t *testing.T) {
	ctx := context.Background()
	path := filepath.Join(t.TempDir(), "order.db")
	legacy := openLegacyDatabase(t, ctx, path, "027_")
	for _, statement := range []string{
		`INSERT INTO projects(id,public_id,title,archived,created_at,updated_at) VALUES
      ('p1','P-1','One',0,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z'),
      ('p2','P-2','Two',0,'2026-01-01T00:00:00Z','2026-01-03T00:00:00Z'),
      ('p3','P-3','Three',1,'2026-01-01T00:00:00Z','2026-01-09T00:00:00Z'),
      ('p4','P-4','Four',0,'2026-01-01T00:00:00Z','2026-01-03T00:00:00Z')`,
		`INSERT INTO features(id,public_id,project_id,title,archived,created_at,updated_at) VALUES
      ('f1','F-1','p1','One',0,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z'),
      ('f2','F-2','p1','Two',0,'2026-01-01T00:00:00Z','2026-01-02T00:00:00Z'),
      ('f3','F-3','p1','Three',1,'2026-01-01T00:00:00Z','2026-01-09T00:00:00Z'),
      ('f4','F-4','p2','Four',0,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z'),
      ('f5','F-5','p3','Five',0,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')`,
	} {
		if _, err := legacy.ExecContext(ctx, statement); err != nil {
			t.Fatal(err)
		}
	}
	if err := legacy.Close(); err != nil {
		t.Fatal(err)
	}
	database, err := store.Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = database.Close() })
	snapshot, err := database.Snapshot(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var projects, features []string
	for _, project := range snapshot.Projects {
		projects = append(projects, project.ID)
	}
	for _, feature := range snapshot.Features {
		features = append(features, feature.ID)
	}
	if want := []string{"P-2", "P-4", "P-1", "P-3"}; !slices.Equal(projects, want) {
		t.Fatalf("projects=%v, want %v", projects, want)
	}
	if want := []string{"F-4", "F-2", "F-1", "F-5", "F-3"}; !slices.Equal(features, want) {
		t.Fatalf("features=%v, want %v", features, want)
	}
	rows, err := database.DB().QueryContext(ctx, `SELECT public_id, sort_order FROM features ORDER BY public_id`)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = rows.Close() }()
	got := map[string]int{}
	for rows.Next() {
		var id string
		var order int
		if err := rows.Scan(&id, &order); err != nil {
			t.Fatal(err)
		}
		got[id] = order
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if got["F-2"] != 0 || got["F-1"] != 1 || got["F-3"] != 2 || got["F-4"] != 0 || got["F-5"] != 0 {
		t.Fatalf("feature sort_order=%v", got)
	}
}
