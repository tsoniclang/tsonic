import { Map } from "common:collections";
import { ExecFileOptions, ExecFileSyncOptions, SpawnOptions, SpawnSyncOptions } from "node:child_process";
import { stdout } from "node:process";

const maximum: uint32 = 4294967295;

function localEnv(): Map<string, string> {
    let env = new Map<string, string>();
    env.set("Tsonic", "1");
    return move(env);
}

function checkEnv(env: Map<string, string> | null): void {
    if (env === null || (env.get("Tsonic") ?? "") !== "1") throw new Error("env value");
}

function checkShell(value: string | boolean | null): void {
    if (!is<string>(value) || value !== "cmd") throw new Error("shell value");
}

function checkExecFileDefaults(): void {
    const defaults = new ExecFileOptions();
    if (defaults.cwd !== null) throw new Error("ExecFileOptions.cwd default");
    if (defaults.env !== null) throw new Error("ExecFileOptions.env default");
    if (defaults.killSignal !== null) throw new Error("ExecFileOptions.killSignal default");
    if (defaults.shell !== null) throw new Error("ExecFileOptions.shell default");
    if (defaults.timeout !== null) throw new Error("ExecFileOptions.timeout default");
    if (defaults.maxBuffer !== null) throw new Error("ExecFileOptions.maxBuffer default");
    if (defaults.windowsHide !== null) throw new Error("ExecFileOptions.windowsHide default");
    if (defaults.windowsVerbatimArguments !== null) throw new Error("ExecFileOptions.windowsVerbatimArguments default");
}

function checkExecFileChanged(): void {
    let changed = new ExecFileOptions();
    changed.cwd = "/tmp";
    if ((changed.cwd ?? "") !== "/tmp") throw new Error("ExecFileOptions.cwd changed");
    changed.env = localEnv();
    checkEnv(changed.env);
    changed.killSignal = "SIGTERM";
    if ((changed.killSignal ?? "") !== "SIGTERM") throw new Error("ExecFileOptions.killSignal changed");
    changed.shell = "cmd";
    checkShell(changed.shell);
    changed.timeout = maximum;
    if ((changed.timeout ?? 0) !== maximum) throw new Error("ExecFileOptions.timeout changed");
    changed.maxBuffer = maximum;
    if ((changed.maxBuffer ?? 0) !== maximum) throw new Error("ExecFileOptions.maxBuffer changed");
    changed.windowsHide = true;
    if ((changed.windowsHide ?? false) !== true) throw new Error("ExecFileOptions.windowsHide changed");
    changed.windowsVerbatimArguments = true;
    if ((changed.windowsVerbatimArguments ?? false) !== true) throw new Error("ExecFileOptions.windowsVerbatimArguments changed");
}

function checkExecFileSyncDefaults(): void {
    const defaults = new ExecFileSyncOptions();
    if (defaults.cwd !== null) throw new Error("ExecFileSyncOptions.cwd default");
    if (defaults.env !== null) throw new Error("ExecFileSyncOptions.env default");
    if (defaults.killSignal !== null) throw new Error("ExecFileSyncOptions.killSignal default");
    if (defaults.shell !== null) throw new Error("ExecFileSyncOptions.shell default");
    if (defaults.timeout !== null) throw new Error("ExecFileSyncOptions.timeout default");
    if (defaults.maxBuffer !== null) throw new Error("ExecFileSyncOptions.maxBuffer default");
    if (defaults.windowsHide !== null) throw new Error("ExecFileSyncOptions.windowsHide default");
    if (defaults.windowsVerbatimArguments !== null) throw new Error("ExecFileSyncOptions.windowsVerbatimArguments default");
}

function checkExecFileSyncChanged(): void {
    let changed = new ExecFileSyncOptions();
    changed.cwd = "/tmp";
    if ((changed.cwd ?? "") !== "/tmp") throw new Error("ExecFileSyncOptions.cwd changed");
    changed.env = localEnv();
    checkEnv(changed.env);
    changed.killSignal = "SIGTERM";
    if ((changed.killSignal ?? "") !== "SIGTERM") throw new Error("ExecFileSyncOptions.killSignal changed");
    changed.shell = "cmd";
    checkShell(changed.shell);
    changed.timeout = maximum;
    if ((changed.timeout ?? 0) !== maximum) throw new Error("ExecFileSyncOptions.timeout changed");
    changed.maxBuffer = maximum;
    if ((changed.maxBuffer ?? 0) !== maximum) throw new Error("ExecFileSyncOptions.maxBuffer changed");
    changed.windowsHide = true;
    if ((changed.windowsHide ?? false) !== true) throw new Error("ExecFileSyncOptions.windowsHide changed");
    changed.windowsVerbatimArguments = true;
    if ((changed.windowsVerbatimArguments ?? false) !== true) throw new Error("ExecFileSyncOptions.windowsVerbatimArguments changed");
}

function checkSpawnDefaults(): void {
    const defaults = new SpawnOptions();
    if (defaults.cwd !== null) throw new Error("SpawnOptions.cwd default");
    if (defaults.env !== null) throw new Error("SpawnOptions.env default");
    if (defaults.stdin !== null) throw new Error("SpawnOptions.stdin default");
    if (defaults.stdout !== null) throw new Error("SpawnOptions.stdout default");
    if (defaults.stderr !== null) throw new Error("SpawnOptions.stderr default");
    if (defaults.detached !== null) throw new Error("SpawnOptions.detached default");
    if (defaults.shell !== null) throw new Error("SpawnOptions.shell default");
    if (defaults.windowsHide !== null) throw new Error("SpawnOptions.windowsHide default");
    if (defaults.windowsVerbatimArguments !== null) throw new Error("SpawnOptions.windowsVerbatimArguments default");
    if (defaults.timeout !== null) throw new Error("SpawnOptions.timeout default");
    if (defaults.killSignal !== null) throw new Error("SpawnOptions.killSignal default");
}

