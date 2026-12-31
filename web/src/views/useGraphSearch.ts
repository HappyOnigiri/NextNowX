import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PullRequest, Task } from "../gen/nnx/v1/nnx_pb";
import {
  emptyGraphSearchHighlight,
  matchesGraphSearch,
  type GraphSearchHighlight,
  type GraphSearchTarget,
} from "./graphSearch";
import { taskIdOrder } from "./useGraphLayout";

// 検索語は URL にもブラウザローカルにも残さない。1 回の閲覧の中で使う一時的な
// 操作だからである。docs/design/webui.md を参照。
export interface GraphSearch {
  opened: boolean;
  input: string;
  // 検索語が空のときは undefined とし、一致 0 件と区別する。
  matchCount: number | undefined;
  // 移動先が一致の何件目か。まだ移動していなければ undefined。
  position: number | undefined;
  // 移動先のタスク。検索欄に焦点を残したまま、どこへ移動したかを読み上げる。
  current: Task | undefined;
  highlight: GraphSearchHighlight;
  target: GraphSearchTarget | undefined;
  inputRef: React.RefObject<HTMLInputElement | null>;
  open: () => void;
  close: () => void;
  change: (value: string) => void;
  step: (direction: "next" | "previous") => void;
}

export function useGraphSearch(
  tasks: Task[],
  pullRequests: Map<string, PullRequest>,
): GraphSearch {
  const [opened, setOpened] = useState(false);
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const query = opened ? input.trim() : "";
  const matchedIds = useMemo(
    () => findMatchedIds(tasks, pullRequests, query),
    [tasks, pullRequests, query],
  );
  const { index, target, moveTo, reset } = useSearchTarget(matchedIds);
  const currentId = target?.taskId;
  const highlight = useMemo(
    () =>
      matchedIds.length === 0
        ? emptyGraphSearchHighlight
        : { matchedIds: new Set(matchedIds), currentId },
    [matchedIds, currentId],
  );
  const current = tasks.find((task) => task.id === currentId);
  const open = useCallback(() => {
    setOpened(true);
    // 既に開いているときは打ち直せるよう、入力欄へ戻して全選択する。
    const field = inputRef.current;
    if (!field) return;
    field.focus();
    field.select();
  }, []);
  const change = useCallback(
    (value: string) => {
      setInput(value);
      reset();
    },
    [reset],
  );
  const close = useCallback(() => {
    setOpened(false);
    change("");
  }, [change]);

  // 端まで行ったら反対側の端へ戻る。未選択の index は -1 なので、次なら先頭、
  // 前なら末尾になる。
  function step(direction: "next" | "previous") {
    const count = matchedIds.length;
    const next =
      direction === "next"
        ? (index + 1) % count
        : (index <= 0 ? count : index) - 1;
    const taskId = matchedIds[next];
    if (taskId !== undefined) moveTo(taskId);
  }

  return {
    opened,
    input,
    matchCount: query === "" ? undefined : matchedIds.length,
    position: target ? index + 1 : undefined,
    current,
    highlight,
    target,
    inputRef,
    open,
    close,
    change,
    step,
  };
}

// 照合は空の検索語を全件一致とみなすので、空のときの一致なしはここで決める。
function findMatchedIds(
  tasks: Task[],
  pullRequests: Map<string, PullRequest>,
  query: string,
): string[] {
  if (query === "") return [];
  return tasks
    .filter((task) =>
      matchesGraphSearch(task, pullRequests.get(task.id), query),
    )
    .map((task) => task.id)
    .sort((left, right) => taskIdOrder.compare(left, right));
}

// 現在位置は番号ではなくタスク ID で持つ。データの取り直しで一致が増減しても、
// 移動したタスクを指し続ける。
function useSearchTarget(matchedIds: string[]) {
  const [requested, setRequested] = useState<GraphSearchTarget>();
  // 検索語を変えても番号は戻さない。戻すと、次の移動がグラフ側で処理済みの
  // 指示と同じ番号になる。
  const sequence = useRef(0);
  const index = requested ? matchedIds.indexOf(requested.taskId) : -1;
  // 一致から外れた移動先は捨てる。残すと、再び一致したときに、画面の位置と
  // 食い違う現在位置が復活する。
  if (requested && index < 0) setRequested(undefined);
  const moveTo = useCallback((taskId: string) => {
    sequence.current += 1;
    setRequested({ taskId, sequence: sequence.current });
  }, []);
  const reset = useCallback(() => {
    setRequested(undefined);
  }, []);
  return {
    index,
    target: index < 0 ? undefined : requested,
    moveTo,
    reset,
  };
}

export function useGraphSearchShortcut(enabled: boolean, open: () => void) {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    if (!enabled) return;
    const handle = (event: KeyboardEvent) => {
      if (event.key !== "f" || event.altKey || event.shiftKey) return;
      if (!event.metaKey && !event.ctrlKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest('[aria-modal="true"]')
      )
        return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", handle);
    return () => {
      window.removeEventListener("keydown", handle);
    };
  }, [enabled]);
}
