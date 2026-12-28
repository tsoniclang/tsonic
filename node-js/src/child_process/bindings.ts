import type { ChildProcess as NodeChildProcess } from "child_process";
import type { NativeStream } from "../stream/platform";
import type { NativeOptions, NativeWaitOutcome, NativeSpawnSyncOutcome, NativeExecFileOutcome } from "./native";

export declare class ChildCompletion implements ImplicitlyCopyable {
}

export type ChildProcessHandle = {
    child: NodeChildProcess,
    completion: ChildCompletion,
    stdin: NativeStream | null,
    stdout: NativeStream | null,
    stderr: NativeStream | null,
    pid: int32 | null
};

export declare function spawnProcess(file: string, args: Slice<string>, options: NativeOptions): ChildProcessHandle;
export declare function execFileNative(
    file: string,
    args: owned<string[]>,
    options: NativeOptions
): Task<NativeExecFileOutcome>;
export declare function spawnSyncProcess(
    file: string,
    args: Slice<string>,
    options: NativeOptions,
    input: uint8[] | null
): NativeSpawnSyncOutcome;
export declare function waitChild(completion: ChildCompletion): Task<NativeWaitOutcome>;
export declare function killChild(handle: NodeChildProcess, signal: string): boolean;
export declare function onChildExit(
    handle: NodeChildProcess,
    listener: owned<(code: int32 | null, signal: string | null) => void>
): origins<() => void, listener>;
export declare function onChildClose(
    handle: NodeChildProcess,
    listener: owned<(code: int32 | null, signal: string | null) => void>
): origins<() => void, listener>;
export declare function onChildError(
    handle: NodeChildProcess,
    listener: owned<(error: Error) => void>
): origins<() => void, listener>;
export declare function onChildSpawn(
    handle: NodeChildProcess,
    listener: owned<() => void>
): origins<() => void, listener>;
