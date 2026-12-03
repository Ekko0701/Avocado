import { z } from "zod";
import { UpdateStatusSchema, type UpdateStatus } from "../update";
import { CliInfoSchema, type CliInfo } from "../cli";
import { QaJobSchema, type QaJob } from "../qa-jobs";
import { QaWatchProjectSchema, QaWatchSettingsSchema, QaWatchStateSchema, type QaWatchProject, type QaWatchSettings, type QaWatchState } from "../qa-watch";
import { AgentJobRefSchema, AgentUsageSchema, AuthorJobSchema, ClaudeConnectionSchema, ClaudeJudgeJobSchema, JudgementSchema, StartAuthorInputSchema, type AgentUsage, type AuthorJob, type ClaudeConnection, type ClaudeJudgeJob, type Judgement, type StartAuthorInput } from "../agent";
import {
  SecretNameSchema,
  SecretStatusSchema,
  SecretsListSchema,
  SecretValueSchema,
  SettingsPatchSchema,
  SettingsSchema,
  SettingsStateSchema,
  type SecretName,
  type SecretStatus,
  type SecretsList,
  type Settings,
  type SettingsPatch,
  type SettingsState,
  type WorkspaceSourceKind,
} from "../settings";
import {
  InstallProgressSchema,
  InstallToolInputSchema,
  MaestroVerifySchema,
  SetupReportSchema,
  ToolStatusSchema,
  type InstallProgress,
  type MaestroVerify,
  type SetupReport,
  type ToolId,
  type ToolStatus,
} from "../setup";
import {
  DeleteIosInputSchema,
  DeviceListSchema,
  DeviceRefSchema,
  DeviceSchema,
  IosDeviceInputSchema,
  IosDeviceOptionsSchema,
  IosDeviceReadinessSchema,
  IosSigningTeamsSchema,
  PrepareAndroidInputSchema,
  PrepareIosInputSchema,
  type Device,
  type DeviceList,
  type IosDeviceOptions,
  type IosDeviceReadiness,
  type IosSigningTeam,
} from "../devices";
import {
  BuildActivitySchema,
  BuildProjectInputSchema,
  BuildSchema,
  InstallBuildInputSchema,
  InstallResultSchema,
  RemoveBuildInputSchema,
  PickBuildInputSchema,
  ProjectRefSchema,
  ProjectStatusInputSchema,
  ProjectStatusSchema,
  RunBuildScriptInputSchema,
  type Build,
  type BuildActivity,
  type InstallResult,
  type ProjectStatus,
} from "../builds";
import {
  PickedFlowSchema,
  RunDetailSchema,
  RunRefSchema,
  RunSummarySchema,
  StartRunInputSchema,
  type PickedFlow,
  type RunDetail,
  type RunSummary,
  type StartRunInput,
  SetKeepInputSchema,
  StartFromWorkspaceInputSchema,
  RunQueueStatusSchema,
  type StartFromWorkspaceInput,
  type RunQueueStatus,
} from "../runs";
import {
  EvidenceArtifactSchema,
  EvidenceFileSchema,
  EvidenceRefSchema,
  EvidenceSearchInputSchema,
  EvidenceSearchResultSchema,
  ExecutionRefSchema,
  HierarchyViewSchema,
  type EvidenceArtifact,
  type EvidenceFile,
  type EvidenceSearchResult,
  type HierarchyView,
  PrepareUploadInputSchema,
  UploadPreviewSchema,
  UploadInputSchema,
  UploadRecordSchema,
  type PrepareUploadInput,
  type UploadPreview,
  type UploadRecord,
  ExportPreviewSchema,
  ExportEvidenceInputSchema,
  EvidenceExportRecordSchema,
  type ExportPreview,
  type EvidenceExportRecord,
} from "../evidence";
import { RemoteRepoSchema, RemoteVerifySchema, type RemoteRepo, type RemoteVerify } from "../remote";
import {
  RequestReviewInputSchema,
  RequestReviewResultSchema,
  SaveTestcaseInputSchema,
  SaveTestcaseResultSchema,
  TestcaseHistorySchema,
  TestcaseListSchema,
  TestcaseRefSchema,
  WorkspaceAccountsSchema,
  TestcaseTextSchema,
  SetWorkspaceSourceInputSchema,
  WorkspaceStatusSchema,
  type RequestReviewResult,
  type SaveTestcaseResult,
  type TestcaseHistory,
  type TestcaseList,
  type WorkspaceAccounts,
  type WorkspaceStatus,
  MyPullRequestSchema,
  type MyPullRequest,
  CheckoutInputSchema,
  AppSettingsDocSchema,
  ReadAppSettingsInputSchema,
  SaveAppSettingsInputSchema,
  SaveAppSettingsResultSchema,
  type AppSettingsDoc,
  type SaveAppSettingsInput,
  type SaveAppSettingsResult,
  SaveSubflowInputSchema,
  SaveSubflowResultSchema,
  SubflowListSchema,
  type SaveSubflowInput,
  type SaveSubflowResult,
  type SubflowList,
  WorkBranchListSchema,
  type WorkBranchList,
  ExportInfoSchema,
  ExportResultSchema,
  ImportApplyInputSchema,
  ImportApplyResultSchema,
  ImportCancelInputSchema,
  ImportPickInputSchema,
  ImportPickResultSchema,
  type ExportInfo,
  type ExportResult,
  type ImportApplyInput,
  type ImportApplyResult,
  type ImportPickResult,
  type ImportSource,
} from "../workspace";

