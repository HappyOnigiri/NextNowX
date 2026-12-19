import { create } from "@bufbuild/protobuf";
import { createClient } from "@connectrpc/connect";
import { createConnectTransport } from "@connectrpc/connect-web";
import {
  AddDependencyRequestSchema,
  AddDocumentRequestSchema,
  AddGitHubAuthMethodRequestSchema,
  AddGitHubHostRequestSchema,
  ApplyUpdateRequestSchema,
  AttachPullRequestRequestSchema,
  CreateFeatureRequestSchema,
  CreateProjectRequestSchema,
  CreateTaskGroupRequestSchema,
  CreateTaskRequestSchema,
  DeleteDocumentRequestSchema,
  DeleteFeatureRequestSchema,
  DeleteGitHubAuthMethodRequestSchema,
  DeleteGitHubHostRequestSchema,
  DeleteProjectRequestSchema,
  DeleteTaskGroupRequestSchema,
  DeleteTaskRequestSchema,
  DetachPullRequestRequestSchema,
  DocumentKind,
  GetBatchPromptRequestSchema,
  GetConfigRequestSchema,
  GetDebugReportRequestSchema,
  GetDocumentRequestSchema,
  GetGitHubSyncStatusRequestSchema,
  GetPromptTemplatesRequestSchema,
  GetSnapshotRequestSchema,
  GetTaskLabelConfigRequestSchema,
  GetTaskPromptRequestSchema,
  GetUpdateStatusRequestSchema,
  MoveFeatureRequestSchema,
  MoveProjectRequestSchema,
  NNXService,
  ReadDocumentContentRequestSchema,
  RemoveDependencyRequestSchema,
  ReorderGitHubAuthMethodsRequestSchema,
  SelectLocalFileRequestSchema,
  SkipUpdateVersionRequestSchema,
  SyncGitHubIfDueRequestSchema,
  SyncRequestSchema,
  TaskPromptKind,
  UpdateDocumentRequestSchema,
  UpdateFeatureRequestSchema,
  UpdateGitHubAuthMethodRequestSchema,
  UpdateGitHubHostRequestSchema,
  UpdateGitHubSyncConfigRequestSchema,
  UpdateLanguageConfigRequestSchema,
  UpdateProjectRequestSchema,
  UpdatePromptTemplatesRequestSchema,
  UpdateTaskGroupRequestSchema,
  UpdateTaskLabelConfigRequestSchema,
  UpdateTaskRequestSchema,
  ValidateConfigRequestSchema,
  WatchRevisionRequestSchema,
  type DebugReport,
  type FeatureStatus,
  type GetBatchPromptResponse,
  type GetTaskPromptResponse,
  type GithubAuthMethodType,
  type GitHubConfig,
  type GitHubSyncStatus,
  type PromptTemplates,
  type Snapshot,
  type TaskKind,
  type TaskLabelConfig,
  type TaskLabelOverridesUpdate,
  type TaskStatus,
  type UpdateStatus,
  type WatchRevisionResponse,
} from "./gen/nnx/v1/nnx_pb";

const transport = createConnectTransport({ baseUrl: window.location.origin });
const client = createClient(NNXService, transport);

export async function getSnapshot(): Promise<Snapshot> {
  const response = await client.getSnapshot(create(GetSnapshotRequestSchema));
  if (!response.snapshot)
    throw new Error("The server returned an empty snapshot.");
  return response.snapshot;
}

export async function getConfig(): Promise<GitHubConfig> {
  const response = await client.getConfig(create(GetConfigRequestSchema));
  if (!response.config)
    throw new Error("The server returned an empty GitHub configuration.");
  return response.config;
}

export async function getTaskLabelConfig(): Promise<TaskLabelConfig> {
  const response = await client.getTaskLabelConfig(
    create(GetTaskLabelConfigRequestSchema),
  );
  if (!response.config)
    throw new Error("The server returned an empty task label configuration.");
  return response.config;
}

// レポートと整形済みテキストを一緒に受け取ることで、WebUI はセクションを表示
// しつつ `nnx debug` が出力するテキストをそのままコピーできる。
export async function getDebugReport(): Promise<{
  report: DebugReport;
  text: string;
}> {
  const response = await client.getDebugReport(
    create(GetDebugReportRequestSchema),
  );
  if (!response.report)
    throw new Error("The server returned an empty debug report.");
  return { report: response.report, text: response.text };
}

