import { Link } from "@tanstack/react-router";
import type {
  TaskBlockLabel,
  TaskDisplayState,
  TaskKind,
  TaskLabelAppearances,
} from "../gen/nnx/v1/nnx_pb";
import { TaskBlockLabels, TaskStatusBadge } from "./TaskStateBadges";
import { useOverflowTooltip } from "./useOverflowTooltip";

export function TaskGroupRow({
  state,
  kind,
  appearances,
  blockLabels,
  title,
  ...action
}: {
  state: TaskDisplayState;
  kind: TaskKind | undefined;
  appearances: TaskLabelAppearances | undefined;
  blockLabels: TaskBlockLabel[];
  title: string;
} & ({ onOpen: () => void } | { featureId: string; taskId: string })) {
  const { triggerProps, tooltip } = useOverflowTooltip(title);
  return (
    <div className="task-group-row">
      <TaskStatusBadge state={state} kind={kind} appearances={appearances} />
      {"onOpen" in action ? (
        <button
          type="button"
          className="task-group-row-title nodrag nopan"
          {...triggerProps}
          onClick={action.onOpen}
        >
          {title}
        </button>
      ) : (
        <Link
          to="/features/$featureId"
          params={{ featureId: action.featureId }}
          search={{ task: action.taskId }}
          className="task-group-row-title"
          {...triggerProps}
        >
          {title}
        </Link>
      )}
      {tooltip}
      <TaskBlockLabels
        labels={blockLabels}
        appearances={appearances}
        conflictIconOnly
      />
    </div>
  );
}
