import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { ExternalLink, Eye, Pencil, Plus } from "lucide-react";
import { useContext, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  DocumentKind,
  type TaskBlockLabel,
  type TaskDisplayState,
  type TaskKind,
  type TaskLabelAppearances,
} from "../gen/nnx/v1/nnx_pb";
import { taskDisplayStateToken } from "../i18n/domain";
import { CopyableIdentifier } from "./CopyableIdentifier";
import { EntityIcon } from "./EntityIcon";
import { GraphSearchHighlightContext } from "./graphSearch";
import { IconButton } from "./IconButton";
import { PullRequestFlags } from "./PullRequestFlags";
import { taskCardColors } from "./taskCardColors";
import { TaskGroupRow } from "./TaskGroupRow";
import { TaskKindLabel } from "./TaskKindLabel";
import { TaskPromptCopyButton } from "./TaskPromptCopyButton";
import { TaskBlockLabels, TaskStatusBadge } from "./TaskStateBadges";
import { useOverflowTooltip } from "./useOverflowTooltip";
import type { HiddenDependencies } from "./visibleGraph";

export interface TaskNodeDocument {
  id: string;
  kind: DocumentKind;
  title: string;
  locator: string;
  isImplementationPlan: boolean;
}

interface TaskNodePort {
  id: string;
  top: number;
}

const emptyPorts: TaskNodePort[] = [];

interface TaskNodeData extends Record<string, unknown> {
  title: string;
  compact?: boolean;
  color: string;
  assignee: string;
  state: TaskDisplayState;
  kind?: TaskKind;
  // dormant はその task を今は見なくてよいかで、ステータス 1 つからは読み取れ
  // ない。ノードの面の明暗で示す。docs/design/webui.md を参照。
  dormant: boolean;
  // blocked は沈んでいる理由が blocker 待ちかで、決着済みと区別して枠を残す。
  blocked: boolean;
  blockLabels: TaskBlockLabel[];
  taskLabelAppearances?: TaskLabelAppearances | undefined;
  hasImplementationPlan: boolean;
  stale: boolean;
  // syncError は本文をそのまま tooltip に載せるので、真偽ではなく文言で持つ。
  syncError: string;
  pullRequest: { label: string; url: string } | undefined;
  documents: TaskNodeDocument[];
  hiddenDependencies?: HiddenDependencies;
  incomingPorts?: TaskNodePort[];
  outgoingPorts?: TaskNodePort[];
  readOnly: boolean;
  onEdit: () => void;
  onPreview: (document: TaskNodeDocument) => void;
  onAddReference?: (trigger: HTMLButtonElement) => void;
}
export type TaskFlowNode = Node<TaskNodeData, "task">;
type TaskGroupFlowNode = Node<
  { incomingPorts: TaskNodePort[]; outgoingPorts: TaskNodePort[] },
  "taskGroup"
>;
export type GraphFlowNode = TaskFlowNode | TaskGroupFlowNode;

// React Flow は接続可否で絞らず距離だけで接続先を選ぶため、接続を拒む port が
// スナップ半径を奪ってしまう。そこで port は接続の終端を受け入れ、結果として
// 同じタスクの組に解決される。
function TaskEdgePorts({
  incoming,
  isConnectable,
  outgoing,
}: {
  incoming: TaskNodePort[];
  isConnectable: boolean;
  outgoing: TaskNodePort[];
}) {
  return (
    <>
      {incoming.map((port) => (
        <Handle
          aria-hidden="true"
          className="task-edge-port"
          id={port.id}
          isConnectable={isConnectable}
          isConnectableEnd={isConnectable}
          isConnectableStart={false}
          key={port.id}
          position={Position.Left}
          style={{ top: port.top }}
          tabIndex={-1}
          type="target"
        />
      ))}
      {outgoing.map((port) => (
        <Handle
          aria-hidden="true"
          className="task-edge-port"
          id={port.id}
          isConnectable={isConnectable}
          isConnectableEnd={isConnectable}
          isConnectableStart={false}
          key={port.id}
          position={Position.Right}
          style={{ top: port.top }}
          tabIndex={-1}
          type="source"
        />
      ))}
    </>
  );
}

export function TaskGroupNode({ id, data }: NodeProps<TaskGroupFlowNode>) {
  const updateNodeInternals = useUpdateNodeInternals();
  const { incomingPorts, outgoingPorts } = data;

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, incomingPorts, outgoingPorts, updateNodeInternals]);

  return (
    <TaskEdgePorts
      incoming={incomingPorts}
      outgoing={outgoingPorts}
      isConnectable={false}
    />
  );
}

