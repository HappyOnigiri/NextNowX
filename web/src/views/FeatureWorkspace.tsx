import {
  Link,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import {
  ArrowLeft,
  ClipboardList,
  Group,
  Pencil,
  Plus,
  RefreshCw,
  Ungroup,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { mutations } from "../api";
import type {
  Dependency,
  Feature,
  FeatureStatus,
  Project,
  PullRequest,
  Snapshot,
  Task,
  TaskGroup,
} from "../gen/nnx/v1/nnx_pb";
import { useDomainMutation, useSnapshot } from "../hooks";
import { featureStatusLabel, featureStatusToken } from "../i18n/domain";
import {
  readHideCompletedTasks,
  readShowTaskGroups,
  writeHideCompletedTasks,
  writeShowTaskGroups,
} from "../i18n/settings";
import { BatchPromptDialog } from "./BatchPromptDialog";
import { CopyableIdentifier } from "./CopyableIdentifier";
import { CreateTaskDialog } from "./CreateTaskDialog";
import type { PendingDependency } from "./dependencyGraph";
import { DocumentDialog } from "./DocumentDialog";
import { DocumentReferences } from "./DocumentReferences";
import { EditFeatureDialog } from "./EditFeatureDialog";
import { EntityIcon } from "./EntityIcon";
import { FeatureGraph } from "./FeatureGraph";
import { GraphSearchControl } from "./GraphSearchControl";
import type { GroupAction } from "./GraphTaskGroups";
import { IconButton } from "./IconButton";
import { MarkdownPreview } from "./MarkdownPreview";
import { StatusBadge } from "./StatusBadge";
import { TaskGroupOverlay } from "./TaskGroupDialogs";
import { TaskInspector } from "./TaskInspector";
import { type TaskNodeDocument } from "./TaskNode";
import {
  useGraphSearch,
  useGraphSearchShortcut,
  type GraphSearch,
} from "./useGraphSearch";
import {
  emptyHiddenDependencies,
  hideTasks,
  isFinishedTask,
  type VisibleGraph,
} from "./visibleGraph";

interface DocumentTarget {
  taskId: string;
  trigger: HTMLButtonElement;
}

// 作成ダイアログは、グラフの空白ドロップで開くときだけ依存の相手を伴う。
interface TaskDraft {
  dependency?: PendingDependency;
}

export function FeatureWorkspace() {
  const { featureId } = useParams({ from: "/features/$featureId" });
  const { group: groupId, task: taskId } = useSearch({
    from: "/features/$featureId",
  });
  const navigate = useNavigate();
  const snapshot = useSnapshot();
  const [taskDraft, setTaskDraft] = useState<TaskDraft>();
  const [groupAction, setGroupAction] = useState<GroupAction>();
  const [showFeatureEdit, setShowFeatureEdit] = useState(false);
  const [showBatchPrompt, setShowBatchPrompt] = useState(false);
  const [previewDocument, setPreviewDocument] = useState<TaskNodeDocument>();
  const [documentTarget, setDocumentTarget] = useState<DocumentTarget>();
  // 完了タスクの非表示は前回グラフをどう読んだかを表すので、次回の訪問時に
  // ブラウザローカルの設定から復元する。
  const [hideCompleted, setHideCompleted] = useState(readHideCompletedTasks);
  const changeHideCompleted = useCallback((hide: boolean) => {
    setHideCompleted(hide);
    writeHideCompletedTasks(hide);
  }, []);
  const data = snapshot.data;
  const feature = data?.features.find((item) => item.id === featureId);
  const project = data?.projects.find((item) => item.id === feature?.projectId);
  const workspaceData = useFeatureWorkspaceData(data, featureId);
  const { groups, tasks, dependencies, pullRequests } = workspaceData;
  const openGroup = groups.find((group) => group.id === groupId);
  const scope = openGroup?.id;
  const { selected, openInspector, closeInspector } = useTaskInspectorSelection(
    featureId,
    scope,
    taskId,
  );
  const visible = useVisibleGraph(tasks, dependencies, hideCompleted, scope);
  const search = useGraphSearch(visible.tasks, pullRequests);
  // Cmd/Ctrl+F はブラウザの検索を奪うので、キャンバスが前面にある間だけ受ける。
  // 手前でダイアログが開いているときは、その入力欄の検索を邪魔しない。
  const overlayOpen =
    taskDraft !== undefined ||
    previewDocument !== undefined ||
    documentTarget !== undefined ||
    showFeatureEdit ||
    groupAction !== undefined ||
    showBatchPrompt;
  useGraphSearchShortcut(Boolean(feature) && !overlayOpen, search.open);
  // 開いている作成ダイアログは開き直しても置き換えない。背景のツールバーへ
  // フォーカスが届くので、指定済みの依存と入力を消さずに残す。
  const openTaskDialog = useCallback((dependency?: PendingDependency) => {
    setTaskDraft(
      (current) => current ?? { ...(dependency ? { dependency } : {}) },
    );
  }, []);
  const openDocumentDialog = useCallback(
    (taskId: string, trigger: HTMLButtonElement) => {
      setDocumentTarget({ taskId, trigger });
    },
    [],
  );
  const sync = useDomainMutation((id: string) => mutations.sync(id));

  if (snapshot.isPending) return <WorkspaceLoading />;
  if (!feature || !data) return <WorkspaceMissing />;

  // 一覧から直接開くタスクは、グラフの絞り込みで隠れていても詳細を表示する。
  const selectable =
    taskId && selected === taskId && !scope ? tasks : visible.tasks;
  const selectedTask = selectable.find((task) => task.id === selected);
  return (
    <WorkspaceContent
      {...workspaceData}
      feature={feature}
      featureId={featureId}
      project={project}
      projects={data.projects}
      visible={visible}
      openGroup={openGroup}
      hideCompleted={hideCompleted}
      onHideCompletedChange={changeHideCompleted}
      search={search}
      selectedTask={selectedTask}
      previewDocument={previewDocument}
      documentTarget={documentTarget}
      taskDraft={taskDraft}
      showFeatureEdit={showFeatureEdit}
      groupAction={groupAction}
      onGroupAction={setGroupAction}
      showBatchPrompt={showBatchPrompt}
      syncPending={sync.isPending}
      onSync={() => {
        sync.mutate(featureId);
      }}
      onCreateTask={openTaskDialog}
      onEditTask={openInspector}
      onPreviewDocument={setPreviewDocument}
      onAddDocument={openDocumentDialog}
      onEditFeature={() => {
        setShowFeatureEdit(true);
      }}
      onCopyBatchPrompt={() => {
        setShowBatchPrompt(true);
      }}
      onCloseBatchPrompt={() => {
        setShowBatchPrompt(false);
      }}
      onCloseInspector={closeInspector}
      onClosePreview={() => {
        setPreviewDocument(undefined);
      }}
      onCloseDocumentDialog={() => {
        setDocumentTarget(undefined);
      }}
      onCloseTask={() => {
        setTaskDraft(undefined);
      }}
      onCloseFeatureEdit={() => {
        setShowFeatureEdit(false);
      }}
      onFeatureDeleted={() => {
        // 削除後はその feature へ辿れたリストへ戻る。読み取り専用なら、そもそも
        // 現れない概要ではなく、所有プロジェクトのアーカイブタブ。
        void navigate(deletedFeatureDestination(feature));
      }}
    />
  );
}

function WorkspaceLoading() {
  const { t } = useTranslation();
  return (
    <div className="state-message">
      <div className="spinner" />
      <h1>{t("workspace.loading")}</h1>
    </div>
  );
}

function WorkspaceMissing() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="state-message">
      <h1>{t("workspace.notFound")}</h1>
      <IconButton
        icon={ArrowLeft}
        label={t("workspace.returnOverview")}
        variant="secondary"
        onClick={() => void navigate({ to: "/" })}
      />
    </div>
  );
}

