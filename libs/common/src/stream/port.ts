import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { Rc } from "../rc";
import { Clone } from "lang:capabilities";

import { type Endpoint, standard } from "platform:io";
import { close, ready } from "../executor/broker";
import { read, write } from "../io";
import { open } from "platform:fs";
import { pooled } from "../threads";
import { Waiters } from "../streams/wait";
import { advanceWrite } from "../stream";
import {
    FileRequest,
    Source,
    Port,
    Range,
    fileRequest as fileSource,
    standard as standardSource,
    pipe,
} from "./native";

export class NativeStream implements Clone {
    readonly source: Source;
    readonly handle: Rc<Mutex<Endpoint | null>>;
    readonly changed: Waiters;

    constructor(source: owned<Source>, endpoint: Endpoint | null) {
        this.source = move(source);
        this.handle = new Rc<Mutex<Endpoint | null>>(new Mutex<Endpoint | null>(endpoint));
        this.changed = new Waiters();
    }

    endpoint(): Endpoint {
        let guard = this.handle.value.lock();
        const handle = guard.value;
        if (handle === null) {
            throw new Error("ERR_STREAM_DESTROYED: stream closed");
        }
        return handle;
    }

    release(): void {
        let endpoint: Endpoint | null = null;
        {
            let guard = this.handle.value.lock();
            endpoint = replace(guard.value, null);
        }
        if (endpoint !== null) {
            close(endpoint);
        }
    }
}

export function fileRequest(path: string, flags: string, mode: uint32, autoClose: boolean): NativeStream {
    return new NativeStream(fileSource(path, flags, mode, autoClose), null);
}

export function fileRange(file: NativeStream, start: int64 | null, end: int64 | null, count: uint32): void {
    file.source.fileRange(start, end, count);
}

export function standardStream(fd: int32): NativeStream {
    return new NativeStream(standardSource(fd), standard(fd));
}

export function pipeStream(endpoint: Endpoint | null): NativeStream {
    return new NativeStream(pipe(endpoint !== null), endpoint);
}

function openJob(request: owned<FileRequest>): Endpoint {
    return open(request.path, request.flags, request.mode);
}

async function opening(stream: owned<NativeStream>, port: owned<Port>, request: owned<FileRequest>): Task<void> {
    try {
        const endpoint = await pooled<Endpoint>(() => openJob(move(request)));
        if (port.opened()) {
            let guard = stream.handle.value.lock();
            guard.value = endpoint;
        } else {
            close(endpoint);
        }
    } catch (error) {
        if (port.failedFile(error.message)) {
            stream.release();
        }
    } finally {
        stream.changed.wake();
    }
}

class ReadJob {
    readonly endpoint: Endpoint;
    readonly range: Range;

    constructor(endpoint: Endpoint, range: Range) {
        this.endpoint = endpoint;
        this.range = range;
    }
}

function readJob(job: owned<ReadJob>): uint8[] {
    if (job.range.count === 0) {
        return [];
    }
    let data: uint8[] = [];
    data.resize(job.range.count, 0);
    const result = read(job.endpoint, data, job.range.position);
    if (result === null) {
        throw new Error("File read returned no completion");
    }
    data.resize(result, 0);
    return move(data);
}

async function reading(stream: owned<NativeStream>, port: owned<Port>): Task<void> {
    try {
        const job = new ReadJob(stream.endpoint(), port.readRange());
        const bytes = await pooled<uint8[]>(() => readJob(move(job)));
        if (port.deliver(move(bytes), null)) {
            stream.release();
        }
    } catch (error) {
        if (port.failedFile(error.message)) {
            stream.release();
        }
    } finally {
        stream.changed.wake();
    }
}

class Jobs {
    pending: Task<void> | null;

    constructor() {
        this.pending = null;
    }
}

export class NativePort implements Clone {
    readonly stream: NativeStream;
    readonly state: Port;
    private readonly jobs: Rc<Mutex<Jobs>>;

    constructor(stream: NativeStream, owns: boolean) {
        this.stream = stream.clone();
        this.state = stream.source.adopt(owns);
        this.jobs = new Rc<Mutex<Jobs>>(new Mutex<Jobs>(new Jobs()));
        const request = this.state.startOpen();
        if (request !== null) {
            this.install(opening(stream.clone(), this.state.clone(), request));
        }
    }