/**
 * 렌더러와 main 사이의 모든 IPC 채널 정의.
 * - main은 입력과 출력을 이 스키마로 검증한다(렌더러는 신뢰하지 않는다).
 * - preload는 여기 있는 채널만 노출한다.
 * - 비밀 값을 main 에서 렌더러로 보내는 채널은 만들지 않는다(CLAUDE.md 5장).
 * 채널을 추가할 때는 이 파일, main 핸들러, preload API, 테스트를 함께 고친다.
 */

export const AppInfoSchema = z.object({
  name: z.string(),
  version: z.string(),
  platform: z.string(),
  arch: z.string(),
  versions: z.object({
    electron: z.string(),
    chrome: z.string(),
    node: z.string(),
  }),
});
export type AppInfo = z.infer<typeof AppInfoSchema>;

export const PingInputSchema = z.strictObject({
  message: z.string().min(1).max(200),
});
export const PingOutputSchema = z.object({
  message: z.string(),
  receivedAt: z.iso.datetime(),
});

export const DbStatusSchema = z.strictObject({
  path: z.string(),
  schemaVersion: z.number().int().min(0),
  latestVersion: z.number().int().min(0),
  journalMode: z.string(),
  tables: z.array(z.string()),
});
export type DbStatus = z.infer<typeof DbStatusSchema>;

export const SecretSetInputSchema = z.strictObject({ name: SecretNameSchema, value: SecretValueSchema });
export const SecretDeleteInputSchema = z.strictObject({ name: SecretNameSchema });

