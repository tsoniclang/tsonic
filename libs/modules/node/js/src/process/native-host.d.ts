import type { NativeStream } from "../stream/native-host.js";

export interface HostVersionPair {
    name: string;
    value: string;
}

export declare class ProcessEnvHandle {
    constructor();
}
export declare class ReadStreamHandle {
    constructor();
    stream(): NativeStream;
    decodeWrite(data: Uint8Array): string;
    decodeEnd(): string;
}
export declare function stdoutStream(): NativeStream;
export declare function stderrStream(): NativeStream;
export declare function stdinIsRaw(): boolean;
export declare function setStdinRawMode(enabled: boolean): void;
export declare function signalSupported(signal: string, child: boolean): boolean;
export declare function writeOut(text: string): void;
export declare function writeError(text: string): void;
export declare function stdoutIsTTY(): boolean;
export declare function stderrIsTTY(): boolean;
export declare function stdoutColumns(): number | null;
export declare function stdoutRows(): number | null;
export declare function stderrColumns(): number | null;
export declare function stderrRows(): number | null;
export declare function stdinIsTTY(): boolean;
export declare function onOutputError(isError: boolean, listener: (error: Error) => void): () => void;
export declare function onOutputDrain(isError: boolean, listener: () => void): () => void;
export declare function onOutputResize(isError: boolean, listener: () => void): () => void;
export declare function onInputError(listener: (error: Error) => void): () => void;
export declare function hrtimeNanoseconds(): string;
export declare function versionsSnapshot(): HostVersionPair[];
export declare function readExitCode(): number | null;
export declare function writeExitCode(value: number | null): void;
export declare function readTitle(): string;
export declare function writeTitle(title: string): void;
export declare function writeUmask(mask: number): number;
export declare function killProcess(pid: number, signal: string): boolean;
export declare function getUserId(kind: number): number;
export declare function setUserId(kind: number, isName: boolean, id: number, name: string): void;
export declare function getGroupIds(): number[];
export declare function setGroupIds(ids: number[]): void;
export declare function setGroupNames(names: string[]): void;
export declare function initGroups(
    user: string | null,
    uid: number | null,
    group: string | null,
    gid: number | null,
): void;
export declare function colorDepth(error: boolean): number;
export declare function hasColors(error: boolean, count: number | null): boolean;
export declare function clearLine(error: boolean, direction: number): boolean;
export declare function clearScreenDown(error: boolean): boolean;
export declare function cursorTo(error: boolean, x: number, y: number | null): boolean;
export declare function moveCursor(error: boolean, dx: number, dy: number): boolean;