function deletedFeatureDestination(feature: Feature) {
  if (!feature.readOnly) return { to: "/" } as const;
  return {
    to: "/projects/$projectId",
    params: { projectId: feature.projectId },
    search: { features: "archived" },
  } as const;
}

// ワークスペースはスナップショットを 1 つの feature に絞り込む。memo をここに
// まとめることで、コンポーネント本体は描画と状態に専念できる。
function useFeatureWorkspaceData(
  data: Snapshot | undefined,
  featureId: string,
) {
  const tasks = useMemo(
    () => data?.tasks.filter((task) => task.featureId === featureId) ?? [],
    [data, featureId],
  );
  const groups = useMemo(
    () =>
      data?.taskGroups.filter((group) => group.featureId === featureId) ?? [],
    [data, featureId],
  );
  const taskIds = useMemo(() => new Set(tasks.map((task) => task.id)), [tasks]);
  const dependencies = useMemo(
    () =>
      data?.dependencies.filter((dependency) =>
        taskIds.has(dependency.blockerTaskId),
      ) ?? [],
    [data, taskIds],
  );
  const pullRequests = useMemo(
    () => new Map(data?.pullRequests.map((pr) => [pr.taskId, pr]) ?? []),
    [data],
  );
  const { documentsByTask, documentsByGroup } = useMemo(() => {
    const documentsByTask = new Map<string, TaskNodeDocument[]>();
    const documentsByGroup = new Map<string, TaskNodeDocument[]>();
    for (const document of data?.documents ?? []) {
      const owner = document.taskId || document.groupId;
      if (!owner) continue;
      const index = document.taskId ? documentsByTask : documentsByGroup;
      const documents = index.get(owner) ?? [];
      documents.push(document);
      index.set(owner, documents);
    }
    return { documentsByTask, documentsByGroup };
  }, [data]);
  // feature に属さないドキュメントは ID が欠けるのではなく空文字になるので、
  // 比較では空の値を弾く必要がある。
  const featureDocuments = useMemo(
    () =>
      data?.documents.filter(
        (document) =>
          document.featureId !== "" && document.featureId === featureId,
      ) ?? [],
    [data, featureId],
  );
  return {
    groups,
    tasks,
    dependencies,
    pullRequests,
    documentsByTask,
    featureDocuments,
    documentsByGroup,
  };
}

