import {
    ChildExit,
    ChildProcess,
    ExecFileBytesResult,
    ExecFileOptions,
    ExecFileSyncOptions,
    ExecResult,
    SpawnOptions,
    SpawnSyncOptions,
    SpawnSyncResult,
    exec,
    execFile,
    execFileBytes,
    execFileSync,
    execFileSyncBytes,
    execSync,
    spawn,
    spawnSync,
} from "node:child_process";

export function main(): void {
    const args: string[] = ["ok"];
    const result = execFileSync("/usr/bin/printf", args.slice(0));
    if (result.stdout !== "ok" || result.stderr !== "") {
        throw new Error("child");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkChildExitFields(subject: ChildExit): void {
    observe(subject.exitCode);
    observe(subject.signal);
}

function checkChildExitConstruction(exitCode: int32 | null, signal: string | null): void {
    new ChildExit(exitCode, signal);
}

function checkChildProcessFields(subject: ChildProcess): void {
    observe(subject.stdin);
    observe(subject.stdout);
    observe(subject.stderr);
    observe(subject.pid);
}

function checkChildProcessKilled(subject: ChildProcess): void {
    subject.killed();
}
function checkChildProcessExitCode(subject: ChildProcess): void {
    subject.exitCode();
}
function checkChildProcessSignalCode(subject: ChildProcess): void {
    subject.signalCode();
}
function checkChildProcessKill(subject: ChildProcess, signal: string): void {
    subject.kill(signal);
}
function checkChildProcessRef(subject: ChildProcess): void {
    subject.ref();
}
function checkChildProcessUnref(subject: ChildProcess): void {
    subject.unref();
}
function checkChildProcessWait(subject: ChildProcess): void {
    subject.wait();
}

function checkChildProcessOnExit(
    subject: ChildProcess,
    listener: owned<(code: int32 | null, signal: string | null) => void>,
): void {
    subject.onExit(move(listener));
}

function checkChildProcessOnClose(
    subject: ChildProcess,
    listener: owned<(code: int32 | null, signal: string | null) => void>,
): void {
    subject.onClose(move(listener));
}

function checkChildProcessOnError(subject: ChildProcess, listener: owned<(error: Error) => void>): void {
    subject.onError(move(listener));
}

function checkChildProcessOnSpawn(subject: ChildProcess, listener: owned<() => void>): void {
    subject.onSpawn(move(listener));
}

function checkExecFileBytesResultFields(subject: ExecFileBytesResult): void {
    observe(subject.stdout);
    observe(subject.stderr);
    observe(subject.exitCode);
    observe(subject.signal);
}

function checkExecFileBytesResultConstruction(
    stdout: owned<uint8[]>,
    stderr: owned<uint8[]>,
    exitCode: int32 | null,
    signal: string | null,
): void {
    new ExecFileBytesResult(move(stdout), move(stderr), exitCode, signal);
}

function checkExecFileOptionsFields(subject: ExecFileOptions): void {
    observe(subject.cwd);
    observe(subject.env);
    observe(subject.timeout);
    observe(subject.maxBuffer);
    observe(subject.killSignal);
    observe(subject.shell);
    observe(subject.windowsHide);
    observe(subject.windowsVerbatimArguments);
}

function checkExecFileOptionsConstruction(): void {
    new ExecFileOptions();
}

function checkExecFileSyncOptionsFields(subject: ExecFileSyncOptions): void {
    observe(subject.cwd);
    observe(subject.env);
    observe(subject.timeout);
    observe(subject.maxBuffer);
    observe(subject.killSignal);
    observe(subject.shell);
    observe(subject.windowsHide);
    observe(subject.windowsVerbatimArguments);
}

function checkExecFileSyncOptionsConstruction(): void {
    new ExecFileSyncOptions();
}

function checkExecResultFields(subject: ExecResult): void {
    observe(subject.stdout);
    observe(subject.stderr);
    observe(subject.exitCode);
    observe(subject.signal);
}

function checkExecResultConstruction(
    stdout: string,
    stderr: string,
    exitCode: int32 | null,
    signal: string | null,
): void {
    new ExecResult(stdout, stderr, exitCode, signal);
}

function checkSpawnOptionsFields(subject: SpawnOptions): void {
    observe(subject.cwd);
    observe(subject.env);
    observe(subject.stdin);
    observe(subject.stdout);
    observe(subject.stderr);
    observe(subject.detached);
    observe(subject.shell);
    observe(subject.windowsHide);
    observe(subject.windowsVerbatimArguments);
    observe(subject.timeout);
    observe(subject.killSignal);
}

function checkSpawnOptionsConstruction(): void {
    new SpawnOptions();
}

function checkSpawnSyncOptionsFields(subject: SpawnSyncOptions): void {
    observe(subject.cwd);
    observe(subject.env);
    observe(subject.input);
    observe(subject.stdin);
    observe(subject.stdout);
    observe(subject.stderr);
    observe(subject.timeout);
    observe(subject.maxBuffer);
    observe(subject.killSignal);
    observe(subject.shell);
    observe(subject.detached);
    observe(subject.windowsHide);
    observe(subject.windowsVerbatimArguments);
}

function checkSpawnSyncOptionsConstruction(): void {
    new SpawnSyncOptions();
}

function checkSpawnSyncResultFields(subject: SpawnSyncResult): void {
    observe(subject.pid);
    observe(subject.status);
    observe(subject.signal);
    observe(subject.stdout);
    observe(subject.stderr);
    observe(subject.errorCode);
}

function checkSpawnSyncResultConstruction(
    pid: int32 | null,
    status: int32 | null,
    signal: string | null,
    stdout: owned<uint8[]>,
    stderr: owned<uint8[]>,
    errorCode: string | null,
): void {
    new SpawnSyncResult(pid, status, signal, move(stdout), move(stderr), errorCode);
}

function checkExec(command: string): void {
    exec(command);
}
function checkExecFile(file: string): void {
    execFile(file);
}
function checkExecFileBytes(file: string): void {
    execFileBytes(file);
}
function checkExecFileSync(file: string): void {
    execFileSync(file);
}
function checkExecFileSyncBytes(file: string): void {
    execFileSyncBytes(file);
}
function checkExecSync(command: string): void {
    execSync(command);
}
function checkSpawn(file: string): void {
    spawn(file);
}
function checkSpawnSync(file: string): void {
    spawnSync(file);
}
