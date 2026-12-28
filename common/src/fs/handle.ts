import { blocking } from "../tasks/blocking";
import { close, type Endpoint } from "platform:io";
import { read, write } from "../io";
import { changeMode, open, statFile, syncFile, truncateOpen } from "platform:fs";
import { checkPath } from "./validate";

type Open = { path: string, flags: uint32, mode: uint32 };
type Read = { port: Endpoint, position: int64 | null, length: uint32 };
type Write = { port: Endpoint, position: int64 | null, data: uint8[] };
type Resize = { port: Endpoint, length: int64 };

function openFlags(flags: string): uint32 {
    if (flags === "r") return 1;
    if (flags === "r+") return 3;
    if (flags === "rs" || flags === "sr") return 65;
    if (flags === "rs+" || flags === "sr+") return 67;
    if (flags === "w") return 14;
    if (flags === "w+") return 15;
    if (flags === "wx" || flags === "xw") return 46;
    if (flags === "wx+" || flags === "xw+") return 47;
    if (flags === "a") return 22;
    if (flags === "a+") return 23;
    if (flags === "ax" || flags === "xa") return 54;
    if (flags === "ax+" || flags === "xa+") return 55;
    if (flags === "as" || flags === "sa") return 86;
    if (flags === "as+" || flags === "sa+") return 87;
    throw new Error("ERR_INVALID_ARG_VALUE: Invalid flags " + flags);
}

function openRequest(path: string, flags: string, hasMode: boolean, mode: uint32): Open {
    checkPath(path);
    return { path, flags: openFlags(flags), mode: hasMode ? mode : 438 };
}

function runOpen(request: owned<Open>): Lease {
    const port = open(request.path, request.flags, request.mode);
    return new Lease(port);
}

function readPart(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 {
    const count = read(port, data, position);
    if (count === null) throw new Error("EAGAIN: File read would block");
    return count;
}

function runRead(request: owned<Read>): uint8[] {
    let data: uint8[] = [];
    data.resize(request.length, 0);
    const count = readPart(request.port, data, request.position);
    data.resize(count, 0);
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

class Lease {
    private readonly port: Endpoint;
    private readonly retired: Atomic<boolean>;

    constructor(port: Endpoint) {
        this.port = port;
        this.retired = new Atomic<boolean>(false);
    }

    endpoint(): Endpoint {
        if (this.retired.load()) throw new Error("EBADF: file closed");
        return this.port;
    }

    isClosed(): boolean { return this.retired.load(); }

    take(): Endpoint | null {
        return this.retired.compareExchange(false, true) ? null : this.port;
    }

    finish(): void {
        const port = this.take();
        if (port !== null) close(port);
    }

    @drop
    retire(this: mut<Lease>): void {
        // Cancellation can leave the worker result or close request as the last owner.
        try { this.finish(); } catch { }
    }
}

function runClose(request: owned<Lease>): void { request.finish(); }

export class FileHandleHandle {
    private readonly lease: Lease;

    private constructor(lease: owned<Lease>) { this.lease = move(lease); }

    static open(path: string, flags: string, hasMode: boolean, mode: uint32): FileHandleHandle {
        return new FileHandleHandle(runOpen(openRequest(path, flags, hasMode, mode)));
    }

    static async openTask(path: string, flags: string, hasMode: boolean, mode: uint32): Task<FileHandleHandle> {
        const lease = await blocking(openRequest(path, flags, hasMode, mode), runOpen);
        return new FileHandleHandle(move(lease));
    }

    isClosed(): boolean { return this.lease.isClosed(); }

    read(position: int64 | null, buffer: mut<Slice<uint8>>): uint32 {
        return readPart(this.lease.endpoint(), buffer, position);
    }

    async readAsync(position: int64 | null, length: uint32): Task<uint8[]> {
        const request: Read = { port: this.lease.endpoint(), position, length };
        return await blocking(move(request), runRead);
    }

    write(data: Slice<uint8>, position: int64 | null): uint32 {
        return writePart(this.lease.endpoint(), data, position);
    }

    async writeAsync(data: owned<uint8[]>, position: int64 | null): Task<uint32> {
        const request: Write = { port: this.lease.endpoint(), position, data: move(data) };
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
        return await blocking(this.lease.endpoint(), runStat);
    }

    async truncateAsync(length: int64): Task<void> {
        const request: Resize = { port: this.lease.endpoint(), length };
        await blocking(move(request), runResize);
    }

    async syncAsync(): Task<void> { await blocking(this.lease.endpoint(), runSync); }

    closeSync(): void { this.lease.finish(); }

    async closeAsync(): Task<void> {
        const port = this.lease.take();
        if (port !== null) await blocking(new Lease(port), runClose);
    }
}

function writeAll(port: Endpoint, data: Slice<uint8>): void {
    let offset: uint32 = 0;
    while (offset < data.count) {
        offset += writePart(port, data.slice(offset), null);
    }
}

export function writeBytes(path: string, data: Slice<uint8>, append: boolean): void {
    checkPath(path);
    const port = open(path, append ? 22 : 14, 438);
    try {
        writeAll(port, data);
    } finally {
        close(port);
    }
}

export function truncateFile(path: string, length: int64): void {
    checkPath(path);
    if (length < 0) throw new Error("ERR_OUT_OF_RANGE: Negative file length");
    const port = open(path, 2, 0);
    try {
        truncateOpen(port, length);
    } finally {
        close(port);
    }
}

export function readBytes(path: string): uint8[] {
    checkPath(path);
    const port = open(path, 1, 0);
    try {
        const size = statFile(port)[1];
        let result: uint8[] = [];
        if (size > 0) result.reserve(size < 1048576 ? uint32(size) : 1048576);
        while (true) {
            const part = runRead({ port, position: null, length: 65536 });
            if (part.count === 0) return move(result);
            if (part.count > 4294967295 - result.count) throw new Error("ERR_FS_FILE_TOO_LARGE: File too large");
            for (const byte of part) result.add(byte);
        }
    } finally {
        close(port);
    }
}

function copyOpen(input: Endpoint, output: Endpoint, source: int64[8]): void {
    const target = statFile(output);
    if (source[4] === target[4] && source[5] === target[5]) return;
    truncateOpen(output, 0);
    while (true) {
        const part = runRead({ port: input, position: null, length: 65536 });
        if (part.count === 0) break;
        writeAll(output, part);
    }
    changeMode(output, uint32(source[0] & 4095));
}

export function copyContents(source: string, destination: string): void {
    checkPath(source);
    checkPath(destination);
    const input = open(source, 1, 0);
    try {
        const info = statFile(input);
        if ((info[0] & 61440) === 16384) throw new Error("EISDIR: Cannot copy a directory as a file");
        const output = open(destination, 6, uint32(info[0] & 4095));
        try {
            copyOpen(input, output, info);
        } finally {
            close(output);
        }
    } finally {
        close(input);
    }
}