function useTaskInspectorSelection(
  featureId: string,
  groupId: string | undefined,
  taskId: string | undefined,
) {
  const navigate = useNavigate();
  const [selected, openInspector] = useState(taskId);
  const scope = JSON.stringify([featureId, groupId, taskId]);
  const [previousScope, setPreviousScope] = useState(scope);
  if (previousScope !== scope) {
    setPreviousScope(scope);
    openInspector(taskId);
  }

  function closeInspector() {
    openInspector(undefined);
    if (taskId) {
      void navigate({
        to: "/features/$featureId",
        params: { featureId },
        search: groupId ? { group: groupId } : {},
        replace: true,
      });
    }
  }
  return { selected, openInspector, closeInspector };
}

// レイアウトは渡されたものの同一性を見るので、フィルタを使わないときは複製では
// なくスナップショットが作った配列そのものを返す必要がある。
// グループ外と完了済みは 1 つの述語に束ね、隠す処理は 1 度だけ通す。
function useVisibleGraph(
  tasks: Task[],
  dependencies: Dependency[],
  hideCompleted: boolean,
  groupId: string | undefined,
): VisibleGraph {
  return useMemo(() => {
    if (!groupId && !hideCompleted)
      return {
        tasks,
        dependencies,
        hiddenDependencies: emptyHiddenDependencies,
      };
    return hideTasks(
      tasks,
      dependencies,
      (task) =>
        (groupId !== undefined && task.groupId !== groupId) ||
        (hideCompleted && isFinishedTask(task)),
    );
  }, [tasks, dependencies, hideCompleted, groupId]);
}