    private install(task: owned<Task<void> | null>): void {
        let retired: Task<void> | null = null;
        {
            let guard = this.jobs.value.lock();
            retired = replace(guard.value.pending, move(task));
        }
    }

    request(ahead: boolean): void {
        if (this.state.regular() && this.state.startRead(ahead)) {
            this.install(reading(this.stream.clone(), this.state.clone()));
        }
    }

    close(): void {
        const release = this.state.closePort();
        try {
            if (release) {
                this.stream.release();
            }
        } finally {
            this.stream.changed.wake();
            this.install(null);
        }
    }
}

export function hostTake(port: NativePort): uint8[] | null {
    if (port.state.regular()) {
        const bytes = port.state.takeBytes();
        if (bytes !== null) {
            port.request(true);
        }
        return move(bytes);
    }
    if (!port.state.readReady() || port.state.ended()) {
        return null;
    }
    let bytes: uint8[] = [];
    bytes.resize(65536, 0);
    const count = read(port.stream.endpoint(), bytes, null);
    if (count === null) {
        return null;
    }
    if (count !== 0) {
        bytes.resize(count, 0);
        return move(bytes);
    }
    if (port.state.startRead(false) && port.state.deliver([], null)) {
        port.stream.release();
    }
    port.stream.changed.wake();
    return null;
}

export async function hostWait(port: NativePort): Task<void> {
    port.request(false);
    if (!port.state.readReady()) {
        await port.stream.changed.next();
    } else if (!port.state.regular() && !port.state.ended()) {
        await ready(port.stream.endpoint(), false);
    }
}

export function hostPause(port: NativePort, paused: boolean): void {
    if (port.state.pause(paused)) {
        port.stream.changed.wake();
    }
}

class WriteJob {
    readonly endpoint: Endpoint;
    readonly bytes: uint8[];
    readonly position: int64 | null;

    constructor(endpoint: Endpoint, bytes: owned<uint8[]>, position: int64 | null) {
        this.endpoint = endpoint;
        this.bytes = move(bytes);
        this.position = position;
    }
}

function writeJob(job: owned<WriteJob>): void {
    let offset: uint32 = 0;
    while (offset < job.bytes.len()) {
        const at = job.position;
        if (at !== null && at > int64(0x7fffffffffffffff) - int64(offset)) {
            throw new Error("File position overflow");
        }
        const n = write(job.endpoint, job.bytes.slice(offset), at === null ? null : at + int64(offset));
        if (n === null) {
            throw new Error("EPIPE: broken pipe");
        }
        offset = advanceWrite(job.bytes.len(), offset, n, true);
    }
}

async function waitOpen(port: owned<NativePort>): Task<void> {
    while (port.state.opening() && !port.state.ended()) {
        await port.stream.changed.next();
    }
    port.state.checkWrite();
}

export async function writePort(port: owned<NativePort>, data: owned<uint8[]>): Task<boolean> {
    await waitOpen(port.clone());
    const endpoint = port.stream.endpoint();
    if (port.state.regular()) {
        const count = data.len();
        const job = new WriteJob(endpoint, move(data), port.state.beginWrite());
        try {
            await pooled(() => writeJob(move(job)));
            port.state.checkWrite();
            port.state.wroteFile(count);
        } catch (error) {
            if (port.state.failedFile(error.message)) {
                port.stream.release();
            }
            throw move(error);
        } finally {
            port.stream.changed.wake();
        }
        return false;
    }
    let offset: uint32 = 0;
    let waited = false;
    while (offset < data.len()) {
        port.state.checkWrite();
        const count = write(endpoint, data.slice(offset), null);
        if (count === null) {
            throw new Error("EPIPE: broken pipe");
        }
        if (count === 0) {
            await ready(endpoint, true);
            waited = true;
        } else {
            offset = advanceWrite(data.len(), offset, count, false);
        }
    }
    return waited;
}

export async function hostEnd(port: owned<NativePort>): Task<void> {
    await waitOpen(port.clone());
    if (port.state.endWriting()) {
        port.close();
    }
}