// このスタブは、非表示の完了タスクへの依存を切れたエッジとして見せ、代表して
// いる非表示タスクの名前を示す。
// docs/design/webui.md を参照。
function HiddenDependencyStub({
  direction,
  titles,
}: {
  direction: "in" | "out";
  titles: string[];
}) {
  const { t } = useTranslation();
  if (titles.length === 0) return null;
  const label = t(
    direction === "in"
      ? "workspace.flow.hiddenBlockers"
      : "workspace.flow.hiddenBlocked",
    { titles: titles.join(", ") },
  );
  return (
    <span
      className={`node-hidden-dependency node-hidden-dependency-${direction}`}
      role="img"
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 28 12" width="28" height="12" focusable="false">
        <path d="M0 6 H19" />
        <path d="M19 2 L27 6 L19 10 Z" />
      </svg>
    </span>
  );
}

function TaskHiddenDependencies({
  dependencies,
}: {
  dependencies: HiddenDependencies | undefined;
}) {
  return (
    <>
      <HiddenDependencyStub
        direction="in"
        titles={dependencies?.blockers ?? []}
      />
      <HiddenDependencyStub
        direction="out"
        titles={dependencies?.blocked ?? []}
      />
    </>
  );
}

function useSearchMatch(taskId: string) {
  const { t } = useTranslation();
  const { matchedIds, currentId } = useContext(GraphSearchHighlightContext);
  if (!matchedIds.has(taskId)) return { className: "", label: null };
  const current = taskId === currentId;
  // 枠は見た目だけの区別なので、支援技術には同じことを文言で残す。
  return {
    className: current
      ? "is-search-match is-search-current"
      : "is-search-match",
    label: (
      <span className="node-search-match">
        {t(current ? "workspace.searchCurrentMatch" : "workspace.searchMatch")}
      </span>
    ),
  };
}

export function TaskNode({
  id,
  data,
  selected,
  isConnectable,
}: NodeProps<TaskFlowNode>) {
  const { t } = useTranslation();
  const updateNodeInternals = useUpdateNodeInternals();
  const { triggerProps, tooltip } = useOverflowTooltip(data.title);
  const searchMatch = useSearchMatch(id);
  const incomingPorts = data.incomingPorts ?? emptyPorts;
  const outgoingPorts = data.outgoingPorts ?? emptyPorts;

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, incomingPorts, outgoingPorts, updateNodeInternals]);

  if (data.compact) {
    return (
      <div className={`graph-group-row ${searchMatch.className}`}>
        {searchMatch.label}
        <TaskHiddenDependencies dependencies={data.hiddenDependencies} />
        <TaskGroupRow
          state={data.state}
          kind={data.kind}
          appearances={data.taskLabelAppearances}
          blockLabels={data.blockLabels}
          title={data.title}
          onOpen={data.onEdit}
        />
      </div>
    );
  }

  return (
    <div
      className={`task-node state-${taskDisplayStateToken(data.state)} ${data.dormant ? "is-dormant" : ""} ${data.blocked ? "is-dependency-blocked" : ""} ${selected ? "is-selected" : ""} ${searchMatch.className}`}
      style={taskCardColors(data.color)}
    >
      {searchMatch.label}
      <Handle
        type="target"
        position={Position.Left}
        className="task-handle task-handle-target"
        isConnectable={isConnectable}
        tabIndex={isConnectable ? 0 : -1}
        aria-label={t("workspace.flow.blockedHandle")}
        title={t("workspace.flow.blockedHandle")}
      />
      <TaskEdgePorts
        incoming={incomingPorts}
        isConnectable={isConnectable}
        outgoing={outgoingPorts}
      />
      <TaskHiddenDependencies dependencies={data.hiddenDependencies} />
      <div className="task-node-head">
        <div className="task-node-actions nodrag nowheel nopan">
          <CopyableIdentifier label={t("common.taskId")} value={id} valueOnly />
          {/* コピーはアーカイブ済みのタスクでも使える。エージェントに作業を
              渡すのは Next Now X を読むだけで、変更はしないため。 */}
          <TaskPromptCopyButton
            taskId={id}
            hasImplementationPlan={data.hasImplementationPlan}
            size="compact"
          />
          <IconButton
            icon={data.readOnly ? Eye : Pencil}
            label={
              data.readOnly
                ? t("workspace.viewTask", { title: data.title })
                : t("workspace.editTask", { title: data.title })
            }
            variant="secondary"
            size="compact"
            iconOnly
            className="node-edit"
            onClick={data.onEdit}
          />
        </div>
      </div>
      {/* ステータスとブロックラベルは 1 つの並びとして読むので同じ行に置く。
          操作の下に敷けば幅を丸ごと使えて、2 個目のラベルから折り返す。 */}
      <p className="task-node-badges">
        <TaskStatusBadge
          state={data.state}
          kind={data.kind}
          appearances={data.taskLabelAppearances}
        />
        <TaskBlockLabels
          labels={data.blockLabels}
          appearances={data.taskLabelAppearances}
        />
      </p>
      <div className="task-node-title">
        <TaskKindLabel kind={data.kind} />
        <h3 {...triggerProps}>{data.title}</h3>
        {tooltip}
      </div>
      {/* 担当者はアセットではなくタイトルに属するので、責任を負う名前の
          すぐ下に置く。 */}
      {data.assignee && (
        <p className="node-assignee">
          <EntityIcon kind="assignee" size={13} />
          <span>{data.assignee}</span>
        </p>
      )}
      <NodeAssets data={data} />
      <Handle
        type="source"
        position={Position.Right}
        className="task-handle task-handle-source"
        isConnectable={isConnectable}
        tabIndex={isConnectable ? 0 : -1}
        aria-label={t("workspace.flow.blockerHandle")}
        title={t("workspace.flow.blockerHandle")}
      />
    </div>
  );
}

