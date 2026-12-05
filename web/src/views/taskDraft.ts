import { useState } from "react";
import { mutations } from "../api";
import type { Task, TaskKind, TaskStatus } from "../gen/nnx/v1/nnx_pb";
import { useDomainMutation } from "../hooks";

interface TaskDraft {
  title: string;
  status: TaskStatus;
  kind: TaskKind;
  assignee: string;
  groupId?: string | undefined;
  color?: string | undefined;
}

export interface TaskDraftController {
  draft: TaskDraft;
  dirty: boolean;
  pending: boolean;
  error: Error | null;
  setDraft: (next: TaskDraft) => void;
  save: () => void;
}

function draftOf(task: Task): TaskDraft {
  return {
    title: task.title,
    status: task.status,
    kind: task.kind,
    assignee: task.assignee,
  };
}

// 保存はインスペクタのフッタ 1 つなので、下書きはフォームではなくインスペクタが
// 持つ。別の task を選んだときの入れ替えは、インスペクタを task の id で
// key しているので React が行う。docs/design/webui.md を参照。
export function useTaskDraft(task: Task): TaskDraftController {
  const updateTask = useDomainMutation(mutations.updateTask);
  const [draft, setDraft] = useState(() => draftOf(task));
  const saved = draftOf(task);
  const { groupId, color, ...fields } = draft;
  const groupChanged = groupId !== undefined && groupId !== task.groupId;
  const colorChanged = color !== undefined && color !== task.color;
  return {
    draft,
    dirty:
      groupChanged ||
      colorChanged ||
      draft.title !== saved.title ||
      draft.status !== saved.status ||
      draft.kind !== saved.kind ||
      draft.assignee !== saved.assignee,
    pending: updateTask.isPending,
    error: updateTask.error,
    setDraft,
    save: () => {
      const input = { id: task.id, ...fields };
      if (!groupChanged && !colorChanged) {
        updateTask.mutate(input);
        return;
      }
      updateTask.mutate(
        {
          ...input,
          ...(groupChanged ? { groupId } : {}),
          ...(colorChanged ? { color } : {}),
        },
        {
          onSuccess: () => {
            setDraft((current) => ({
              ...current,
              groupId:
                current.groupId === groupId ? undefined : current.groupId,
              color: current.color === color ? undefined : current.color,
            }));
          },
        },
      );
    },
  };
}