export const ipcContract = {
  "app:getInfo": { input: z.undefined(), output: AppInfoSchema },
  "app:ping": { input: PingInputSchema, output: PingOutputSchema },
  "app:openExternal": { input: z.strictObject({ url: z.string().min(1).max(2048) }), output: z.strictObject({ opened: z.literal(true) }) },
  "settings:get": { input: z.undefined(), output: SettingsStateSchema },
  "settings:update": { input: SettingsPatchSchema, output: SettingsSchema },
  "secrets:list": { input: z.undefined(), output: SecretsListSchema },
  "secrets:set": { input: SecretSetInputSchema, output: SecretStatusSchema },
  "secrets:delete": { input: SecretDeleteInputSchema, output: SecretStatusSchema },
  "db:status": { input: z.undefined(), output: DbStatusSchema },
  "setup:check": { input: z.undefined(), output: SetupReportSchema },
  "setup:installTool": { input: InstallToolInputSchema, output: ToolStatusSchema },
  "setup:progress": { input: z.undefined(), output: InstallProgressSchema },
  "setup:verifyMaestro": { input: z.undefined(), output: MaestroVerifySchema },
  "setup:complete": { input: z.undefined(), output: SettingsSchema },
  "devices:list": { input: z.undefined(), output: DeviceListSchema },
  "devices:prepareIos": { input: PrepareIosInputSchema, output: DeviceSchema },
  "devices:prepareAndroid": { input: PrepareAndroidInputSchema, output: DeviceSchema },
  "devices:shutdown": { input: DeviceRefSchema, output: DeviceSchema },
  "devices:iosOptions": { input: z.undefined(), output: IosDeviceOptionsSchema },
  "devices:deleteIos": { input: DeleteIosInputSchema, output: DeviceListSchema },
  "devices:iosSigningTeams": { input: z.undefined(), output: IosSigningTeamsSchema },
  "devices:checkIosDevice": { input: IosDeviceInputSchema, output: IosDeviceReadinessSchema },
  "builds:list": { input: z.undefined(), output: z.array(BuildSchema) },
  "builds:pickAndRegister": { input: PickBuildInputSchema, output: BuildSchema.nullable() },
  "builds:runScript": { input: RunBuildScriptInputSchema, output: BuildSchema.nullable() },
  "builds:install": { input: InstallBuildInputSchema, output: InstallResultSchema },
  "builds:remove": { input: RemoveBuildInputSchema, output: z.array(BuildSchema) },
  "builds:projectStatus": { input: ProjectStatusInputSchema, output: ProjectStatusSchema },
  "builds:linkProject": { input: ProjectRefSchema, output: ProjectStatusSchema.nullable() },
  "builds:unlinkProject": { input: ProjectRefSchema, output: ProjectStatusSchema },
  "builds:buildProject": { input: BuildProjectInputSchema, output: BuildSchema },
  "builds:activity": { input: z.undefined(), output: BuildActivitySchema },
  "builds:cancel": { input: z.undefined(), output: BuildActivitySchema },
  "runs:pickFlow": { input: z.undefined(), output: PickedFlowSchema.nullable() },
  "runs:start": { input: StartRunInputSchema, output: RunSummarySchema },
  "runs:list": { input: z.undefined(), output: z.array(RunSummarySchema) },
  "runs:get": { input: RunRefSchema, output: RunDetailSchema },
  "runs:cancel": { input: RunRefSchema, output: RunSummarySchema },
  "runs:setKeep": { input: SetKeepInputSchema, output: RunSummarySchema },
  "runs:startFromWorkspace": { input: StartFromWorkspaceInputSchema, output: RunQueueStatusSchema },
  "runs:queue": { input: z.undefined(), output: RunQueueStatusSchema },
  "runs:clearQueue": { input: z.undefined(), output: RunQueueStatusSchema },
  "evidence:list": { input: ExecutionRefSchema, output: z.array(EvidenceArtifactSchema) },
  "evidence:file": { input: EvidenceRefSchema, output: EvidenceFileSchema },
  "evidence:search": { input: EvidenceSearchInputSchema, output: EvidenceSearchResultSchema },
  "evidence:hierarchy": { input: EvidenceRefSchema, output: HierarchyViewSchema },
  "evidence:prepareUpload": { input: PrepareUploadInputSchema, output: UploadPreviewSchema },
  "evidence:upload": { input: UploadInputSchema, output: UploadRecordSchema },
  "evidence:uploads": { input: ExecutionRefSchema, output: z.array(UploadRecordSchema) },
  "evidence:prepareExport": { input: PrepareUploadInputSchema, output: ExportPreviewSchema },
  /** 폴더 고르기를 취소하면 null */
  "evidence:export": { input: ExportEvidenceInputSchema, output: EvidenceExportRecordSchema.nullable() },
  "evidence:revealExport": { input: z.strictObject({ exportId: z.string().min(1).max(100) }), output: z.strictObject({ opened: z.literal(true) }) },
  "remote:verify": { input: z.undefined(), output: RemoteVerifySchema },
  "remote:repos": { input: z.undefined(), output: z.array(RemoteRepoSchema) },
  "workspace:status": { input: z.undefined(), output: WorkspaceStatusSchema },
  "workspace:setSource": { input: SetWorkspaceSourceInputSchema, output: WorkspaceStatusSchema },
  "workspace:reveal": { input: z.undefined(), output: z.strictObject({ opened: z.literal(true) }) },
  "workspace:connect": { input: z.undefined(), output: WorkspaceStatusSchema },
  "workspace:sync": { input: z.undefined(), output: WorkspaceStatusSchema },
  "workspace:testcases": { input: z.undefined(), output: TestcaseListSchema },
  "workspace:accounts": { input: z.undefined(), output: WorkspaceAccountsSchema },
  "workspace:readTestcase": { input: TestcaseRefSchema, output: TestcaseTextSchema },
  "workspace:saveTestcase": { input: SaveTestcaseInputSchema, output: SaveTestcaseResultSchema },
  "workspace:requestReview": { input: RequestReviewInputSchema, output: RequestReviewResultSchema },
  "workspace:branches": { input: z.undefined(), output: WorkBranchListSchema },
  "workspace:checkout": { input: CheckoutInputSchema, output: WorkspaceStatusSchema },
  "workspace:readApp": { input: ReadAppSettingsInputSchema, output: AppSettingsDocSchema },
  "workspace:saveApp": { input: SaveAppSettingsInputSchema, output: SaveAppSettingsResultSchema },
  "workspace:subflows": { input: ReadAppSettingsInputSchema, output: SubflowListSchema },
  "workspace:saveSubflow": { input: SaveSubflowInputSchema, output: SaveSubflowResultSchema },
  "workspace:migrateLayout": { input: z.undefined(), output: SaveTestcaseResultSchema },
  "workspace:history": { input: TestcaseRefSchema, output: TestcaseHistorySchema },
  "workspace:myPulls": { input: z.undefined(), output: z.array(MyPullRequestSchema) },
  "workspace:exportInfo": { input: z.undefined(), output: ExportInfoSchema },
  "workspace:export": { input: z.undefined(), output: ExportResultSchema },
  "workspace:importPick": { input: ImportPickInputSchema, output: ImportPickResultSchema },
  "workspace:importApply": { input: ImportApplyInputSchema, output: ImportApplyResultSchema },
  "workspace:importCancel": { input: ImportCancelInputSchema, output: z.strictObject({ canceled: z.literal(true) }) },
  "agent:usage": { input: z.undefined(), output: AgentUsageSchema },
  "agent:startAuthor": { input: StartAuthorInputSchema, output: AuthorJobSchema },
  "agent:authorStatus": { input: AgentJobRefSchema, output: AuthorJobSchema },
  "agent:currentAuthor": { input: z.undefined(), output: AuthorJobSchema.nullable() },
  "agent:cancel": { input: AgentJobRefSchema, output: AuthorJobSchema },
  "agent:judge": { input: ExecutionRefSchema, output: z.array(JudgementSchema) },
  "agent:judgements": { input: ExecutionRefSchema, output: z.array(JudgementSchema) },
  "agent:startClaudeJudge": { input: ExecutionRefSchema, output: ClaudeJudgeJobSchema },
  "agent:claudeJudgeStatus": { input: AgentJobRefSchema, output: ClaudeJudgeJobSchema },
  "agent:cancelClaudeJudge": { input: AgentJobRefSchema, output: ClaudeJudgeJobSchema },
  "claude:status": { input: z.undefined(), output: ClaudeConnectionSchema },
  "claude:connectDesktop": { input: z.undefined(), output: ClaudeConnectionSchema },
  "cli:info": { input: z.undefined(), output: CliInfoSchema },
  "update:status": { input: z.undefined(), output: UpdateStatusSchema },
  "update:check": { input: z.undefined(), output: UpdateStatusSchema },
  "update:download": { input: z.undefined(), output: UpdateStatusSchema },
  "update:install": { input: z.undefined(), output: UpdateStatusSchema },
  "qajobs:list": { input: z.undefined(), output: z.array(QaJobSchema) },
  "qajobs:cancel": { input: z.undefined(), output: z.null() },
  "qajobs:retry": { input: z.strictObject({ jobId: z.string().min(1), note: z.string().max(1000).optional() }), output: z.null() },
  "qawatch:get": { input: z.undefined(), output: QaWatchStateSchema },
  "qawatch:save": { input: QaWatchSettingsSchema, output: QaWatchStateSchema },
  "qawatch:pickFolder": { input: z.undefined(), output: z.string().nullable() },
  "qawatch:projects": { input: z.undefined(), output: z.array(QaWatchProjectSchema) },
  "qawatch:importToken": { input: z.undefined(), output: z.boolean() },
  "qawatch:tags": { input: QaWatchProjectSchema.shape.id, output: z.array(z.string()) },
} as const satisfies Record<string, { input: z.ZodType; output: z.ZodType }>;

