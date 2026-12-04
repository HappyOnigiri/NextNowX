package cli

import (
	"errors"
	"io"
	"text/tabwriter"

	"github.com/spf13/cobra"

	"github.com/HappyOnigiri/NextNowX/internal/domain"
)

func (s *state) taskGroupCommand() *cobra.Command {
	command := &cobra.Command{Use: "group", Short: "Manage task groups in a feature"}
	command.AddCommand(
		&cobra.Command{
			Use: "create FEATURE_ID NAME", Short: "Create a task group", Args: cobra.ExactArgs(2),
			Example: "nnx task group create F-1 Checkout",
			RunE: func(cmd *cobra.Command, args []string) error {
				group, err := s.service.CreateTaskGroup(cmd.Context(), args[0], args[1])
				if err != nil {
					return err
				}
				return s.write(group, renderMessage("Created task group %s.", group.ID))
			},
		},
		&cobra.Command{
			Use: "list FEATURE_ID", Short: "List task groups in a feature", Args: cobra.ExactArgs(1),
			Example: "nnx task group list F-1",
			RunE:    s.listTaskGroups,
		},
		&cobra.Command{
			Use: "rename GROUP_ID NAME", Short: "Rename a task group", Args: cobra.ExactArgs(2),
			Example: "nnx task group rename G-1 Payments",
			RunE: func(cmd *cobra.Command, args []string) error {
				group, err := s.service.UpdateTaskGroup(cmd.Context(), args[0], &args[1], nil)
				if err != nil {
					return err
				}
				return s.write(group, renderMessage("Renamed task group %s.", group.ID))
			},
		},
		s.taskGroupUpdateCommand(),
		s.taskGroupDeleteCommand(),
	)
	return command
}

func (s *state) taskGroupUpdateCommand() *cobra.Command {
	var name, color string
	command := &cobra.Command{
		Use:     "update GROUP_ID",
		Short:   "Update a task group's name or color",
		Example: "nnx task group update G-1 --name Payments --color '#A1B2C3'",
		Args:    cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			updatedName := changedFlag(cmd, "name", &name)
			updatedColor := changedFlag(cmd, "color", &color)
			if updatedName == nil && updatedColor == nil {
				return &usageError{err: errors.New("at least one of --name or --color is required")}
			}
			group, err := s.service.UpdateTaskGroup(cmd.Context(), args[0], updatedName, updatedColor)
			if err != nil {
				return err
			}
			return s.write(group, renderMessage("Updated task group %s.", group.ID))
		},
	}
	command.Flags().StringVar(&name, "name", "", "new name for the task group")
	command.Flags().StringVar(&color, "color", "", "color in #rrggbb format (use --color= to restore the default)")
	return command
}

func (s *state) taskGroupDeleteCommand() *cobra.Command {
	var cascade bool
	command := &cobra.Command{
		Use:   "delete GROUP_ID",
		Short: "Delete a group and ungroup its tasks; --cascade deletes its references",
		Long: "Delete a group and ungroup its tasks. " +
			"If the group has attached references, --cascade is required to delete them.",
		Example: "nnx task group delete G-1 --cascade",
		Args:    cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			if err := s.service.DeleteTaskGroup(cmd.Context(), args[0], cascade); err != nil {
				return err
			}
			return s.write(map[string]string{"deleted": args[0]}, renderMessage("Deleted task group %s.", args[0]))
		},
	}
	command.Flags().BoolVar(&cascade, "cascade", false, "delete the group's attached references")
	return command
}

func (s *state) listTaskGroups(cmd *cobra.Command, args []string) error {
	snapshot, err := s.service.Snapshot(cmd.Context())
	if err != nil {
		return err
	}
	for _, feature := range snapshot.Features {
		if feature.ID == args[0] {
			groups := featureTaskGroups(snapshot.TaskGroups, feature.ID)
			return s.write(map[string]any{"task_groups": groups}, renderTaskGroups(groups))
		}
	}
	return domain.NewError(domain.DomainErrorCodeNotFound, "feature %q was not found", args[0])
}

func featureTaskGroups(groups []domain.TaskGroup, featureID string) []domain.TaskGroup {
	result := make([]domain.TaskGroup, 0)
	for _, group := range groups {
		if group.FeatureID == featureID {
			result = append(result, group)
		}
	}
	return result
}

func renderTaskGroups(groups []domain.TaskGroup) humanRenderer {
	if len(groups) == 0 {
		return renderMessage("No task groups found.")
	}
	return func(out io.Writer) error {
		return writeTable(out, []string{"ID", "NAME"}, func(table *tabwriter.Writer) {
			for _, group := range groups {
				writeRow(table, group.ID, group.Name)
			}
		})
	}
}
