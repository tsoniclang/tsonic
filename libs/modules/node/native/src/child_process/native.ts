import type { EnvironmentEntry } from "../process/environment";

export class ChildExit {
    readonly exitCode: int32 | null;
    readonly signal: string | null;

    constructor(exitCode: int32 | null, signal: string | null) {
        this.exitCode = exitCode;
        this.signal = signal;
    }
}

export type NativeOptions = {
    cwd: string | null;
    env: EnvironmentEntry[] | null;
    stdin: string | null;
    stdout: string | null;
    stderr: string | null;
    detached: boolean | null;
    shell: boolean | string | null;
    timeout: uint32 | null;
    maxBuffer: uint32 | null;
    killSignal: string | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;
};

export type NativeExecFileOutcome = {
    exitCode: int32 | null;
    signal: string | null;
    stdout: uint8[];
    stderr: uint8[];
};

export type NativeWaitOutcome = {
    exitCode: int32 | null;
    signal: string | null;
};

export type NativeSpawnSyncOutcome = {
    pid: int32 | null;
    status: int32 | null;
    signal: string | null;
    stdout: uint8[];
    stderr: uint8[];
    errorCode: string | null;
};
