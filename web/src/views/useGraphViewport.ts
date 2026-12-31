import type { OnMove, ReactFlowInstance } from "@xyflow/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { readGraphZoom, writeGraphZoom } from "../i18n/settings";
import type { DependencyFlowEdge } from "./dependencyGraph";
import type { GraphSearchTarget } from "./graphSearch";
import type { GraphFlowNode } from "./TaskNode";

type GraphFlow = ReactFlowInstance<GraphFlowNode, DependencyFlowEdge>;

function centerOn(nodes: GraphFlowNode[], flow: GraphFlow, zoom: number) {
  const bounds = flow.getNodesBounds(nodes);
  void flow.setCenter(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
    {
      zoom,
      // 既定の補間は移動の途中で縮小する。次の移動に中断されると、縮小した倍率が
      // onMoveEnd からユーザーの倍率として保存される。
      interpolate: "linear",
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : 260,
    },
  );
}

function useCenterOnNodes(
  nodes: GraphFlowNode[],
  flow: GraphFlow | undefined,
  graphZoom: React.RefObject<number>,
) {
  // 中央寄せはユーザーのパン位置を奪うので、表示するタスクの集合が変わった
  // ときや、概要の行と個別カードを切り替えたときに行う。
  const centeredKey = useRef<string>(undefined);
  useEffect(() => {
    if (!nodes.length || !flow) return;
    // キーはレイアウト済みのノードから作る。tasks から作ると座標が入る前に
    // 走り、古い座標で寄せてしまう。
    const key = nodes
      .map(({ id, type, data }) =>
        type === "task" && data.compact ? `${id}:row` : id,
      )
      .join("\n");
    if (key === centeredKey.current) return;
    centeredKey.current = key;
    centerOn(nodes, flow, graphZoom.current);
  }, [nodes, flow, graphZoom]);
}

function useCenterOnSearchTarget(
  nodes: GraphFlowNode[],
  flow: GraphFlow | undefined,
  graphZoom: React.RefObject<number>,
  target: GraphSearchTarget | undefined,
  layoutPending: boolean,
) {
  // データの取り直しでも nodes は変わる。処理済みの番号を覚え、ユーザーが
  // 動かした画面を前の移動先へ戻さない。
  const handledSequence = useRef<number>(undefined);
  useEffect(() => {
    if (!flow || !target || layoutPending) return;
    if (target.sequence === handledSequence.current) return;
    const node = nodes.find(({ id }) => id === target.taskId);
    // まだ配置されていなければ処理済みにせず、次のレイアウトで寄せる。
    if (!node) return;
    handledSequence.current = target.sequence;
    centerOn([node], flow, graphZoom.current);
  }, [nodes, flow, graphZoom, target, layoutPending]);
}

export function useGraphViewport(
  nodes: GraphFlowNode[],
  flow: GraphFlow | undefined,
  searchTarget: GraphSearchTarget | undefined,
  layoutPending: boolean,
) {
  const [initialGraphZoom] = useState(readGraphZoom);
  const graphZoom = useRef(initialGraphZoom);
  const onMoveEnd = useCallback<OnMove>((_event, viewport) => {
    graphZoom.current = viewport.zoom;
    writeGraphZoom(viewport.zoom);
  }, []);
  // 両方が同じ更新で走ったときに検索の移動先が残るよう、この順で呼ぶ。
  useCenterOnNodes(nodes, flow, graphZoom);
  useCenterOnSearchTarget(nodes, flow, graphZoom, searchTarget, layoutPending);
  return { initialGraphZoom, onMoveEnd };
}
