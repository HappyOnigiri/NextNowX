package rpc_test

import (
	"context"
	"testing"

	"connectrpc.com/connect"

	nnxv1 "github.com/HappyOnigiri/NextNowX/gen/nnx/v1"
)

func TestRPCMoveFeatureAndProject(t *testing.T) {
	ctx := context.Background()
	client := newTestClient(t)
	first := newRPCProject(t, ctx, client, "First")
	second := newRPCProject(t, ctx, client, "Second")
	createFeature := func(project string) string {
		t.Helper()
		feature, err := client.CreateFeature(ctx, connect.NewRequest(&nnxv1.CreateFeatureRequest{
			Title: "Feature", ProjectId: project,
		}))
		if err != nil {
			t.Fatal(err)
		}
		return feature.Msg.GetFeature().GetId()
	}
	one, two, other := createFeature(first), createFeature(first), createFeature(second)

	moved, err := client.MoveFeature(ctx, connect.NewRequest(&nnxv1.MoveFeatureRequest{
		Id: two, Position: &nnxv1.MoveFeatureRequest_BeforeId{BeforeId: one},
	}))
	if err != nil || moved.Msg.GetFeature().GetId() != two {
		t.Fatalf("move feature=%v err=%v", moved, err)
	}
	project, err := client.MoveProject(ctx, connect.NewRequest(&nnxv1.MoveProjectRequest{
		Id: first, Position: &nnxv1.MoveProjectRequest_AfterId{AfterId: second},
	}))
	if err != nil || project.Msg.GetProject().GetId() != first {
		t.Fatalf("move project=%v err=%v", project, err)
	}
	snapshot, err := client.GetSnapshot(ctx, connect.NewRequest(&nnxv1.GetSnapshotRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	var projects, features []string
	for _, value := range snapshot.Msg.GetSnapshot().GetProjects() {
		projects = append(projects, value.GetId())
	}
	for _, value := range snapshot.Msg.GetSnapshot().GetFeatures() {
		features = append(features, value.GetId())
	}
	if len(projects) != 2 || projects[0] != second || projects[1] != first {
		t.Fatalf("projects=%v", projects)
	}
	if len(features) != 3 || features[0] != other || features[1] != two || features[2] != one {
		t.Fatalf("features=%v", features)
	}

	for _, request := range []*nnxv1.MoveFeatureRequest{
		{Id: one},
		{Id: one, Position: &nnxv1.MoveFeatureRequest_AfterId{AfterId: other}},
	} {
		_, err := client.MoveFeature(ctx, connect.NewRequest(request))
		if connect.CodeOf(err) != connect.CodeInvalidArgument ||
			errorDetailCode(t, err) != nnxv1.DomainErrorCode_DOMAIN_ERROR_CODE_INVALID_POSITION {
			t.Fatalf("move %v err=%v", request, err)
		}
	}
	_, err = client.MoveProject(ctx, connect.NewRequest(&nnxv1.MoveProjectRequest{
		Id: "P-99", Position: &nnxv1.MoveProjectRequest_BeforeId{BeforeId: first},
	}))
	if connect.CodeOf(err) != connect.CodeNotFound {
		t.Fatalf("move missing project err=%v", err)
	}
}