interface WorkspaceContentProps {
  feature: Feature;
  featureId: string;
  project: Project | undefined;
  projects: Project[];
  groups: TaskGroup[];
  tasks: Task[];
  visible: VisibleGraph;
  openGroup: TaskGroup | undefined;
  hideCompleted: boolean;
  onHideCompletedChange: (hide: boolean) => void;
  search: GraphSearch;
  pullRequests: Map<string, PullRequest>;
  documentsByTask: Map<string, TaskNodeDocument[]>;
  featureDocuments: TaskNodeDocument[];
  selectedTask: Task | undefined;
  previewDocument: TaskNodeDocument | undefined;
  documentTarget: DocumentTarget | undefined;
  taskDraft: TaskDraft | undefined;
  showFeatureEdit: boolean;
  groupAction: GroupAction | undefined;
  documentsByGroup: Map<string, TaskNodeDocument[]>;
  onGroupAction: (action: GroupAction | undefined) => void;
  showBatchPrompt: boolean;
  syncPending: boolean;
  onSync: () => void;
  onCreateTask: (dependency?: PendingDependency) => void;
  onEditTask: (taskId: string) => void;
  onPreviewDocument: (document: TaskNodeDocument) => void;
  onAddDocument: (taskId: string, trigger: HTMLButtonElement) => void;
  onEditFeature: () => void;
  onCopyBatchPrompt: () => void;
  onCloseBatchPrompt: () => void;
  onCloseInspector: () => void;
  onClosePreview: () => void;
  onCloseDocumentDialog: () => void;
  onCloseTask: () => void;
  onCloseFeatureEdit: () => void;
  onFeatureDeleted: () => void;
}

function WorkspaceContent(props: WorkspaceContentProps) {
  const [showGroups, setShowGroups] = useState(readShowTaskGroups);
  function toggleGroups() {
    setShowGroups(!showGroups);
    writeShowTaskGroups(!showGroups);
  }
  // 読み取り専用かはサーバーが決めるので、ワークスペースは feature 自身の
  // アーカイブフラグとプロジェクトの状態を組み合わせない。
  const readOnly = props.feature.readOnly;
  const hiddenTaskCount = graphTaskCount(props) - props.visible.tasks.length;
  const graphGroups = useGraphGroups(
    props.groups,
    props.tasks,
    props.visible.tasks,
  );
  return (
    <div className={readOnly ? "workspace is-archived" : "workspace"}>
      <FeatureWorkspaceHead
        props={props}
        readOnly={readOnly}
        showGroups={showGroups}
        onToggleGroups={toggleGroups}
      />
      {readOnly && <ArchivedNotice project={props.project} />}
      <div
        className={
          props.openGroup ? "workspace-body is-group-detail" : "workspace-body"
        }
      >
        {props.openGroup && (
          <GroupNavigation
            key={props.openGroup.id}
            group={props.openGroup}
            documents={props.documentsByGroup.get(props.openGroup.id) ?? []}
            onPreview={props.onPreviewDocument}
            readOnly={readOnly}
          />
        )}
        <FeatureGraph
          {...props.visible}
          {...(showGroups && !props.openGroup ? { groups: graphGroups } : {})}
          onGroupAction={props.onGroupAction}
          hiddenTaskCount={hiddenTaskCount}
          searchHighlight={props.search.highlight}
          searchTarget={props.search.target}
          pullRequests={props.pullRequests}
          documentsByTask={props.documentsByTask}
          onEditTask={props.onEditTask}
          onPreviewDocument={props.onPreviewDocument}
          onAddDocument={props.onAddDocument}
          onCreateTask={props.onCreateTask}
          taskLabelAppearances={props.feature.taskLabelAppearances}
          readOnly={readOnly}
        />
        {props.selectedTask && (
          <TaskInspector
            key={props.selectedTask.id}
            task={props.selectedTask}
            tasks={props.tasks}
            groups={props.groups}
            pullRequest={props.pullRequests.get(props.selectedTask.id)}
            documents={props.documentsByTask.get(props.selectedTask.id) ?? []}
            appearances={props.feature.taskLabelAppearances}
            readOnly={readOnly}
            onPreview={props.onPreviewDocument}
            {...(props.selectedTask.groupId
              ? { onAddReference: props.onAddDocument }
              : {})}
            onClose={props.onCloseInspector}
          />
        )}
      </div>
      <WorkspaceOverlays props={props} />
    </div>
  );
}

function graphTaskCount({ tasks, openGroup }: WorkspaceContentProps) {
  return openGroup
    ? tasks.filter((task) => task.groupId === openGroup.id).length
    : tasks.length;
}

function useGraphGroups(groups: TaskGroup[], tasks: Task[], visible: Task[]) {
  return useMemo(() => {
    if (tasks === visible) return groups;
    const populated = new Set(tasks.map((task) => task.groupId));
    const visibleGroups = new Set(visible.map((task) => task.groupId));
    return groups.filter(
      (group) => visibleGroups.has(group.id) || !populated.has(group.id),
    );
  }, [groups, tasks, visible]);
}

