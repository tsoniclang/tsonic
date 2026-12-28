import type { NativeStream } from "../stream/native";

export declare class NativePlan implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeChild implements ImplicitlyCopyable {
    private constructor();
}

export declare function prepare(file: string, args: Slice<string>, cwd: string | null): NativePlan;
export declare function configure(plan: NativePlan, input: string, output: string, errors: string, detached: boolean): void;
export declare function useEnvironment(plan: NativePlan, entries: Slice<string>): void;
export declare function startChild(plan: NativePlan, path: string, limit: uint32, signal: int32): NativeChild;
export declare function childPipe(handle: NativeChild, index: int32): NativeStream | null;
export declare function endUnread(stream: NativeStream): void;
export declare function processId(handle: NativeChild): int32 | null;
export declare function status(handle: NativeChild): int32 | null;
export declare function problem(handle: NativeChild): string | null;
export declare function killed(handle: NativeChild): boolean;
export declare function sendSignal(handle: NativeChild, number: int32): boolean;
export declare function expired(handle: NativeChild): void;
export declare function childReady(handle: NativeChild): Task<void>;
export declare function waitStatus(handle: NativeChild): void;
export declare function closeInput(handle: NativeChild): void;
export declare function outputReady(handle: NativeChild, index: int32): Task<void>;
export declare function readOutput(handle: NativeChild, index: int32): boolean;
export declare function collect(handle: NativeChild, index: int32): uint8[];
export declare function collectSync(handle: NativeChild, input: Slice<uint8>, timeout: uint32): void;
