import { Arc } from "../arc";
import { replace } from "../ownership";
import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Mutex } from "../mutex";
import { now } from "platform:clock";
import { type Endpoint, acquire, descriptor, close as closePort } from "platform:io";
import { channelPair } from "platform:worker_threads/native";
import { waitReady } from "platform:descriptor";
import { read, write } from "../io";
import { hostFailure } from "../host-failure";

function interrupted(error: Error): boolean {
    const detail = hostFailure(error);
    if (detail === null) {
        return false;
    }
    const code = detail.nativeCode;
    if (is<string>(code)) {
        return code === "EINTR";
    }
    return code !== null && code === 4; // EINTR on Linux and Darwin
}

function signal(writer: Endpoint): void {
    const byte: uint8[1] = [1];
    while (true) {
        try {
            const count = write(writer, byte, null);
            if (count === null) {
                throw new Error("Wake channel closed");
            }
            if (count > 1) {
                throw new Error("Invalid wake write");
            }
            // Zero means the nonblocking pair already holds a wake.
            return;
        } catch (error) {
            if (!interrupted(error)) {
                throw move(error);
            }
        }
    }
}

function drain(reader: Endpoint): void {
    let bytes: uint8[] = [];
    bytes.resize(1024, 0);
    while (true) {
        try {
            const count = read(reader, bytes.slice(0), null);
            if (count === null) {
                return;
            }
            if (count === 0) {
                throw new Error("Wake channel closed");
            }
        } catch (error) {
            if (!interrupted(error)) {
                throw move(error);
            }
        }
    }
}

class Interests {
    // The reader's descriptor is borrowed for each call to waitReady.
    private fds: int32[];
    private writing: boolean[];
    private tokens: uint64[];
    armed: boolean;
    elapsed: int64;

    constructor() {
        this.fds = [-1];
        this.writing = [false];
        this.tokens = [0];
        this.armed = false;
        this.elapsed = 0;
    }

    private add(this: mut<Interests>, fd: int32, writing: boolean, token: uint64): void {
        this.fds.push(fd);
        this.writing.push(writing);
        this.tokens.push(token);
    }

    change(this: mut<Interests>, fd: int32, input: uint64, output: uint64): void {
        if (fd < 0) {
            throw new Error("Invalid wait descriptor");
        }
        if (input !== 0 && input === output) {
            throw new Error("Duplicate wait token");
        }
        let kept: uint32 = 1;
        for (let i: uint32 = 1; i < this.fds.len(); i += 1) {
            if (this.fds[i] === fd) {
                continue;
            }
            if (this.tokens[i] === input || this.tokens[i] === output) {
                throw new Error("Wait token in use");
            }
            kept += 1;
        }
        let extra: uint32 = 0;
        if (input !== 0) {
            extra += 1;
        }
        if (output !== 0) {
            extra += 1;
        }
        const limit: uint32 = 4294967295;
        if (kept > limit - extra) {
            throw new Error("Too many wait interests");
        }
        const size = kept + extra;
        if (size > this.fds.len()) {
            const additional = size - this.fds.len();
            this.fds.reserve(additional);
            this.writing.reserve(additional);
            this.tokens.reserve(additional);
        }
        // Removal and insertion below only move scalars within reserved storage.
        for (let i = this.fds.len(); i > 1; i -= 1) {
            if (this.fds[i - 1] !== fd) {
                continue;
            }
            this.fds.remove(i - 1);
            this.writing.remove(i - 1);
            this.tokens.remove(i - 1);
        }
        if (input !== 0) {
            this.add(fd, false, input);
        }
        if (output !== 0) {
            this.add(fd, true, output);
        }
    }

    discard(this: mut<Interests>): void {
        this.fds.resize(1, -1);
        this.writing.resize(1, false);
        this.tokens.resize(1, 0);
    }

    sleep(this: mut<Interests>, reader: Endpoint, milliseconds: int32): uint64[] {
        if (milliseconds < -1) {
            throw new Error("Invalid wait timeout");
        }
        const lease = acquire(reader);
        this.fds[0] = descriptor(lease);
        const timed = this.armed && milliseconds !== 0;
        const before: int64 = timed ? now(false) : 0;
        const rows = waitReady(this.fds, this.writing, milliseconds);
        this.elapsed = timed ? now(false) - before : 0;
        let ready: uint64[] = [];
        ready.reserve(rows.len());
        for (const row of rows) {
            if (row === 0) {
                drain(reader);
            }
            ready.push(this.tokens[row]);
        }
        return move(ready);
    }
}

function release(reader: Endpoint, writer: Endpoint): void {
    try {
        closePort(reader);
    } finally {
        closePort(writer);
    }
}

class State {
    readonly reader: Endpoint;
    readonly writer: Endpoint;
    readonly table: Mutex<Interests | null>;

    constructor(reader: Endpoint, writer: Endpoint) {
        this.reader = reader;
        this.writer = writer;
        this.table = new Mutex<Interests | null>(new Interests());
    }
}

export class WaitSet implements Clone {
    private readonly state: Arc<State>;

    private constructor(state: owned<Arc<State>>) {
        this.state = move(state);
    }

    [operators.clone](this: WaitSet): WaitSet {
        return new WaitSet(this.state.clone());
    }

    constructor() {
        const pair = channelPair();
        try {
            this.state = new Arc<State>(new State(pair[0], pair[1]));
        } catch (error) {
            release(pair[0], pair[1]);
            throw move(error);
        }
    }

    change(fd: int32, input: uint64, output: uint64): void {
        let guard = this.state.value.table.lock();
        let current: mut<Interests | null> = guard.value;
        if (current === null) {
            throw new Error("Wait set closed");
        }
        current.change(fd, input, output);
    }

    discard(): void {
        let guard = this.state.value.table.lock();
        let current: mut<Interests | null> = guard.value;
        if (current === null) {
            throw new Error("Wait set closed");
        }
        current.discard();
    }

    arm(): void {
        let guard = this.state.value.table.lock();
        let current: mut<Interests | null> = guard.value;
        if (current === null) {
            throw new Error("Wait set closed");
        }
        current.armed = true;
    }

    elapsed(): int64 {
        let guard = this.state.value.table.lock();
        const current: borrow<Interests | null> = guard.value;
        if (current === null) {
            throw new Error("Wait set closed");
        }
        return current.elapsed;
    }

    sleep(milliseconds: int32): uint64[] {
        let table: Interests | null = null;
        {
            let guard = this.state.value.table.lock();
            table = replace(guard.value, null);
        }
        if (table === null) {
            throw new Error("Wait set closed");
        }
        try {
            return table.sleep(this.state.value.reader, milliseconds);
        } finally {
            let guard = this.state.value.table.lock();
            guard.value = move(table);
        }
    }

    wake(): void {
        signal(this.state.value.writer);
    }

    close(): void {
        {
            let guard = this.state.value.table.lock();
            if (guard.value === null) {
                return;
            }
            guard.value = null;
        }
        release(this.state.value.reader, this.state.value.writer);
    }
}
