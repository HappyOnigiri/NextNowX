package cli

import (
	"github.com/spf13/cobra"

	"github.com/HappyOnigiri/NextNowX/internal/domain"
)

func (s *state) featureCommand() *cobra.Command {
	command := &cobra.Command{
		Use:     "feature [FEATURE_ID]",
		Aliases: []string{"f"},
		Short:   "List features or show one by ID",
		Long:    "List features or show one by ID.\n\nAlias: f.",
		Example: "nnx feature\nnnx feature F-1\nnnx f F-1",
		Args:    cobra.MaximumNArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			// どちらの形でもスナップショットを読むので、導出ステータスと task 数は
			// サーバーが計算したものになり、nnx task と一致する。
			value, err := s.service.Snapshot(cmd.Context())
			if err != nil {
				return err
			}
			if len(args) == 1 {
				for _, feature := range value.Features {
					if feature.ID == args[0] {
						return s.write(feature, renderFeatureDetail(feature))
					}
				}
				return domain.NewError(domain.DomainErrorCodeNotFound, "feature %q was not found", args[0])
			}
			features := nonNilSlice(value.Features)
			return s.write(map[string]any{"features": features}, renderFeatureList(features))
		},
	}
	command.AddCommand(
		s.featureCreateCommand(),
		s.featureUpdateCommand(),
		s.featurePromptCommand(),
		s.featureLabelCommand(),
		s.featureArchiveCommand(true),
		s.featureArchiveCommand(false),
		s.featureMoveCommand(),
		s.featureDeleteCommand(),
	)
	return command
}

func (s *state) featureCreateCommand() *cobra.Command {
	var description, project string
	command := &cobra.Command{
		Use:   "create TITLE --project PROJECT_ID",
		Short: "Create a feature in a project",
		Example: "nnx feature create \"Checkout rollout\" --project P-1\n" +
			"nnx feature create -- \"-fix checkout\" --project P-1",
		Args: cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			value, err := s.service.CreateFeature(cmd.Context(), args[0], description, project)
			if err != nil {
				return err
			}
			return s.write(value, renderMessage("Created feature %s (%s).", value.ID, value.Title))
		},
	}
	command.Flags().StringVar(&description, "description", "", "feature description")
	command.Flags().StringVar(&project, "project", "", "project ID to join; required")
	return command
}

func (s *state) featureUpdateCommand() *cobra.Command {
	var title, description, status, project string
	var archived bool
	command := &cobra.Command{
		Use:     "update FEATURE_ID",
		Short:   "Update a feature by ID",
		Example: "nnx feature update F-1 --archived=false\nnnx feature update F-1 --project P-2",
		Args:    cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			value, err := s.service.UpdateFeature(cmd.Context(), args[0], domain.FeatureUpdate{
				Title:       changedFlag(cmd, "title", &title),
				Description: changedFlag(cmd, "description", &description),
				Status:      changedStringType[domain.FeatureStatus](cmd, "status", &status),
				Archived:    changedBoolFlag(cmd, "archived", &archived),
				ProjectID:   changedFlag(cmd, "project", &project),
			})
			if err != nil {
				return err
			}
			return s.write(value, renderMessage("Updated feature %s (%s).", value.ID, value.Title))
		},
	}
	command.Flags().StringVar(&title, "title", "", "new title")
	command.Flags().StringVar(&description, "description", "", "new description")
	command.Flags().StringVar(&status, "status", "", "auto, active, paused, completed, or cancelled")
	command.Flags().BoolVar(&archived, "archived", false, "archive (true) or unarchive (false) the feature")
	command.Flags().StringVar(&project, "project", "", "project ID to move the feature to")
	return command
}

func (s *state) featureArchiveCommand(archived bool) *cobra.Command {
	verb := "archive"
	short := "Archive a feature by ID"
	if !archived {
		verb = "unarchive"
		short = "Unarchive a feature by ID"
	}
	return &cobra.Command{
		Use:     verb + " FEATURE_ID",
		Short:   short,
		Example: "nnx feature " + verb + " F-1",
		Args:    cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			value, err := s.service.UpdateFeature(
				cmd.Context(),
				args[0],
				domain.FeatureUpdate{Archived: &archived},
			)
			if err != nil {
				return err
			}
			action := "Archived"
			if !archived {
				action = "Unarchived"
			}
			return s.write(value, renderMessage("%s feature %s (%s).", action, value.ID, value.Title))
		},
	}
}

func (s *state) featureMoveCommand() *cobra.Command {
	var before, after string
	command := &cobra.Command{
		Use:   "move FEATURE_ID (--before FEATURE_ID | --after FEATURE_ID)",
		Short: "Move a feature before or after another feature in the same project",
		Long: "Move a feature before or after another feature in the same project.\n\n" +
			"The order is shared with the WebUI sidebar and decides the order of nnx feature.\n" +
			"Archived features and features in archived projects cannot be moved.",
		Example: "nnx feature move F-3 --before F-1\nnnx feature move F-3 --after F-2",
		Args:    cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			value, err := s.service.MoveFeature(cmd.Context(), args[0], domain.Position{Before: before, After: after})
			if err != nil {
				return err
			}
			return s.write(value, renderMessage("Moved feature %s (%s).", value.ID, value.Title))
		},
	}
	command.Flags().StringVar(&before, "before", "", "feature ID to place the feature before")
	command.Flags().StringVar(&after, "after", "", "feature ID to place the feature after")
	command.MarkFlagsMutuallyExclusive("before", "after")
	command.MarkFlagsOneRequired("before", "after")
	return command
}

func (s *state) featureDeleteCommand() *cobra.Command {
	var cascade bool
	command := &cobra.Command{
		Use:     "delete FEATURE_ID",
		Short:   "Delete a feature and optionally its contained data",
		Example: "nnx feature delete F-1 --cascade",
		Args:    cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			if err := s.service.DeleteFeature(cmd.Context(), args[0], cascade); err != nil {
				return err
			}
			return s.write(map[string]string{"deleted": args[0]}, renderMessage("Deleted feature %s.", args[0]))
		},
	}
	command.Flags().BoolVar(&cascade, "cascade", false, "delete contained tasks and references")
	return command
}
