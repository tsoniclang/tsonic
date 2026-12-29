import { Atomic } from "../atomic";
import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { Rc } from "../rc";
import { Clone, Copy } from "lang:capabilities";

import { FileRequest } from "../fs/open";

export { FileRequest } from "../fs/open";

export class Range implements Copy {
    readonly position: int64 | null;
    readonly count: uint32;

    constructor(position: int64 | null, count: uint32) {
        this.position = position;
        this.count = count;
    }
}

class State {
    readonly descriptor: int32 | null;
    readonly file: boolean;
    readonly autoClose: boolean;
    request: FileRequest | null;
    opening: boolean;
    position: int64 | null;
    remaining: uint64 | null;
    count: uint32;
    reading: boolean;
    writing: boolean;
    finished: boolean;
    eof: boolean;
    closed: boolean;
    ready: uint8[] | null;
    failure: string | null;

    constructor(
        descriptor: int32 | null,
        file: boolean,
        request: FileRequest | null,
        autoClose: boolean,
        eof: boolean,
    ) {
        this.descriptor = descriptor;
        this.file = file;
        this.autoClose = autoClose;
        this.request = request;
        this.opening = false;
        this.position = null;
        this.remaining = null;
        this.count = 65536;
        this.reading = false;
        this.writing = false;
        this.finished = false;
        this.eof = eof;
        this.closed = false;
        this.ready = null;
        this.failure = null;
    }

    check(): void {
        const failure = this.failure;
        if (failure !== null) {
            throw new Error(failure);
        }
    }

    size(): uint32 {
        const left = this.remaining;
        if (left !== null && left < uint64(this.count)) {
            return uint32(left);
        }
        return this.count;
    }

    advance(this: mut<State>, count: uint32): void {
        const position = this.position;
        if (position === null) {
            return;
        }
        const maximum: int64 = 0x7fffffffffffffff;
        this.position = position > maximum - int64(count) ? maximum : position + int64(count);
    }

    fail(this: mut<State>, error: string): void {
        if (this.failure === null) {
            this.failure = error;
        }
        this.reading = false;
        this.writing = false;
        this.opening = false;
        this.request = null;
    }
}

export class Source implements Clone {
    private readonly state: Rc<Mutex<State>>;

    constructor(
        descriptor: int32 | null,
        file: boolean,
        request: FileRequest | null,
        autoClose: boolean,
        eof: boolean,
    ) {
        this.state = new Rc<Mutex<State>>(new Mutex<State>(new State(descriptor, file, request, autoClose, eof)));
    }

    fileRange(start: int64 | null, end: int64 | null, count: uint32): void {
        const first = start ?? int64(0);
        if (first < 0 || (end !== null && end < 0)) {
            throw new Error("Invalid stream position");
        }
        let guard = this.state.value.lock();
        if (guard.value.opening || guard.value.reading || guard.value.writing || guard.value.ready !== null) {
            throw new Error("Cannot change a pending stream range");
        }
        guard.value.position = start;
        guard.value.count = count === 0 ? 1 : count;
        if (end === null) {
            guard.value.remaining = null;
        } else if (end < first) {
            guard.value.remaining = uint64(0);
        } else {
            guard.value.remaining = uint64(end - first) + 1;
        }
    }

    adopt(owns: boolean): Port {
        return new Port(this.state, owns);
    }
}

export function fileRequest(path: string, flags: string, mode: uint32, autoClose: boolean): Source {
    return new Source(null, true, new FileRequest(path, flags, mode), autoClose, false);
}

export function standard(fd: int32): Source {
    return new Source(fd, false, null, false, false);
}

export function pipe(present: boolean): Source {
    return new Source(null, false, null, true, !present);
}

class Local {
    readonly closed: Atomic<boolean>;
    readonly paused: Atomic<boolean>;

    constructor() {
        this.closed = new Atomic<boolean>(false);
        this.paused = new Atomic<boolean>(false);
    }
}

export class Port implements Clone {
    private readonly state: Rc<Mutex<State>>;
    private readonly owns: boolean;
    private readonly local: Rc<Local>;

    constructor(state: Rc<Mutex<State>>, owns: boolean) {
        this.state = state.clone();
        this.owns = owns;
        this.local = new Rc<Local>(new Local());
    }

    standardDescriptor(): int32 | null {
        let guard = this.state.value.lock();
        return guard.value.descriptor;
    }

    regular(): boolean {
        let guard = this.state.value.lock();
        return guard.value.file;
    }

    opening(): boolean {
        let guard = this.state.value.lock();
        return guard.value.request !== null;
    }

    // Null means there is no new job. Other adopters await the same open.
    startOpen(): FileRequest | null {
        let guard = this.state.value.lock();
        guard.value.check();
        if (this.local.value.closed.load() || guard.value.closed || guard.value.opening) {
            return null;
        }
        const request = guard.value.request;
        if (request !== null) {
            guard.value.opening = true;
        }
        return request;
    }