export async function getSyncStatus(): Promise<GitHubSyncStatus> {
  const response = await client.getGitHubSyncStatus(
    create(GetGitHubSyncStatusRequestSchema),
  );
  if (!response.status)
    throw new Error("The server returned an empty sync status.");
  return response.status;
}

export async function syncIfDue() {
  return client.syncGitHubIfDue(create(SyncGitHubIfDueRequestSchema));
}

// サーバーが 24 時間の間引きを持つので、クライアントは頻繁に呼んでよい。
export async function getUpdateStatus(): Promise<UpdateStatus> {
  const response = await client.getUpdateStatus(
    create(GetUpdateStatusRequestSchema),
  );
  if (!response.status)
    throw new Error("The server returned an empty update status.");
  return response.status;
}

export async function skipUpdateVersion(
  version: string,
): Promise<UpdateStatus> {
  const response = await client.skipUpdateVersion(
    create(SkipUpdateVersionRequestSchema, { version }),
  );
  if (!response.status)
    throw new Error("The server returned an empty update status.");
  return response.status;
}

export async function applyUpdate(version: string) {
  return client.applyUpdate(create(ApplyUpdateRequestSchema, { version }));
}

// MoveInput は並べ替えの移動先を、基準の項目と、その前後のどちらに置くかで表す。
export interface MoveInput {
  id: string;
  anchorId: string;
  edge: "before" | "after";
}

function movePosition({ anchorId, edge }: MoveInput) {
  return edge === "before"
    ? { case: "beforeId" as const, value: anchorId }
    : { case: "afterId" as const, value: anchorId };
}

