import { isEmpty } from "common:text";
import {
    CpuUsage,
    MemoryUsage,
    ProcessEnv,
    ReadStream,
    ResourceUsage,
    WarningOptions,
    WriteStream,
    abort,
    arch,
    argv,
    availableMemory,
    chdir,
    constrainedMemory,
    cpuUsage,
    cwd,
    emitWarning,
    environment,
    execArgv,
    execPath,
    exit,
    exitCode,
    getegid,
    geteuid,
    getgid,
    getgroups,
    getuid,
    hrtime,
    initgroups,
    kill,
    memoryUsage,
    onBeforeExit,
    onExit,
    onSignal,
    onUncaughtException,
    onUnhandledRejection,
    onWarning,
    pid,
    platform,
    ppid,
    release,
    resourceUsage,
    setExitCode,
    setTitle,
    setegid,
    seteuid,
    setgid,
    setgroups,
    setuid,
    stderr,
    stdin,
    stdout,
    threadCpuUsage,
    title,
    umask,
    uptime,
    version,
    versions,
} from "node:process";

export function main(): void {
    let words = argv();
    if (words.len() < 2 || words[0] !== execPath() || words[1].isEmpty()) {
        throw new Error("missing process or entry path");
    }
    words[0] = "";
    if (argv()[0] !== execPath()) {
        throw new Error("argv shared its result");
    }
    if ((arch() !== "x64" && arch() !== "arm64") || pid() <= 0 || cwd().isEmpty()) {
        throw new Error("process");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkCpuUsageFields(subject: CpuUsage): void {
    observe(subject.user);
    observe(subject.system);
}

function checkCpuUsageConstruction(user: int64, system: int64): void {
    new CpuUsage(user, system);
}

function checkMemoryUsageFields(subject: MemoryUsage): void {
    observe(subject.rss);
    observe(subject.heapTotal);
    observe(subject.heapUsed);
    observe(subject.external);
    observe(subject.arrayBuffers);
}

function checkMemoryUsageConstruction(
    rss: int64,
    heapTotal: int64,
    heapUsed: int64,
    external: int64,
    arrayBuffers: int64,
): void {
    new MemoryUsage(rss, heapTotal, heapUsed, external, arrayBuffers);
}

function checkProcessEnvGet(subject: ProcessEnv, name: string): void {
    subject.get(name);
}
function checkProcessEnvHas(subject: ProcessEnv, name: string): void {
    subject.has(name);
}
function checkProcessEnvSet(subject: ProcessEnv, name: string, value: string): void {
    subject.set(name, value);
}
function checkProcessEnvUnset(subject: ProcessEnv, name: string): void {
    subject.unset(name);
}
function checkProcessEnvNames(subject: ProcessEnv): void {
    subject.names();
}
function checkReadStreamRead(subject: ReadStream): void {
    subject.read();
}
function checkReadStreamReadText(subject: ReadStream): void {
    subject.readText();
}
function checkReadStreamClose(subject: ReadStream): void {
    subject.close();
}
function checkReadStreamIsClosed(subject: ReadStream): void {
    subject.isClosed();
}
function checkReadStreamDestroyed(subject: ReadStream): void {
    subject.destroyed();
}
function checkReadStreamIsTTY(subject: ReadStream): void {
    subject.isTTY();
}
function checkReadStreamIsRaw(subject: ReadStream): void {
    subject.isRaw();
}
function checkReadStreamSetRawMode(subject: ReadStream, enabled: boolean): void {
    subject.setRawMode(enabled);
}
function checkReadStreamReadable(subject: ReadStream): void {
    subject.readable();
}

function checkReadStreamOnError(subject: ReadStream, listener: owned<(error: Error) => void>): void {
    subject.onError(move(listener));
}

function checkReadStreamValues(subject: ReadStream): void {
    subject.values();
}
function checkReadStreamFinished(subject: ReadStream): void {
    subject.finished();
}

function checkResourceUsageFields(subject: ResourceUsage): void {
    observe(subject.userCPUTime);
    observe(subject.systemCPUTime);
    observe(subject.maxRSS);
    observe(subject.sharedMemorySize);
    observe(subject.unsharedDataSize);
    observe(subject.unsharedStackSize);
    observe(subject.minorPageFault);
    observe(subject.majorPageFault);
    observe(subject.swappedOut);
    observe(subject.fsRead);
    observe(subject.fsWrite);
    observe(subject.ipcSent);
    observe(subject.ipcReceived);
    observe(subject.signalsCount);
    observe(subject.voluntaryContextSwitches);
    observe(subject.involuntaryContextSwitches);
}

function checkResourceUsageConstruction(
    userCPUTime: int64,
    systemCPUTime: int64,
    maxRSS: int64,
    sharedMemorySize: int64,
    unsharedDataSize: int64,
    unsharedStackSize: int64,
    minorPageFault: int64,
    majorPageFault: int64,
    swappedOut: int64,
    fsRead: int64,
    fsWrite: int64,
    ipcSent: int64,
    ipcReceived: int64,
    signalsCount: int64,
    voluntaryContextSwitches: int64,
    involuntaryContextSwitches: int64,
): void {
    new ResourceUsage(
        userCPUTime,
        systemCPUTime,
        maxRSS,
        sharedMemorySize,
        unsharedDataSize,
        unsharedStackSize,
        minorPageFault,
        majorPageFault,
        swappedOut,
        fsRead,
        fsWrite,
        ipcSent,
        ipcReceived,
        signalsCount,
        voluntaryContextSwitches,
        involuntaryContextSwitches,
    );
}

function checkWarningOptionsFields(subject: WarningOptions): void {
    observe(subject.type);
    observe(subject.code);
    observe(subject.detail);
}

function checkWarningOptionsConstruction(): void {
    new WarningOptions();
}
function checkWriteStreamConstruction(error: boolean): void {
    new WriteStream(error);
}
function checkWriteStreamWrite(subject: WriteStream, text: string): void {
    subject.write(text);
}
function checkWriteStreamEnd(subject: WriteStream): void {
    subject.end();
}
function checkWriteStreamClose(subject: WriteStream): void {
    subject.close();
}
function checkWriteStreamIsClosed(subject: WriteStream): void {
    subject.isClosed();
}
function checkWriteStreamDestroyed(subject: WriteStream): void {
    subject.destroyed();
}
function checkWriteStreamWritableEnded(subject: WriteStream): void {
    subject.writableEnded();
}
function checkWriteStreamIsTTY(subject: WriteStream): void {
    subject.isTTY();
}
function checkWriteStreamColumns(subject: WriteStream): void {
    subject.columns();
}
function checkWriteStreamRows(subject: WriteStream): void {
    subject.rows();
}
function checkWriteStreamGetWindowSize(subject: WriteStream): void {
    subject.getWindowSize();
}
function checkWriteStreamGetColorDepth(subject: WriteStream): void {
    subject.getColorDepth();
}
function checkWriteStreamHasColors(subject: WriteStream): void {
    subject.hasColors();
}
function checkWriteStreamClearLine(subject: WriteStream, direction: int32): void {
    subject.clearLine(direction);
}
function checkWriteStreamClearScreenDown(subject: WriteStream): void {
    subject.clearScreenDown();
}
function checkWriteStreamCursorTo(subject: WriteStream, x: int32): void {
    subject.cursorTo(x);
}
function checkWriteStreamMoveCursor(subject: WriteStream, dx: int32, dy: int32): void {
    subject.moveCursor(dx, dy);
}
function checkWriteStreamWritable(subject: WriteStream): void {
    subject.writable();
}

function checkWriteStreamOnError(subject: WriteStream, listener: owned<(error: Error) => void>): void {
    subject.onError(move(listener));
}

function checkWriteStreamOnDrain(subject: WriteStream, listener: owned<() => void>): void {
    subject.onDrain(move(listener));
}

function checkWriteStreamOnResize(subject: WriteStream, listener: owned<() => void>): void {
    subject.onResize(move(listener));
}

function checkWriteStreamFinished(subject: WriteStream): void {
    subject.finished();
}
function checkAbort(): void {
    abort();
}
function checkArch(): void {
    arch();
}
function checkArgv(): void {
    argv();
}
function checkAvailableMemory(): void {
    availableMemory();
}
function checkChdir(directory: string): void {
    chdir(directory);
}
function checkConstrainedMemory(): void {
    constrainedMemory();
}
function checkCpuUsage(): void {
    cpuUsage();
}
function checkCwd(): void {
    cwd();
}
function checkEmitWarning(warning: Error): void {
    emitWarning(warning);
}
function checkEnvironment(): void {
    environment();
}
function checkExecArgv(): void {
    execArgv();
}
function checkExecPath(): void {
    execPath();
}
function checkExit(code: int32): void {
    exit(code);
}
function checkExitCode(): void {
    exitCode();
}
function checkGetegid(): void {
    getegid();
}
function checkGeteuid(): void {
    geteuid();
}
function checkGetgid(): void {
    getgid();
}
function checkGetgroups(): void {
    getgroups();
}
function checkGetuid(): void {
    getuid();
}
function checkHrtime(): void {
    hrtime();
}
function checkInitgroups(user: string, extraGroup: uint32): void {
    initgroups(user, extraGroup);
}
function checkKill(pid: int32, signal: string): void {
    kill(pid, signal);
}

function checkMemoryUsage(): void {
    const report = memoryUsage();
    observe(report.rss);
}

function checkOnBeforeExit(listener: owned<(code: int32) => void>): void {
    onBeforeExit(move(listener));
}
function checkOnExit(listener: owned<(code: int32) => void>): void {
    onExit(move(listener));
}
function checkOnSignal(signal: string, listener: owned<() => void>): void {
    onSignal(signal, move(listener));
}

function checkOnUncaughtException(listener: owned<(message: string, code: string) => void>): void {
    onUncaughtException(move(listener));
}

function checkOnUnhandledRejection(listener: owned<(message: string) => void>): void {
    onUnhandledRejection(move(listener));
}

function checkOnWarning(
    listener: owned<(warning: Error, type: string, code: string | null, detail: string | null) => void>,
): void {
    onWarning(move(listener));
}

function checkPid(): void {
    pid();
}
function checkPlatform(): void {
    platform();
}
function checkPpid(): void {
    ppid();
}
function checkRelease(): void {
    release();
}
function checkResourceUsage(): void {
    resourceUsage();
}
function checkSetExitCode(code: int32 | null): void {
    setExitCode(code);
}
function checkSetTitle(title: string): void {
    setTitle(title);
}
function checkSetegid(id: uint32): void {
    setegid(id);
}
function checkSeteuid(id: uint32): void {
    seteuid(id);
}
function checkSetgid(id: uint32): void {
    setgid(id);
}
function checkSetgroups(groups: uint32[]): void {
    setgroups(groups);
}
function checkSetuid(id: uint32): void {
    setuid(id);
}
function checkStderr(): void {
    stderr();
}
function checkStdin(): void {
    stdin();
}
function checkStdout(): void {
    stdout();
}
function checkThreadCpuUsage(): void {
    threadCpuUsage();
}
function checkTitle(): void {
    title();
}
function checkUmask(): void {
    umask();
}
function checkUptime(): void {
    uptime();
}
function checkVersion(): void {
    version();
}
function checkVersions(): void {
    versions();
}