function GroupNavigation({
  group,
  documents,
  onPreview,
  readOnly,
}: {
  group: TaskGroup;
  documents: TaskNodeDocument[];
  onPreview: (document: TaskNodeDocument) => void;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  return (
    <nav
      className="workspace-group-navigation"
      aria-label={t("taskGroups.field")}
    >
      <Link
        to="/features/$featureId"
        params={{ featureId: group.featureId }}
        search={{}}
      >
        <ArrowLeft size={15} aria-hidden="true" />
        {t("taskGroups.backToFeature")}
      </Link>
      <div className="workspace-group-title">
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 長いグループ名をキーボードでスクロールできるようにする。 */}
        <h2 tabIndex={0}>{group.name}</h2>
        <CopyableIdentifier
          label={t("common.groupId")}
          value={group.id}
          valueOnly
        />
      </div>
      <DocumentReferences
        parent={{ groupId: group.id }}
        documents={documents}
        onPreview={onPreview}
        readOnly={readOnly}
      />
    </nav>
  );
}

function FeatureWorkspaceHead({
  props,
  readOnly,
  showGroups,
  onToggleGroups,
}: {
  props: WorkspaceContentProps;
  readOnly: boolean;
  showGroups: boolean;
  onToggleGroups: () => void;
}) {
  const { t } = useTranslation();
  return (
    <header className="workspace-head">
      <div
        className="workspace-title"
        title={props.feature.description || t("workspace.noDescription")}
      >
        <FeatureStatusBadge status={props.feature.displayStatus} />
        <h1>
          <EntityIcon kind="feature" size={17} />
          {props.feature.title}
        </h1>
        <CopyableIdentifier
          label={t("common.featureId")}
          value={props.feature.id}
          valueOnly
        />
        {props.project && (
          <p className="eyebrow">
            <Link
              to="/projects/$projectId"
              params={{ projectId: props.project.id }}
              search={{ features: "active" }}
              className="workspace-project-link"
            >
              {props.project.title}
            </Link>
          </p>
        )}
      </div>
      <div className="workspace-actions">
        <GraphSearchControl search={props.search} />
        <HideCompletedToggle
          checked={props.hideCompleted}
          onChange={props.onHideCompletedChange}
        />
        {!props.openGroup && (
          <IconButton
            icon={showGroups ? Group : Ungroup}
            label={t("workspace.showGroups")}
            role="switch"
            aria-checked={showGroups}
            className="workspace-group-toggle"
            iconOnly
            onClick={onToggleGroups}
          />
        )}
        <DocumentReferences
          parent={{ featureId: props.featureId }}
          documents={props.featureDocuments}
          onPreview={props.onPreviewDocument}
          readOnly={readOnly}
        />
        {!readOnly && (
          <IconButton
            icon={RefreshCw}
            label={t("workspace.refresh")}
            variant="secondary"
            busy={props.syncPending}
            onClick={props.onSync}
            disabled={props.syncPending}
          />
        )}
        {/* アーカイブ済みの feature でもコピーは使える。エージェントへの受け渡しは
            Next Now X を変更せず読むだけだから。 */}
        <IconButton
          icon={ClipboardList}
          label={t("batchPrompt.open")}
          variant="secondary"
          onClick={props.onCopyBatchPrompt}
        />
        {!readOnly && (
          <IconButton
            icon={Plus}
            label={t("workspace.addTask")}
            variant="primary"
            className="workspace-add-task"
            onClick={() => {
              props.onCreateTask();
            }}
          />
        )}
        <IconButton
          icon={Pencil}
          label={
            readOnly ? t("workspace.manageFeature") : t("workspace.editFeature")
          }
          variant="secondary"
          iconOnly
          onClick={props.onEditFeature}
        />
      </div>
    </header>
  );
}

