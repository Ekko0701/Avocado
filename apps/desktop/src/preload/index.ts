import type { IpcChannel, IpcInput, IpcOutput, QaApi } from "@qa/shared";
import { contextBridge, ipcRenderer } from "electron";

// 샌드박스 preload: electron 의 contextBridge, ipcRenderer 만 쓴다.
// 계약의 채널만 함수로 노출하고, 임의 채널을 부르는 범용 invoke 는 노출하지 않는다.
function invoke<C extends IpcChannel>(channel: C, input: IpcInput<C>): Promise<IpcOutput<C>> {
  return ipcRenderer.invoke(channel, input) as Promise<IpcOutput<C>>;
}

const api: QaApi = {
  app: {
    getInfo: () => invoke("app:getInfo", undefined),
    ping: (input) => invoke("app:ping", input),
    openExternal: (input) => invoke("app:openExternal", input),
  },
  settings: {
    get: () => invoke("settings:get", undefined),
    update: (patch) => invoke("settings:update", patch),
  },
  db: {
    status: () => invoke("db:status", undefined),
  },
  devices: {
    list: () => invoke("devices:list", undefined),
    prepareIos: (input) => invoke("devices:prepareIos", input),
    prepareAndroid: (input) => invoke("devices:prepareAndroid", input),
    shutdown: (input) => invoke("devices:shutdown", input),
    iosOptions: () => invoke("devices:iosOptions", undefined),
    deleteIos: (input) => invoke("devices:deleteIos", input),
    iosSigningTeams: () => invoke("devices:iosSigningTeams", undefined),
    checkIosDevice: (input) => invoke("devices:checkIosDevice", { buildRunner: false, ...input }),
  },
  builds: {
    list: () => invoke("builds:list", undefined),
    pickAndRegister: (input) => invoke("builds:pickAndRegister", input),
    runScript: (input) => invoke("builds:runScript", input),
    install: (input) => invoke("builds:install", input),
    remove: (input) => invoke("builds:remove", input),
    projectStatus: (input) => invoke("builds:projectStatus", input),
    linkProject: (input) => invoke("builds:linkProject", input),
    unlinkProject: (input) => invoke("builds:unlinkProject", input),
    buildProject: (input) => invoke("builds:buildProject", input),
    activity: () => invoke("builds:activity", undefined),
    cancel: () => invoke("builds:cancel", undefined),
  },
  runs: {
    pickFlow: () => invoke("runs:pickFlow", undefined),
    start: (input) => invoke("runs:start", input),
    list: () => invoke("runs:list", undefined),
    get: (input) => invoke("runs:get", input),
    cancel: (input) => invoke("runs:cancel", input),
    setKeep: (input) => invoke("runs:setKeep", input),
    startFromWorkspace: (input) => invoke("runs:startFromWorkspace", input),
    queue: () => invoke("runs:queue", undefined),
    clearQueue: () => invoke("runs:clearQueue", undefined),
  },
  evidence: {
    list: (input) => invoke("evidence:list", input),
    file: (input) => invoke("evidence:file", input),
    search: (input) => invoke("evidence:search", input),
    hierarchy: (input) => invoke("evidence:hierarchy", input),
    prepareUpload: (input) => invoke("evidence:prepareUpload", input),
    upload: (input) => invoke("evidence:upload", input),
    uploads: (input) => invoke("evidence:uploads", input),
    prepareExport: (input) => invoke("evidence:prepareExport", input),
    export: (input) => invoke("evidence:export", input),
    revealExport: (input) => invoke("evidence:revealExport", input),
  },
  remote: {
    verify: () => invoke("remote:verify", undefined),
    repos: () => invoke("remote:repos", undefined),
  },
  workspace: {
    status: () => invoke("workspace:status", undefined),
    setSource: (input) => invoke("workspace:setSource", input),
    reveal: () => invoke("workspace:reveal", undefined),
    myPulls: () => invoke("workspace:myPulls", undefined),
    connect: () => invoke("workspace:connect", undefined),
    sync: () => invoke("workspace:sync", undefined),
    testcases: () => invoke("workspace:testcases", undefined),
    accounts: () => invoke("workspace:accounts", undefined),
    readTestcase: (input) => invoke("workspace:readTestcase", input),
    saveTestcase: (input) => invoke("workspace:saveTestcase", input),
    requestReview: (input) => invoke("workspace:requestReview", input),
    branches: () => invoke("workspace:branches", undefined),
    checkout: (input) => invoke("workspace:checkout", input),
    readApp: (input) => invoke("workspace:readApp", input),
    saveApp: (input) => invoke("workspace:saveApp", input),
    subflows: (input) => invoke("workspace:subflows", input),
    saveSubflow: (input) => invoke("workspace:saveSubflow", input),
    migrateLayout: () => invoke("workspace:migrateLayout", undefined),
    history: (input) => invoke("workspace:history", input),
    exportInfo: () => invoke("workspace:exportInfo", undefined),
    export: () => invoke("workspace:export", undefined),
    importPick: (input) => invoke("workspace:importPick", input),
    importApply: (input) => invoke("workspace:importApply", input),
    importCancel: (input) => invoke("workspace:importCancel", input),
  },
  agent: {
    usage: () => invoke("agent:usage", undefined),
    startAuthor: (input) => invoke("agent:startAuthor", input),
    authorStatus: (input) => invoke("agent:authorStatus", input),
    currentAuthor: () => invoke("agent:currentAuthor", undefined),
    cancel: (input) => invoke("agent:cancel", input),
    judge: (input) => invoke("agent:judge", input),
    judgements: (input) => invoke("agent:judgements", input),
    startClaudeJudge: (input) => invoke("agent:startClaudeJudge", input),
    claudeJudgeStatus: (input) => invoke("agent:claudeJudgeStatus", input),
    cancelClaudeJudge: (input) => invoke("agent:cancelClaudeJudge", input),
  },
  claude: {
    status: () => invoke("claude:status", undefined),
    connectDesktop: () => invoke("claude:connectDesktop", undefined),
  },
  qajobs: {
    list: () => invoke("qajobs:list", undefined),
    retry: (input) => invoke("qajobs:retry", input),
    cancel: () => invoke("qajobs:cancel", undefined),
  },
  qawatch: {
    get: () => invoke("qawatch:get", undefined),
    save: (settings) => invoke("qawatch:save", settings),
    pickFolder: () => invoke("qawatch:pickFolder", undefined),
    projects: () => invoke("qawatch:projects", undefined),
    importToken: () => invoke("qawatch:importToken", undefined),
    tags: (projectId) => invoke("qawatch:tags", projectId),
  },
  cli: {
    info: () => invoke("cli:info", undefined),
  },
  update: {
    status: () => invoke("update:status", undefined),
    check: () => invoke("update:check", undefined),
    download: () => invoke("update:download", undefined),
    install: () => invoke("update:install", undefined),
  },
  setup: {
    check: () => invoke("setup:check", undefined),
    installTool: (input) => invoke("setup:installTool", input),
    progress: () => invoke("setup:progress", undefined),
    verifyMaestro: () => invoke("setup:verifyMaestro", undefined),
    complete: () => invoke("setup:complete", undefined),
  },
  secrets: {
    list: () => invoke("secrets:list", undefined),
    set: (input) => invoke("secrets:set", input),
    delete: (input) => invoke("secrets:delete", input),
  },
};

contextBridge.exposeInMainWorld("qa", api);
