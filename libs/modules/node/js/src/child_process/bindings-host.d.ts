import type { ChildProcess as NodeChildProcess } from "../../node-types/child_process.js";
import type { NativeStream } from "../stream/native-host.js";

export interface HostChildProcessHandle {
    child: NodeChildProcess;
    completion: ChildCompletion;
    stdin: NativeStream | null;
    stdout: NativeStream | null;
    stderr: NativeStream | null;
    pid: number | null;
}

export interface HostNativeOptions {
    cwd: string | null;
    env: HostEnvironment | null;
    stdin: string | null;
    stdout: string | null;
    stderr: string | null;
    detached: boolean | null;
    shell: boolean | null;
    shellPath: string | null;
    timeout: number | null;
    maxBuffer: number | null;
    killSignal: string | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;
}

export interface HostEnvironmentEntry {
    name: string;
    value: string;
}

export interface HostNativeExecFileOutcome {
    exitCode: number | null;
    signal: string | null;
    stdout: Uint8Array;
    stderr: Uint8Array;
}

export interface HostNativeSpawnSyncOutcome {
    pid: number | null;
    status: number | null;
    signal: string | null;
    stdout: Uint8Array;
    stderr: Uint8Array;
    errorCode: string | null;
}

export interface HostNativeWaitOutcome {
    exitCode: number | null;
    signal: string | null;
}

export declare class ChildCompletion {
    private constructor();
    private readonly identity: never;
}
export declare function spawnProcess(file: string, args: string[], options: HostNativeOptions): HostChildProcessHandle;
export declare function execFileNative(
    file: string,
    args: string[],
    options: HostNativeOptions,
): Promise<HostNativeExecFileOutcome>;
export declare function spawnSyncProcess(
    file: string,
    args: string[],
    options: HostNativeOptions,
    input?: Uint8Array,
): HostNativeSpawnSyncOutcome;
export declare function waitChild(completion: ChildCompletion): Promise<HostNativeWaitOutcome>;
export declare function killChild(handle: NodeChildProcess, signal: string): boolean;
export declare function onChildExit(
    handle: NodeChildProcess,
    listener: (code: number | null, signal: string | null) => void,
): () => void;
export declare function onChildClose(
    handle: NodeChildProcess,
    listener: (code: number | null, signal: string | null) => void,
): () => void;
export declare function onChildError(handle: NodeChildProcess, listener: (error: Error) => void): () => void;
export declare function onChildSpawn(handle: NodeChildProcess, listener: () => void): () => void;

export declare class HostEnvironment {
    constructor(entries: HostEnvironmentEntry[]);
    private readonly entries: HostEnvironmentEntry[];
}
