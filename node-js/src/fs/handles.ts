import type { StatRecord } from "./from-node";

export declare class FileHandleHandle implements ImplicitlyCopyable {
    private constructor();
    static open(path: string, flags: string, hasMode: boolean, mode: uint32): FileHandleHandle;
    static openAsync(path: string, flags: string, hasMode: boolean, mode: uint32): Task<FileHandleHandle>;
    isClosed(): boolean;
    read(position: int64 | null, buffer: mut<Slice<uint8>>): uint32;
    readAsync(position: int64 | null, length: uint32): Task<uint8[]>;
    write(data: Slice<uint8>, position: int64 | null): uint32;
    writeAsync(data: owned<uint8[]>, position: int64 | null): Task<uint32>;
    writeText(data: string, position: int64 | null): uint32;
    writeTextAsync(data: owned<string>, position: int64 | null): Task<uint32>;
    statAsync(): Task<StatRecord>;
    truncateAsync(length: int64): Task<void>;
    syncAsync(): Task<void>;
    closeSync(): void;
    closeAsync(): Task<void>;
    closeQuietly(): void;
}
