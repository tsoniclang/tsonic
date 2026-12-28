import { uint32From } from "common:numbers/exact";
import { FileHandleHandle as HostFileHandleHandle, HostStatRecord_Object } from "./handles-host.js";
import type { StatRecord } from "./from-node";

export class FileHandleHandle implements ImplicitlyCopyable {
    private readonly handle: HostFileHandleHandle;

    private constructor(handle: HostFileHandleHandle) { this.handle = handle; }

    static open(path: string, flags: string, hasMode: boolean, mode: uint32): FileHandleHandle {
        return new FileHandleHandle(HostFileHandleHandle.open(path, flags, hasMode, float64(mode)));
    }

    static async openAsync(path: string, flags: string, hasMode: boolean, mode: uint32): Task<FileHandleHandle> {
        const result = await HostFileHandleHandle.openAsync(path, flags, hasMode, float64(mode));
        return new FileHandleHandle(result);
    }

    isClosed(): boolean {
        return this.handle.isClosed();
    }

    read(position: int64 | null, buffer: mut<Slice<uint8>>): uint32 {
        const bytes = this.handle.read(sendInt64OrNull(position), float64(buffer.count));
        if (bytes.count > buffer.count) throw new Error("EIO: Invalid byte count");
        for (let i: uint32 = 0; i < bytes.count; i += 1) buffer[i] = bytes[i];
        return bytes.count;
    }

    readAsync(position: int64 | null, length: uint32): Task<uint8[]> {
        return this.handle.readAsync(sendInt64OrNull(position), float64(length));
    }

    write(data: Slice<uint8>, position: int64 | null): uint32 {
        return uint32From(this.handle.write(data, sendInt64OrNull(position)));
    }

    async writeAsync(data: owned<uint8[]>, position: int64 | null): Task<uint32> {
        const result = await this.handle.writeAsync(data, sendInt64OrNull(position));
        return uint32From(result);
    }

    writeText(data: string, position: int64 | null): uint32 {
        return uint32From(this.handle.writeText(data, sendInt64OrNull(position)));
    }

    async writeTextAsync(data: owned<string>, position: int64 | null): Task<uint32> {
        const result = await this.handle.writeTextAsync(data, sendInt64OrNull(position));
        return uint32From(result);
    }

    async statAsync(): Task<StatRecord> {
        const result = await this.handle.statAsync();
        return readStatRecord(result);
    }

    truncateAsync(length: int64): Task<void> {
        return this.handle.truncateAsync(`${length}`);
    }

    syncAsync(): Task<void> {
        return this.handle.syncAsync();
    }

    closeSync(): void {
        this.handle.closeSync();
    }

    closeAsync(): Task<void> {
        return this.handle.closeAsync();
    }

    closeQuietly(): void {
        try {
            this.handle.closeQuietly();
        } catch {
            // A drop hook cannot replace an error already in flight.
        }
    }
}

function sendInt64OrNull(item: int64 | null): string | null {
    if (item === null) return null;
    return `${item}`;
}

function readStatRecord(item: HostStatRecord_Object): StatRecord {
    return {
        size: item.size(),
        mtimeMs: item.mtimeMs(),
        file: item.file(),
        folder: item.folder(),
        link: item.link()
    };
}
