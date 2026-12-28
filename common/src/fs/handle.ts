import { blocking } from "../tasks/blocking";
import { close, type Endpoint, read, write } from "platform:io";
import { open, statFile, syncFile, truncateOpen } from "platform:fs";
import { checkPath } from "./validate";

type Open = { path: string, flags: string, mode: uint32 };
type Read = { port: Endpoint, position: int64 | null, length: uint32 };
type Write = { port: Endpoint, position: int64 | null, data: uint8[] };
type Resize = { port: Endpoint, length: int64 };

function openRequest(path: string, flags: string, hasMode: boolean, mode: uint32): Open {
    checkPath(path);
    const modes = [
        "r", "r+", "rs", "sr", "rs+", "sr+", "w", "w+", "wx", "wx+", "xw", "xw+",
        "a", "a+", "ax", "ax+", "xa", "xa+", "as", "as+", "sa", "sa+"
    ];
    for (const choice of modes) {
        if (choice === flags) return { path, flags, mode: hasMode ? mode : 438 };
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Invalid flags " + flags);
}

function runOpen(request: owned<Open>): FileHandleHandle {
    const port = open(request.path, request.flags, request.mode);
    return new FileHandleHandle(port);
}

function runRead(request: owned<Read>): uint8[] {
    const data = read(request.port, request.length, request.position);
    if (data === null) throw new Error("EAGAIN: File read would block");
    if (data.count > request.length) throw new Error("File read exceeded request");
    return move(data);
}

function writePart(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 {
    const count = write(port, data, position);
    if (count === null) throw new Error("EPIPE: Broken pipe");
    if (count > data.count) throw new Error("File write exceeded request");
    if (count === 0 && data.count !== 0) throw new Error("EAGAIN: File write would block");
    return count;
}

function runWrite(request: owned<Write>): uint32 {
    return writePart(request.port, request.data, request.position);
}

function runStat(port: owned<Endpoint>): int64[8] { return statFile(port); }
function runSync(port: owned<Endpoint>): void { syncFile(port); }
function runResize(request: owned<Resize>): void { truncateOpen(request.port, request.length); }

class Close {
    private port: Endpoint | null;

    constructor(port: Endpoint) { this.port = port; }

    finish(this: mut<Close>): void {
        const port = replace(this.port, null);
        if (port !== null) close(port);
    }

    @drop
    retire(this: mut<Close>): void {
        // A cancelled submission still owns its release. A destructor cannot report a close error.
        try { this.finish(); } catch { }
    }
}

function runClose(request: owned<Close>): void {
    let closing = move(request);
    closing.finish();
}

export class FileHandleHandle {
    private readonly port: Endpoint;
    private readonly retired: Atomic<boolean>;

    constructor(port: Endpoint) {
        this.port = port;
        this.retired = new Atomic<boolean>(false);
    }

    static open(path: string, flags: string, hasMode: boolean, mode: uint32): FileHandleHandle {
        return runOpen(openRequest(path, flags, hasMode, mode));
    }

    static async openTask(path: string, flags: string, hasMode: boolean, mode: uint32): Task<FileHandleHandle> {
        return await blocking(openRequest(path, flags, hasMode, mode), runOpen);
    }

    private endpoint(): Endpoint {
        if (this.retired.load()) throw new Error("EBADF: file closed");
        return this.port;
    }

    isClosed(): boolean { return this.retired.load(); }

    read(position: int64 | null, buffer: mut<Slice<uint8>>): uint32 {
        const data = runRead({ port: this.endpoint(), position, length: buffer.count });
        for (let i: uint32 = 0; i < data.count; i += 1) buffer[i] = data[i];
        return data.count;
    }

    async readAsync(position: int64 | null, length: uint32): Task<uint8[]> {
        const request: Read = { port: this.endpoint(), position, length };
        return await blocking(move(request), runRead);
    }

    write(data: Slice<uint8>, position: int64 | null): uint32 {
        return writePart(this.endpoint(), data, position);
    }

    async writeAsync(data: owned<uint8[]>, position: int64 | null): Task<uint32> {
        const request: Write = { port: this.endpoint(), position, data: move(data) };
        return await blocking(move(request), runWrite);
    }

    writeText(data: string, position: int64 | null): uint32 {
        const bytes = data.toBytes();
        return this.write(bytes, position);
    }

    async writeTextAsync(data: string, position: int64 | null): Task<uint32> {
        return await this.writeAsync(data.toBytes(), position);
    }

    async statAsync(): Task<int64[8]> {
        return await blocking(this.endpoint(), runStat);
    }

    async truncateAsync(length: int64): Task<void> {
        const request: Resize = { port: this.endpoint(), length };
        await blocking(move(request), runResize);
    }

    async syncAsync(): Task<void> { await blocking(this.endpoint(), runSync); }

    closeSync(): void {
        if (this.retired.load()) return;
        this.retired.store(true);
        close(this.port);
    }

    async closeAsync(): Task<void> {
        if (this.retired.load()) return;
        const request = new Close(this.port);
        this.retired.store(true);
        await blocking(move(request), runClose);
    }

    @drop
    release(this: mut<FileHandleHandle>): void {
        try { this.closeSync(); } catch { }
    }
}