function checkSpawnChanged(): void {
    let changed = new SpawnOptions();
    changed.cwd = "/tmp";
    if ((changed.cwd ?? "") !== "/tmp") throw new Error("SpawnOptions.cwd changed");
    changed.env = localEnv();
    checkEnv(changed.env);
    changed.stdin = "pipe";
    if ((changed.stdin ?? "") !== "pipe") throw new Error("SpawnOptions.stdin changed");
    changed.stdout = "pipe";
    if ((changed.stdout ?? "") !== "pipe") throw new Error("SpawnOptions.stdout changed");
    changed.stderr = "pipe";
    if ((changed.stderr ?? "") !== "pipe") throw new Error("SpawnOptions.stderr changed");
    changed.detached = true;
    if ((changed.detached ?? false) !== true) throw new Error("SpawnOptions.detached changed");
    changed.shell = "cmd";
    checkShell(changed.shell);
    changed.windowsHide = true;
    if ((changed.windowsHide ?? false) !== true) throw new Error("SpawnOptions.windowsHide changed");
    changed.windowsVerbatimArguments = true;
    if ((changed.windowsVerbatimArguments ?? false) !== true) throw new Error("SpawnOptions.windowsVerbatimArguments changed");
    changed.timeout = maximum;
    if ((changed.timeout ?? 0) !== maximum) throw new Error("SpawnOptions.timeout changed");
    changed.killSignal = "SIGTERM";
    if ((changed.killSignal ?? "") !== "SIGTERM") throw new Error("SpawnOptions.killSignal changed");
}

function checkSpawnSyncDefaults(): void {
    const defaults = new SpawnSyncOptions();
    if (defaults.cwd !== null) throw new Error("SpawnSyncOptions.cwd default");
    if (defaults.env !== null) throw new Error("SpawnSyncOptions.env default");
    if (defaults.input !== null) throw new Error("SpawnSyncOptions.input default");
    if (defaults.stdin !== null) throw new Error("SpawnSyncOptions.stdin default");
    if (defaults.stdout !== null) throw new Error("SpawnSyncOptions.stdout default");
    if (defaults.stderr !== null) throw new Error("SpawnSyncOptions.stderr default");
    if (defaults.timeout !== null) throw new Error("SpawnSyncOptions.timeout default");
    if (defaults.maxBuffer !== null) throw new Error("SpawnSyncOptions.maxBuffer default");
    if (defaults.killSignal !== null) throw new Error("SpawnSyncOptions.killSignal default");
    if (defaults.shell !== null) throw new Error("SpawnSyncOptions.shell default");
    if (defaults.detached !== null) throw new Error("SpawnSyncOptions.detached default");
    if (defaults.windowsHide !== null) throw new Error("SpawnSyncOptions.windowsHide default");
    if (defaults.windowsVerbatimArguments !== null) throw new Error("SpawnSyncOptions.windowsVerbatimArguments default");
}

function checkInput(value: uint8[] | null): void {
    if (value === null || value.len() !== 4 || value[0] !== 1 || value[3] !== 4) throw new Error("SpawnSyncOptions.input");
}

function checkSpawnSyncChanged(): void {
    let changed = new SpawnSyncOptions();
    changed.cwd = "/tmp";
    if ((changed.cwd ?? "") !== "/tmp") throw new Error("SpawnSyncOptions.cwd changed");
    changed.env = localEnv();
    checkEnv(changed.env);
    const payload: uint8[] = [1, 2, 3, 4];
    changed.input = move(payload);
    checkInput(changed.input);
    changed.stdin = "pipe";
    if ((changed.stdin ?? "") !== "pipe") throw new Error("SpawnSyncOptions.stdin changed");
    changed.stdout = "pipe";
    if ((changed.stdout ?? "") !== "pipe") throw new Error("SpawnSyncOptions.stdout changed");
    changed.stderr = "pipe";
    if ((changed.stderr ?? "") !== "pipe") throw new Error("SpawnSyncOptions.stderr changed");
    changed.timeout = maximum;
    if ((changed.timeout ?? 0) !== maximum) throw new Error("SpawnSyncOptions.timeout changed");
    changed.maxBuffer = maximum;
    if ((changed.maxBuffer ?? 0) !== maximum) throw new Error("SpawnSyncOptions.maxBuffer changed");
    changed.killSignal = "SIGTERM";
    if ((changed.killSignal ?? "") !== "SIGTERM") throw new Error("SpawnSyncOptions.killSignal changed");
    changed.shell = "cmd";
    checkShell(changed.shell);
    changed.detached = true;
    if ((changed.detached ?? false) !== true) throw new Error("SpawnSyncOptions.detached changed");
    changed.windowsHide = true;
    if ((changed.windowsHide ?? false) !== true) throw new Error("SpawnSyncOptions.windowsHide changed");
    changed.windowsVerbatimArguments = true;
    if ((changed.windowsVerbatimArguments ?? false) !== true) throw new Error("SpawnSyncOptions.windowsVerbatimArguments changed");
}

export function main(): void {
    checkExecFileDefaults();
    checkExecFileChanged();
    checkExecFileSyncDefaults();
    checkExecFileSyncChanged();
    checkSpawnDefaults();
    checkSpawnChanged();
    checkSpawnSyncDefaults();
    checkSpawnSyncChanged();
    stdout().write("child_processopts ok\n");
}
