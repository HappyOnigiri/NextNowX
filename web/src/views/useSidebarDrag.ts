import { useEffect, useRef, useState, type PointerEvent } from "react";
import { holdRefresh } from "../refresh-gate";

export interface SidebarItem {
  scope: string;
  id: string;
  title: string;
}

export interface SidebarDrop {
  id: string;
  edge: "before" | "after";
}

interface Gesture {
  item: SidebarItem;
  pointerId: number;
  startY: number;
  started: boolean;
  releaseRefresh: () => void;
}

function dropAt(
  gesture: Gesture,
  event: PointerEvent,
): SidebarDrop | undefined {
  const { item } = gesture;
  const hit = document.elementFromPoint(event.clientX, event.clientY);
  const target = hit?.closest<HTMLElement>(
    item.scope === "" ? '[data-tree-scope=""]' : "[data-tree-scope]",
  );
  const id = target?.dataset["treeId"];
  if (!id || id === item.id || target.dataset["treeScope"] !== item.scope)
    return;
  const row = target.firstElementChild?.getBoundingClientRect();
  if (!row) return;
  return {
    id,
    edge: event.clientY < (row.top + row.bottom) / 2 ? "before" : "after",
  };
}

export function useSidebarDrag(
  onDrop: (source: SidebarItem, drop: SidebarDrop) => void,
) {
  const gesture = useRef<Gesture | undefined>(undefined);
  const dragged = useRef(false);
  const [drag, setDrag] = useState<
    { source: SidebarItem; drop: SidebarDrop | undefined } | undefined
  >();

  useEffect(() => () => gesture.current?.releaseRefresh(), []);

  function cancel() {
    const current = gesture.current;
    if (!current) return;
    gesture.current = undefined;
    setDrag(undefined);
    current.releaseRefresh();
  }

  function start(event: PointerEvent<HTMLButtonElement>, item: SidebarItem) {
    if (event.button !== 0 || gesture.current) return;
    dragged.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      item,
      pointerId: event.pointerId,
      startY: event.clientY,
      started: false,
      releaseRefresh: holdRefresh(),
    };
  }

  function move(event: PointerEvent) {
    const current = gesture.current;
    if (current?.pointerId !== event.pointerId) return;
    if (!current.started && Math.abs(event.clientY - current.startY) < 4)
      return;
    current.started = true;
    dragged.current = true;
    setDrag({ source: current.item, drop: dropAt(current, event) });
  }

  function end(event: PointerEvent) {
    const current = gesture.current;
    if (current?.pointerId !== event.pointerId) return;
    const drop = current.started ? dropAt(current, event) : undefined;
    if (drop) onDrop(current.item, drop);
    cancel();
  }

  function interrupt(event: PointerEvent) {
    if (gesture.current?.pointerId === event.pointerId) cancel();
  }

  return {
    drag,
    start,
    move,
    end,
    interrupt,
    cancel,
    wasDragged: () => dragged.current,
  };
}