export const mutations = {
  createProject: (input: { title: string; description: string }) =>
    client.createProject(create(CreateProjectRequestSchema, input)),
  updateProject: (input: {
    id: string;
    title?: string;
    description?: string;
    archived?: boolean;
    promptOverrides?: {
      design?: string;
      implementation?: string;
      batch?: string;
    };
    taskLabelOverrides?: TaskLabelOverridesUpdate;
  }) => client.updateProject(create(UpdateProjectRequestSchema, input)),
  // 削除の確認後に、配下のフィーチャーとその内容もまとめて削除する。
  deleteProject: (id: string) =>
    client.deleteProject(
      create(DeleteProjectRequestSchema, { id, cascade: true }),
    ),
  createFeature: (input: {
    title: string;
    description: string;
    projectId?: string;
  }) => client.createFeature(create(CreateFeatureRequestSchema, input)),
  updateFeature: (input: {
    id: string;
    title?: string;
    description?: string;
    status?: FeatureStatus;
    archived?: boolean;
    projectId?: string;
    promptOverrides?: {
      design?: string;
      implementation?: string;
      batch?: string;
    };
    taskLabelOverrides?: TaskLabelOverridesUpdate;
  }) => client.updateFeature(create(UpdateFeatureRequestSchema, input)),
  moveProject: (input: MoveInput) =>
    client.moveProject(
      create(MoveProjectRequestSchema, {
        id: input.id,
        position: movePosition(input),
      }),
    ),
  moveFeature: (input: MoveInput) =>
    client.moveFeature(
      create(MoveFeatureRequestSchema, {
        id: input.id,
        position: movePosition(input),
      }),
    ),
  deleteFeature: (id: string) =>
    client.deleteFeature(
      create(DeleteFeatureRequestSchema, { id, cascade: true }),
    ),
  createTaskGroup: (input: { featureId: string; name: string }) =>
    client.createTaskGroup(create(CreateTaskGroupRequestSchema, input)),
  updateTaskGroup: (input: { id: string; name?: string; color?: string }) =>
    client.updateTaskGroup(create(UpdateTaskGroupRequestSchema, input)),
  deleteTaskGroup: (id: string) =>
    client.deleteTaskGroup(
      create(DeleteTaskGroupRequestSchema, { id, cascade: true }),
    ),
  createTask: (input: {
    featureId: string;
    title: string;
    assignee: string;
    kind?: TaskKind;
    groupId?: string;
  }) => client.createTask(create(CreateTaskRequestSchema, input)),
  updateTask: (input: {
    id: string;
    title?: string;
    status?: TaskStatus;
    kind?: TaskKind;
    groupId?: string;
    assignee?: string;
    color?: string;
  }) => client.updateTask(create(UpdateTaskRequestSchema, input)),
  deleteTask: (id: string) =>
    client.deleteTask(create(DeleteTaskRequestSchema, { id, cascade: true })),
  addDependency: (blockerTaskId: string, blockedTaskId: string) =>
    client.addDependency(
      create(AddDependencyRequestSchema, { blockerTaskId, blockedTaskId }),
    ),
  removeDependency: (blockerTaskId: string, blockedTaskId: string) =>
    client.removeDependency(
      create(RemoveDependencyRequestSchema, { blockerTaskId, blockedTaskId }),
    ),
  attachPR: (taskId: string, url: string) =>
    client.attachPullRequest(
      create(AttachPullRequestRequestSchema, { taskId, url }),
    ),
  detachPR: (taskId: string) =>
    client.detachPullRequest(
      create(DetachPullRequestRequestSchema, { taskId }),
    ),
  addDocument: (input: {
    projectId?: string;
    featureId?: string;
    taskId?: string;
    groupId?: string;
    title: string;
    kind: DocumentKind;
    value: string;
    isImplementationPlan?: boolean;
  }) => {
    const source =
      input.kind === DocumentKind.URL
        ? { case: "url" as const, value: input.value }
        : input.kind === DocumentKind.LOCAL_FILE
          ? { case: "localFile" as const, value: input.value }
          : { case: "markdown" as const, value: input.value };
    const request: {
      projectId?: string;
      featureId?: string;
      taskId?: string;
      groupId?: string;
      title: string;
      source: typeof source;
      isImplementationPlan?: boolean;
    } = { title: input.title, source };
    if (input.projectId !== undefined) request.projectId = input.projectId;
    if (input.featureId !== undefined) request.featureId = input.featureId;
    if (input.taskId !== undefined) request.taskId = input.taskId;
    if (input.groupId !== undefined) request.groupId = input.groupId;
    if (input.isImplementationPlan !== undefined)
      request.isImplementationPlan = input.isImplementationPlan;
    return client.addDocument(create(AddDocumentRequestSchema, request));
  },
  getDocument: (id: string) =>
    client.getDocument(create(GetDocumentRequestSchema, { id })),
  updateDocument: (input: {
    id: string;
    title?: string;
    source?: { case: "url" | "localFile" | "markdown"; value: string };
    isImplementationPlan?: boolean;
  }) => client.updateDocument(create(UpdateDocumentRequestSchema, input)),
  deleteDocument: (id: string) =>
    client.deleteDocument(create(DeleteDocumentRequestSchema, { id })),
  sync: (featureId?: string, taskId?: string) => {
    const input: { featureId?: string; taskId?: string } = {};
    if (featureId !== undefined) input.featureId = featureId;
    if (taskId !== undefined) input.taskId = taskId;
    return client.sync(create(SyncRequestSchema, input));
  },
};

export const configMutations = {
  addHost: (input: {
    host: string;
    webUrl?: string;
    apiUrl?: string;
    uploadUrl?: string;
    graphqlUrl?: string;
  }) => client.addGitHubHost(create(AddGitHubHostRequestSchema, input)),
  updateHost: (input: {
    host: string;
    newHost?: string;
    webUrl?: string;
    apiUrl?: string;
    uploadUrl?: string;
    graphqlUrl?: string;
  }) => client.updateGitHubHost(create(UpdateGitHubHostRequestSchema, input)),
  deleteHost: (host: string) =>
    client.deleteGitHubHost(create(DeleteGitHubHostRequestSchema, { host })),
  addAuth: (input: {
    id: string;
    host: string;
    type: GithubAuthMethodType;
    account?: string;
    service?: string;
    variable?: string;
    user?: string;
    token?: string;
  }) =>
    client.addGitHubAuthMethod(create(AddGitHubAuthMethodRequestSchema, input)),
  updateAuth: (input: {
    id: string;
    newId?: string;
    host?: string;
    type?: GithubAuthMethodType;
    account?: string;
    service?: string;
    variable?: string;
    user?: string;
    token?: string;
  }) =>
    client.updateGitHubAuthMethod(
      create(UpdateGitHubAuthMethodRequestSchema, input),
    ),
  deleteAuth: (id: string) =>
    client.deleteGitHubAuthMethod(
      create(DeleteGitHubAuthMethodRequestSchema, { id }),
    ),
  reorderAuth: (ids: string[]) =>
    client.reorderGitHubAuthMethods(
      create(ReorderGitHubAuthMethodsRequestSchema, { ids }),
    ),
  // 言語は表示とプロンプトが共有する設定なので、localStorage ではなくサーバーへ
  // 書き込む。auto は環境のロケールから実効言語を決めることを表す。
  updateLanguage: (language: string) =>
    client.updateLanguageConfig(
      create(UpdateLanguageConfigRequestSchema, { language }),
    ),
  updateSync: (intervalSeconds: bigint) =>
    client.updateGitHubSyncConfig(
      create(UpdateGitHubSyncConfigRequestSchema, { intervalSeconds }),
    ),
  updateTaskLabels: (overrides: TaskLabelOverridesUpdate) =>
    client.updateTaskLabelConfig(
      create(UpdateTaskLabelConfigRequestSchema, { overrides }),
    ),
  validate: () => client.validateConfig(create(ValidateConfigRequestSchema)),
};

