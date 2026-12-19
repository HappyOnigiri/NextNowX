package cli_test

import (
	"encoding/json"
	"path/filepath"
	"slices"
	"testing"
)

// 一覧の順は手動順で、新規作成と project の付け替えは末尾に置く。
// 移動は updated_at を動かさず、アーカイブ済みは並べ替えも書き込みとして拒否する。
func TestBlackBoxMoveFeatureAndProject(t *testing.T) {
	binary := buildCLI(t)
	dbPath := filepath.Join(t.TempDir(), "order.db")
	listIDs := func(command, key string) []string {
		t.Helper()
		var value map[string][]struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(runCLIData(t, binary, dbPath, command), &value); err != nil {
			t.Fatal(err)
		}
		ids := make([]string, 0, len(value[key]))
		for _, item := range value[key] {
			ids = append(ids, item.ID)
		}
		return ids
	}
	expect := func(command, key string, want ...string) {
		t.Helper()
		if got := listIDs(command, key); !slices.Equal(got, want) {
			t.Fatalf("%s order=%v, want %v", command, got, want)
		}
	}
	fail := func(code string, args ...string) {
		t.Helper()
		result, _, exit := runCLI(t, binary, dbPath, args...)
		if exit == 0 || result.ErrorCode != code {
			t.Fatalf("%v result=%+v exit=%d, want %s", args, result, exit, code)
		}
	}
	updatedAt := func(id string) string {
		t.Helper()
		var value struct {
			UpdatedAt string `json:"updated_at"`
		}
		if err := json.Unmarshal(runCLIData(t, binary, dbPath, "feature", id), &value); err != nil {
			t.Fatal(err)
		}
		return value.UpdatedAt
	}

	for _, title := range []string{"One", "Two", "Three"} {
		runCLIData(t, binary, dbPath, "project", "create", title)
	}
	expect("project", "projects", "P-1", "P-2", "P-3")
	for _, project := range []string{"P-1", "P-1", "P-1", "P-2"} {
		runCLIData(t, binary, dbPath, "feature", "create", "Feature", "--project", project)
	}
	expect("feature", "features", "F-1", "F-2", "F-3", "F-4")

	runCLIData(t, binary, dbPath, "project", "move", "P-3", "--before", "P-1")
	expect("project", "projects", "P-3", "P-1", "P-2")
	expect("feature", "features", "F-1", "F-2", "F-3", "F-4")
	runCLIData(t, binary, dbPath, "project", "move", "P-1", "--after", "P-2")
	expect("project", "projects", "P-3", "P-2", "P-1")
	expect("feature", "features", "F-4", "F-1", "F-2", "F-3")

	before := updatedAt("F-3")
	if id := decodeID(t, runCLIData(t, binary, dbPath, "feature", "move", "F-3", "--before", "F-1")); id != "F-3" {
		t.Fatalf("moved feature=%s", id)
	}
	expect("feature", "features", "F-4", "F-3", "F-1", "F-2")
	if after := updatedAt("F-3"); after != before {
		t.Fatalf("move changed updated_at %s -> %s", before, after)
	}
	runCLIData(t, binary, dbPath, "feature", "move", "F-3", "--after", "F-2")
	expect("feature", "features", "F-4", "F-1", "F-2", "F-3")

	fail("invalid_position", "feature", "move", "F-1", "--before", "F-4")
	fail("invalid_position", "feature", "move", "F-1", "--before", "F-1")
	fail("invalid_position", "feature", "move", "F-1", "--before", " ")
	fail("invalid_position", "project", "move", "P-1", "--after", "P-1")
	fail("not_found", "feature", "move", "F-1", "--before", "F-99")
	fail("not_found", "project", "move", "P-99", "--before", "P-1")
	fail("usage_error", "feature", "move", "F-1")
	fail("usage_error", "feature", "move", "F-1", "--before", "F-2", "--after", "F-3")
	fail("usage_error", "project", "move", "P-1")

	// 付け替えは移動先の末尾。同じ project を指定しても位置は変わらない。
	runCLIData(t, binary, dbPath, "feature", "update", "F-1", "--project", "P-2")
	expect("feature", "features", "F-4", "F-1", "F-2", "F-3")
	runCLIData(t, binary, dbPath, "feature", "update", "F-2", "--project", "P-1")
	expect("feature", "features", "F-4", "F-1", "F-2", "F-3")
	runCLIData(t, binary, dbPath, "feature", "move", "F-1", "--before", "F-4")
	expect("feature", "features", "F-1", "F-4", "F-2", "F-3")

	runCLIData(t, binary, dbPath, "feature", "archive", "F-2")
	fail("archived_read_only", "feature", "move", "F-2", "--after", "F-3")
	runCLIData(t, binary, dbPath, "feature", "move", "F-3", "--before", "F-2")
	runCLIData(t, binary, dbPath, "project", "archive", "P-3")
	fail("archived_read_only", "project", "move", "P-3", "--after", "P-1")
	fail("archived_read_only", "project", "move", "P-1", "--before", "P-3")
	runCLIData(t, binary, dbPath, "project", "archive", "P-1")
	fail("archived_read_only", "feature", "move", "F-3", "--after", "F-2")
}