// このフィルタは 1 つのグラフを読む間に切り替えるもので次回の訪問では戻るため、
// 永続設定が集まる設定ダイアログではなく、対象のキャンバスに置く。
function HideCompletedToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (hide: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="hide-completed-toggle">
      {/* 狭い画面では文言が省かれるので、隣のテキストに頼らず
          コントロール自身が名前を持つ。 */}
      <input
        type="checkbox"
        role="switch"
        aria-label={t("workspace.hideCompleted")}
        title={t("workspace.hideCompleted")}
        checked={checked}
        onChange={(event) => {
          onChange(event.currentTarget.checked);
        }}
      />
      <span>{t("workspace.hideCompleted")}</span>
    </label>
  );
}

// ヘッダーはサーバーが導出した状態を、feature 一覧と同じ値で表示する。自動の
// ままの feature もどちらの場所でも同じに読める。
function FeatureStatusBadge({ status }: { status: FeatureStatus }) {
  const { t } = useTranslation();
  return (
    <StatusBadge
      className={`status-${featureStatusToken(status)}`}
      label={featureStatusLabel(status, t)}
      title={t("workspace.featureStatus")}
    />
  );
}

// 読み取り専用の理由は 2 つあり、対処も違う。feature の復元か、プロジェクトの
// 再開。feature もアーカイブ済みならプロジェクト側が優先される。feature だけ
// 戻しても何も変わらないため。
function ArchivedNotice({ project }: { project: Project | undefined }) {
  const { t } = useTranslation();
  if (project?.archived)
    return (
      <div className="archived-notice" role="status">
        <strong>{t("workspace.projectArchivedLabel")}</strong>
        <span>
          {t("workspace.projectArchivedDetail", { title: project.title })}
        </span>
        <Link
          to="/projects/$projectId"
          params={{ projectId: project.id }}
          search={{ features: "archived" }}
        >
          {t("workspace.openProject")}
        </Link>
      </div>
    );
  return (
    <div className="archived-notice" role="status">
      <strong>{t("workspace.archivedLabel")}</strong>
      <span>{t("workspace.archivedDetail")}</span>
    </div>
  );
}

function TaskCreateOverlay({
  draft,
  featureId,
  tasks,
  groups,
  groupId,
  onClose,
}: {
  draft: TaskDraft;
  featureId: string;
  tasks: Task[];
  groups: TaskGroup[];
  groupId: string | undefined;
  onClose: () => void;
}) {
  const dependency = draft.dependency;
  const title = tasks.find((task) => task.id === dependency?.taskId)?.title;
  return (
    <CreateTaskDialog
      featureId={featureId}
      groups={groups}
      defaultGroupId={groupId}
      onClose={onClose}
      {...(dependency
        ? {
            dependency: {
              value: dependency,
              title: title ?? dependency.taskId,
            },
          }
        : {})}
    />
  );
}

function WorkspaceOverlays({ props }: { props: WorkspaceContentProps }) {
  return (
    <>
      {props.previewDocument && (
        <MarkdownPreview
          key={props.previewDocument.id}
          document={props.previewDocument}
          onClose={props.onClosePreview}
        />
      )}
      {props.documentTarget && (
        <DocumentDialog
          mode="add"
          taskId={props.documentTarget.taskId}
          trigger={props.documentTarget.trigger}
          onClose={props.onCloseDocumentDialog}
        />
      )}
      {props.showBatchPrompt && (
        <BatchPromptDialog
          featureId={props.featureId}
          tasks={props.tasks}
          onClose={props.onCloseBatchPrompt}
        />
      )}
      {props.taskDraft && (
        <TaskCreateOverlay
          draft={props.taskDraft}
          featureId={props.featureId}
          tasks={props.tasks}
          groups={props.groups}
          groupId={props.openGroup?.id}
          onClose={props.onCloseTask}
        />
      )}
      {props.groupAction && (
        <TaskGroupOverlay
          action={props.groupAction}
          documents={
            props.documentsByGroup.get(props.groupAction.group.id) ?? []
          }
          groups={props.groups}
          readOnly={props.feature.readOnly}
          onClose={() => {
            props.onGroupAction(undefined);
          }}
        />
      )}
      {props.showFeatureEdit && (
        <EditFeatureDialog
          feature={props.feature}
          projects={props.projects}
          onClose={props.onCloseFeatureEdit}
          onDeleted={props.onFeatureDeleted}
        />
      )}
    </>
  );
}