export type IpcContract = typeof ipcContract;
export type IpcChannel = keyof IpcContract;
export type IpcInput<C extends IpcChannel> = z.input<IpcContract[C]["input"]>;
export type IpcOutput<C extends IpcChannel> = z.output<IpcContract[C]["output"]>;

export const ipcChannels = Object.keys(ipcContract) as IpcChannel[];

export function isIpcChannel(value: unknown): value is IpcChannel {
  return typeof value === "string" && Object.hasOwn(ipcContract, value);
}

/** main 쪽 핸들러 구현이 맞춰야 하는 타입. 입력은 이미 검증된 값이다. */
export type IpcHandlers = {
  [C in IpcChannel]: (
    input: z.output<IpcContract[C]["input"]>,
  ) => IpcOutput<C> | Promise<IpcOutput<C>>;
};

/** preload가 window.qa 로 노출하는 API. 채널을 기능별로 묶는다. */
export interface QaApi {
  app: {
    getInfo(): Promise<AppInfo>;
    ping(input: IpcInput<"app:ping">): Promise<IpcOutput<"app:ping">>;
    /** 허용 목록(https://github.com)의 주소만 기본 브라우저로 연다(CLAUDE.md 5장) */
    openExternal(input: { url: string }): Promise<{ opened: true }>;
  };
  settings: {
    get(): Promise<SettingsState>;
    update(patch: SettingsPatch): Promise<Settings>;
  };
  db: {
    status(): Promise<DbStatus>;
  };
  devices: {
    list(): Promise<DeviceList>;
    /** QA 시뮬레이터를 만들거나 찾아 부팅하고 언어·동작 줄이기를 맞춘다. 기종·iOS 런타임을 고를 수 있다 */
    prepareIos(input: { deviceType?: string; runtime?: string }): Promise<Device>;
    /** AVD 를 화면 없이 부팅하고 언어·애니메이션을 맞춘다. */
    prepareAndroid(input: { avd?: string }): Promise<Device>;
    shutdown(input: { platform: "ios" | "android"; id: string }): Promise<Device>;
    /** 고를 수 있는 iOS 런타임과 기종 */
    iosOptions(): Promise<IosDeviceOptions>;
    /** 앱이 만든 iOS 시뮬레이터를 지운다(실행·플로우 만들기 중에는 거부) */
    deleteIos(input: { id: string }): Promise<DeviceList>;
    /** iOS 실기기 러너를 서명할 수 있는 팀(이 Mac 키체인의 Apple Development 인증서, ADR 0034) */
    iosSigningTeams(): Promise<IosSigningTeam[]>;
    /** iPhone 준비 점검. buildRunner 면 점검 뒤 러너를 서명·빌드해 올린다(처음 한 번) */
    checkIosDevice(input: { id: string; buildRunner?: boolean }): Promise<IosDeviceReadiness>;
  };
  builds: {
    list(): Promise<Build[]>;
    /** main 이 파일 선택 창을 열어 고른 .app/.apk 를 등록한다. 취소하면 null. */
    pickAndRegister(input: { app: string }): Promise<Build | null>;
    /** main 이 선택 창으로 빌드 스크립트를 골라 실행하고 결과물을 등록한다. 취소하면 null. */
    runScript(input: { app: string }): Promise<Build | null>;
    install(input: { buildId: string; deviceId: string }): Promise<InstallResult>;
    /** 등록한 빌드를 지운다(앱 데이터의 사본과 기록). 그 빌드로 실행이 진행 중이면 거부한다. 남은 목록을 돌려준다 */
    remove(input: { buildId: string }): Promise<Build[]>;
    /** 이 Mac 에 연결한 프로젝트와 스킴·구성. prepare 면 생성 전 프로젝트를 만들고 다시 읽는다(ADR 0025) */
    projectStatus(input: { app: string; prepare?: boolean }): Promise<ProjectStatus>;
    /** main 이 선택 창으로 프로젝트 폴더를 골라 연결한다. 취소하면 null */
    linkProject(input: { app: string }): Promise<ProjectStatus | null>;
    unlinkProject(input: { app: string }): Promise<ProjectStatus>;
    /** 연결한 프로젝트를 시뮬레이터용으로 빌드해 등록한다(수 분) */
    buildProject(input: { app: string; scheme: string; configuration: string }): Promise<Build>;
    /** 진행 중인 빌드(단계·로그)와 마지막 결과 */
    activity(): Promise<BuildActivity>;
    /** 진행 중인 빌드를 멈춘다(하위 프로세스까지) */
    cancel(): Promise<BuildActivity>;
  };
  runs: {
    /** main 이 선택 창으로 플로우 파일을 고른다. 고른 경로만 start 에 쓸 수 있다. 취소하면 null. */
    pickFlow(): Promise<PickedFlow | null>;
    /** 실행을 만들고 바로 돌려준다. 진행은 get·list 로 확인한다. */
    start(input: StartRunInput): Promise<RunSummary>;
    list(): Promise<RunSummary[]>;
    get(input: { runId: string }): Promise<RunDetail>;
    cancel(input: { runId: string }): Promise<RunSummary>;
    /** "보관" 표시: 보관 기간이 지나도 증적을 지우지 않는다 */
    setKeep(input: { runId: string; keep: boolean }): Promise<RunSummary>;
    /** 워크스페이스의 TC 하나 또는 태그(active TC 들)를 이 기기에서 차례로 실행한다 */
    startFromWorkspace(input: StartFromWorkspaceInput): Promise<RunQueueStatus>;
    queue(): Promise<RunQueueStatus>;
    clearQueue(): Promise<RunQueueStatus>;
  };
  /** 실행 증적(가린 사본)만 읽는다. 경로는 그 실행의 증적 폴더 안으로 제한된다. */
  evidence: {
    list(input: { runId: string; executionId: string }): Promise<EvidenceArtifact[]>;
    /** 캡처는 data URL, 텍스트는 내용(크면 끝부분) */
    file(input: { runId: string; executionId: string; path: string }): Promise<EvidenceFile>;
    /** 로그·콘솔·JUnit 에서 대소문자 구분 없이 찾는다 */
    search(input: { runId: string; executionId: string; query: string }): Promise<EvidenceSearchResult>;
    hierarchy(input: { runId: string; executionId: string; path: string }): Promise<HierarchyView>;
    /** 요약 묶음을 만들고 가림 게이트를 통과하는지 본다(올리지 않는다). 정책 스위치(D11)가 꺼져 있으면 거부 */
    prepareUpload(input: PrepareUploadInput): Promise<UploadPreview>;
    /** "개인정보 확인함" 뒤에 증적 저장소에 올린다 */
    upload(input: { bundleId: string; privacyConfirmed: true }): Promise<UploadRecord>;
    uploads(input: { runId: string; executionId: string }): Promise<UploadRecord[]>;
    /** 폴더로 내보낼 요약 묶음을 만들고 같은 가림 게이트를 통과하는지 본다(ADR 0036 결정 9). 정책 스위치(D11)·출처와 상관없다 */
    prepareExport(input: PrepareUploadInput): Promise<ExportPreview>;
    /** "개인정보 확인함" 뒤에 main 이 연 창에서 고른 폴더에 쓴다. 취소하면 null */
    export(input: { bundleId: string; privacyConfirmed: true }): Promise<EvidenceExportRecord | null>;
    /** 이번 실행 중에 내보낸 폴더를 Finder 에서 보인다 */
    revealExport(input: { exportId: string }): Promise<{ opened: true }>;
  };
  remote: {
    /** 저장된 GitHub 토큰으로 로그인과 워크스페이스·증적 저장소 권한을 확인한다 */
    verify(): Promise<RemoteVerify>;
    /** 저장된 GitHub 토큰으로 볼 수 있는 저장소. 워크스페이스·증적·앱 저장소를 목록에서 고른다 */
    repos(): Promise<RemoteRepo[]>;
  };
  /** 워크스페이스 저장소. main 에 직접 푸시하지 않고 작업 브랜치와 PR 로만 올린다(PLAN 4.4) */
  workspace: {
    status(): Promise<WorkspaceStatus>;
    /** 출처를 바꾼다(로컬 ↔ GitHub, ADR 0036). 실행·플로우 만들기 중에는 거절한다. 두 출처는 폴더가 따로이고 내용을 옮기지 않는다 */
    setSource(input: { source: WorkspaceSourceKind }): Promise<WorkspaceStatus>;
    /** 로컬 워크스페이스 폴더를 Finder 에서 연다. 경로는 main 이 안다 */
    reveal(): Promise<{ opened: true }>;
    connect(): Promise<WorkspaceStatus>;
    sync(): Promise<WorkspaceStatus>;
    testcases(): Promise<TestcaseList>;
    /** 앱마다 필요한 테스트 계정 값의 키 이름(accounts.yaml). 연결 전이면 connected: false */
    accounts(): Promise<WorkspaceAccounts>;
    readTestcase(input: { app: string; id: string }): Promise<{ path: string; text: string }>;
    /** 검증 → 이 TC 의 작업 브랜치(다른 TC 의 브랜치에는 섞지 않는다) → 커밋 */
    saveTestcase(input: { app: string; id: string; text: string; summary: string }): Promise<SaveTestcaseResult>;
    /** 작업 브랜치(없으면 지금 브랜치)를 푸시하고 PR 을 만든다. 열린 PR 이 있으면 그 PR 에 올린다 */
    requestReview(input: { title: string; body: string; branch?: string }): Promise<RequestReviewResult>;
    /** 내 작업 브랜치 목록 */
    branches(): Promise<WorkBranchList>;
    /** main 이나 내 작업 브랜치로 바꾼다. 저장하지 않은 변경이나 진행 중인 실행·플로우 만들기가 있으면 바꾸지 않는다 */
    checkout(input: { branch: string }): Promise<WorkspaceStatus>;
    /** 앱 설정(이름·언어·타깃별 앱 ID·계정 역할). 그 앱의 진행 중인 앱 설정 브랜치가 있으면 거기서 읽는다. 없는 앱이면 exists: false */
    readApp(input: { app: string }): Promise<AppSettingsDoc>;
    /** 검사 → 그 앱의 앱 설정 작업 브랜치 → 커밋(새 앱이면 workspace.yaml 앱 목록까지). TC·플로우가 쓰는 타깃·역할·키는 지우지 못한다 */
    saveApp(input: SaveAppSettingsInput): Promise<SaveAppSettingsResult>;
    /** 앱의 공통 서브플로우(앱 플로우 폴더의 <타깃>/common/*.yaml)와 그것을 부르는 TC. 진행 중인 앱 설정 브랜치가 있으면 거기서 읽는다 */
    subflows(input: { app: string }): Promise<SubflowList>;
    /** 서브플로우 규약 검사 → 그 앱의 앱 설정 작업 브랜치 → 그 파일만 커밋. 있는 파일만 고치고, 실행·플로우 만들기 중에는 거절한다 */
    saveSubflow(input: SaveSubflowInput): Promise<SaveSubflowResult>;
    /** 폴더 구조를 앱별(schemaVersion 2)로 바꿔 작업 브랜치에 커밋한다(ADR 0032). 그 뒤 requestReview 로 PR 을 올린다 */
    migrateLayout(): Promise<SaveTestcaseResult>;
    /** TC 파일의 변경 내역(최근 20개) */
    history(input: { app: string; id: string }): Promise<TestcaseHistory>;
    /** 워크스페이스 저장소의 내 열린 PR */
    myPulls(): Promise<MyPullRequest[]>;
    /** 내보낼 내용(로컬은 HEAD, GitHub 방식은 main) */
    exportInfo(): Promise<ExportInfo>;
    /** main 이 연 저장 창에서 고른 곳에 zip 으로 저장한다. 창을 닫으면 null */
    export(): Promise<ExportResult>;
    /** main 이 연 창에서 zip·폴더를 고르거나(로컬 워크스페이스는 GitHub 방식에서만) 읽어 견준다. 풀지 않고 읽고, 하나라도 걸리면 전체를 거절한다 */
    importPick(input: { from: ImportSource }): Promise<ImportPickResult>;
    /** 미리보기에서 읽은 바이트 그대로 고른 항목만 쓴다. 로컬은 main 에 한 커밋, GitHub 방식은 새 가져오기 브랜치에 한 커밋 */
    importApply(input: ImportApplyInput): Promise<ImportApplyResult>;
    importCancel(input: { importId: string }): Promise<{ canceled: true }>;
  };
  /** LLM 사용량·비용(PLAN 6.4). 키와 프롬프트 내용은 보내지 않는다 */
  agent: {
    usage(): Promise<AgentUsage>;
    /** TC 로 플로우 만들기를 시작한다(PLAN 6.5). 진행은 authorStatus 로 본다 */
    startAuthor(input: StartAuthorInput): Promise<AuthorJob>;
    authorStatus(input: { jobId: string }): Promise<AuthorJob>;
    /** 진행 중인 플로우 만들기, 없으면 이번 실행에서 마지막으로 시작한 것. 화면을 다시 열 때 이어 본다 */
    currentAuthor(): Promise<AuthorJob | null>;
    cancel(input: { jobId: string }): Promise<AuthorJob>;
    /** 실행의 화면 캡처를 지금 판정한다(LLM 호출, 비용 발생) */
    judge(input: { runId: string; executionId: string }): Promise<Judgement[]>;
    judgements(input: { runId: string; executionId: string }): Promise<Judgement[]>;
    /** Claude 앱 방식 화면 판정(ADR 0022). 작업을 만들고 Claude 에 붙여 넣을 요청을 돌려준다 */
    startClaudeJudge(input: { runId: string; executionId: string }): Promise<ClaudeJudgeJob>;
    claudeJudgeStatus(input: { jobId: string }): Promise<ClaudeJudgeJob>;
    cancelClaudeJudge(input: { jobId: string }): Promise<ClaudeJudgeJob>;
  };
  /** 각자의 Claude 앱 연결(MCP, ADR 0022) */
  claude: {
    status(): Promise<ClaudeConnection>;
    /** Claude 데스크톱 앱 설정에 Avocado 를 등록한다(다른 항목은 그대로, 사본을 남긴다) */
    connectDesktop(): Promise<ClaudeConnection>;
  };
  /** QA 수정 작업 모니터링. Claude Code 가 MCP 로 보고한 진행을 읽기만 한다 */
  qajobs: {
    /** 최근 작업부터 */
    list(): Promise<QaJob[]>;
    /** 멈췄거나 실패한 작업의 티켓으로 Claude Code 를 다시 깨운다. note 는 멈추며 남긴 질문에 대한 사람의 답이다. 깨운 실행이 끝나기를 기다리지 않는다 */
    retry(input: { jobId: string; note?: string }): Promise<null>;
    /** 깨워 둔 Claude Code 실행을 끊고, 진행 중인 작업을 멈춤으로 적는다 */
    cancel(): Promise<null>;
  };
  /** QA 티켓 자동 처리 설정. 무엇을 언제 볼지와 사람 확인 없이 해도 되는 일을 정한다 */
  qawatch: {
    get(): Promise<QaWatchState>;
    /** 저장소 폴더가 실제로 있는지 확인한 뒤 저장한다 */
    save(settings: QaWatchSettings): Promise<QaWatchState>;
    /** main 이 선택 창으로 저장소 폴더를 고른다. 취소하면 null */
    pickFolder(): Promise<string | null>;
    /** 저장해 둔 두레이 토큰으로 내가 속한 프로젝트를 읽어 온다 */
    projects(): Promise<QaWatchProject[]>;
    /** Claude Code 에 등록해 둔 두레이 토큰을 찾아 저장한다. 값은 화면으로 오지 않는다. 찾지 못하면 false */
    importToken(): Promise<boolean>;
    /** 프로젝트의 태그 이름 */
    tags(projectId: string): Promise<string[]>;
  };
  /** 터미널의 avocado 명령(T-122): 번들의 명령과 PATH 에 거는 명령, 걸었는지 */
  cli: {
    info(): Promise<CliInfo>;
  };
  /** 새 버전 확인과 받기(SHA-256·서명 확인 뒤에만 연다). 받은 .zip 은 재시작으로 적용한다(ADR 0027) */
  update: {
    status(): Promise<UpdateStatus>;
    check(): Promise<UpdateStatus>;
    download(): Promise<UpdateStatus>;
    install(): Promise<UpdateStatus>;
  };
  setup: {
    check(): Promise<SetupReport>;
    installTool(input: { tool: ToolId }): Promise<ToolStatus>;
    progress(): Promise<InstallProgress>;
    verifyMaestro(): Promise<MaestroVerify>;
    /** 필수 점검이 모두 통과해야 성공한다. */
    complete(): Promise<Settings>;
  };
  /** 비밀은 저장·삭제·상태 조회만 가능하다. 값을 읽는 함수는 없다. */
  secrets: {
    list(): Promise<SecretsList>;
    set(input: { name: SecretName; value: string }): Promise<SecretStatus>;
    delete(input: { name: SecretName }): Promise<SecretStatus>;
  };
}