// 参照の追加は項目がもう 1 つ増えることではなく操作なので、アセット一覧の行を
// 繰り返さず、その下に独自の形で置く。
function NodeAssets({ data }: { data: TaskNodeData }) {
  const { t } = useTranslation();
  const hasAssets = Boolean(data.pullRequest) || data.documents.length > 0;
  return (
    <>
      {hasAssets && <NodeAssetList data={data} />}
      {!data.readOnly && (
        <button
          type="button"
          className="node-add-reference nodrag nowheel nopan"
          aria-label={t("workspace.addTaskReference", { title: data.title })}
          title={t("workspace.addTaskReference", { title: data.title })}
          onClick={(event) => {
            data.onAddReference?.(event.currentTarget);
          }}
        >
          <Plus aria-hidden="true" focusable="false" size={14} />
          <span>{t("workspace.addReference")}</span>
        </button>
      )}
    </>
  );
}

function NodeAssetList({ data }: { data: TaskNodeData }) {
  const { t } = useTranslation();
  return (
    <div className="node-assets nodrag nowheel nopan">
      {data.pullRequest && (
        /* 異常は pull request 自身のものなのでその行に置くが、リンクの中には
           入れない。中に置くと tooltip がリンクに吸われ、理由が読めない。 */
        <div className="node-asset-pr-row">
          <a
            aria-label={`${t("taskCard.pullRequest")} ${data.pullRequest.label}`}
            className="node-asset node-asset-pr"
            href={data.pullRequest.url}
            target="_blank"
            rel="noreferrer"
          >
            {/* 種別は "PR" の文字ではなく他画面と同じグリフで示す。読み上げ用の
                名前はグリフでは作れないので、リンクの aria-label で補う。 */}
            <EntityIcon kind="pullRequest" size={14} />
            <b>{data.pullRequest.label}</b>
            <ExternalLink aria-hidden="true" focusable="false" size={14} />
          </a>
          {(data.stale || data.syncError) && (
            <span className="node-asset-flags">
              <PullRequestFlags stale={data.stale} syncError={data.syncError} />
            </span>
          )}
        </div>
      )}
      {[...data.documents]
        .sort(
          (left, right) =>
            Number(right.isImplementationPlan) -
            Number(left.isImplementationPlan),
        )
        .map((document) =>
          document.kind === DocumentKind.URL ? (
            <a
              className="node-asset"
              href={document.locator}
              target="_blank"
              rel="noreferrer"
              key={document.id}
            >
              <span>{document.isImplementationPlan ? "PLAN" : "URL"}</span>
              <b>{document.title || document.locator}</b>
              <ExternalLink aria-hidden="true" focusable="false" size={14} />
            </a>
          ) : (
            <button
              type="button"
              className="node-asset"
              onClick={() => {
                data.onPreview(document);
              }}
              key={document.id}
            >
              <span>
                {document.isImplementationPlan
                  ? "PLAN"
                  : document.kind === DocumentKind.LOCAL_FILE
                    ? "FILE"
                    : "MD"}
              </span>
              <b>
                {document.title ||
                  document.locator ||
                  t("inspector.referenceFallback")}
              </b>
            </button>
          ),
        )}
    </div>
  );
}