    // A rejected result stays with the supplying job for release.
    opened(): boolean {
        let guard = this.state.value.lock();
        if (guard.value.closed || !guard.value.opening) {
            return false;
        }
        guard.value.opening = false;
        guard.value.request = null;
        return true;
    }

    failedFile(error: string): boolean {
        let guard = this.state.value.lock();
        if (guard.value.closed || guard.value.failure !== null) {
            return false;
        }
        guard.value.fail(error);
        return guard.value.autoClose && this.owns;
    }

    ended(): boolean {
        let guard = this.state.value.lock();
        return this.local.value.closed.load() || guard.value.closed || guard.value.eof;
    }

    pause(paused: boolean): boolean {
        const was = this.local.value.paused.load();
        this.local.value.paused.store(paused);
        return was && !paused;
    }

    readReady(): boolean {
        let guard = this.state.value.lock();
        guard.value.check();
        if (this.local.value.closed.load() || guard.value.closed || guard.value.eof) {
            return true;
        }
        if (this.local.value.paused.load()) {
            return false;
        }
        return guard.value.ready !== null || (!guard.value.reading && guard.value.request === null);
    }

    startRead(ahead: boolean): boolean {
        let guard = this.state.value.lock();
        if (this.local.value.closed.load() || (ahead && this.local.value.paused.load())) {
            return false;
        }
        if (
            guard.value.request !== null ||
            guard.value.closed ||
            guard.value.eof ||
            guard.value.failure !== null ||
            guard.value.reading ||
            guard.value.ready !== null
        ) {
            return false;
        }
        guard.value.reading = true;
        return true;
    }

    readRange(): Range {
        let guard = this.state.value.lock();
        guard.value.check();
        if (!guard.value.reading || guard.value.closed) {
            throw new Error("No pending read");
        }
        return new Range(guard.value.position, guard.value.size());
    }

    // Return true when the platform should retire an owned file or pipe.
    deliver(data: owned<uint8[]>, error: string | null): boolean {
        let guard = this.state.value.lock();
        if (guard.value.closed || !guard.value.reading) {
            return false;
        }
        guard.value.reading = false;
        if (error !== null) {
            guard.value.fail(error);
        } else if (data.len() > guard.value.size()) {
            guard.value.fail("Invalid stream read count");
        } else if (data.len() === 0) {
            guard.value.eof = true;
        } else {
            guard.value.advance(data.len());
            const left = guard.value.remaining;
            if (left !== null) {
                guard.value.remaining = left - uint64(data.len());
            }
            guard.value.ready = move(data);
            return false;
        }
        return guard.value.autoClose && this.owns;
    }

    takeBytes(): uint8[] | null {
        let guard = this.state.value.lock();
        guard.value.check();
        if (this.local.value.closed.load() || this.local.value.paused.load() || guard.value.closed) {
            return null;
        }
        return replace(guard.value.ready, null);
    }

    private writable(state: State): void {
        state.check();
        if (this.local.value.closed.load() || state.closed) {
            throw new Error("ERR_STREAM_DESTROYED: stream closed");
        }
        if (state.finished) {
            throw new Error("ERR_STREAM_WRITE_AFTER_END: write after end");
        }
        if (state.request !== null) {
            throw new Error("File is opening");
        }
    }

    checkWrite(): void {
        let guard = this.state.value.lock();
        this.writable(guard.value);
    }

    beginWrite(): int64 | null {
        let guard = this.state.value.lock();
        this.writable(guard.value);
        if (guard.value.writing) {
            throw new Error("Write already pending");
        }
        guard.value.writing = true;
        return guard.value.position;
    }

    wroteFile(count: uint32): void {
        let guard = this.state.value.lock();
        if (guard.value.closed) {
            return;
        }
        if (!guard.value.writing) {
            throw new Error("No pending write");
        }
        guard.value.writing = false;
        guard.value.advance(count);
    }

    // Call after flushing. A true result requests closePort on the same adoption.
    endWriting(): boolean {
        let guard = this.state.value.lock();
        if (guard.value.finished) {
            return false;
        }
        this.writable(guard.value);
        if (guard.value.writing) {
            throw new Error("Write still pending");
        }
        guard.value.finished = true;
        return guard.value.autoClose;
    }

    // Always detach this adoption's wait. Only a true result releases the shared handle.
    closePort(): boolean {
        if (this.local.value.closed.load()) {
            return false;
        }
        this.local.value.closed.store(true);
        if (!this.owns) {
            return false;
        }
        let guard = this.state.value.lock();
        if (guard.value.closed) {
            return false;
        }
        if (guard.value.request !== null || guard.value.reading || guard.value.writing) {
            guard.value.fail("ERR_STREAM_PREMATURE_CLOSE: Premature close");
        }
        guard.value.closed = true;
        guard.value.ready = null;
        return true;
    }
}