// PromptTemplateSettings は保存済みテンプレートに加え、サーバーが受け付ける語彙
// と同梱テンプレートを持つ。エディタが自前の複製を使って検証・復元しないため。
export interface PromptTemplateSettings extends PromptTemplates {
  supportedPlaceholders: string[];
  requiredPlaceholder: string;
  // batch テンプレートは複数の task を扱うため語彙が別。単一 task の
  // プレースホルダは展開できない。
  batchSupportedPlaceholders: string[];
  batchRequiredPlaceholder: string;
  builtIn: PromptTemplates;
}

export async function getPromptTemplates(): Promise<PromptTemplateSettings> {
  const response = await client.getPromptTemplates(
    create(GetPromptTemplatesRequestSchema),
  );
  if (!response.templates || !response.builtIn)
    throw new Error("The server returned empty prompt templates.");
  return {
    ...response.templates,
    supportedPlaceholders: response.supportedPlaceholders,
    requiredPlaceholder: response.requiredPlaceholder,
    batchSupportedPlaceholders: response.batchSupportedPlaceholders,
    batchRequiredPlaceholder: response.batchRequiredPlaceholder,
    builtIn: response.builtIn,
  };
}

// プロンプトは snapshot と一緒ではなく都度描画する。テンプレートも task も
// サーバー側にあり、キャッシュ済みの snapshot はすでに実態とずれている可能性が
// あるため。kind を省くとサーバーが実装計画の有無から選ぶ。
export async function getTaskPrompt(
  taskId: string,
  kind: TaskPromptKind = TaskPromptKind.UNSPECIFIED,
): Promise<GetTaskPromptResponse> {
  return client.getTaskPrompt(
    create(GetTaskPromptRequestSchema, { taskId, kind }),
  );
}

// batch プロンプトも単一 task と同じ理由で、選択された task から都度描画する。
// テンプレートも task もサーバー側にあり、ブラウザが保持する snapshot はどちら
// ともずれている可能性があるため。
export async function getBatchPrompt(
  featureId: string,
  taskIds: string[],
  kind: TaskPromptKind = TaskPromptKind.UNSPECIFIED,
): Promise<GetBatchPromptResponse> {
  return client.getBatchPrompt(
    create(GetBatchPromptRequestSchema, { featureId, taskIds, kind }),
  );
}

export const promptMutations = {
  updateTemplates: (input: {
    design: string;
    implementation: string;
    batch: string;
    batchDesign: string;
  }) =>
    client.updatePromptTemplates(
      create(UpdatePromptTemplatesRequestSchema, input),
    ),
};

export async function readDocumentContent(id: string): Promise<string> {
  const response = await client.readDocumentContent(
    create(ReadDocumentContentRequestSchema, { id }),
  );
  return response.content;
}

export async function selectLocalFile() {
  return client.selectLocalFile(create(SelectLocalFileRequestSchema));
}

// watchRevision はローカルデータベースのリビジョンを流す購読を開く。呼び出し側は
// signal の abort だけで購読を終える。
export function watchRevision(
  signal: AbortSignal,
): AsyncIterable<WatchRevisionResponse> {
  return client.watchRevision(create(WatchRevisionRequestSchema), { signal });
}
