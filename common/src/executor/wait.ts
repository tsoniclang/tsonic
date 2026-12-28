import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { now } from "platform:clock";
import { type Endpoint, acquire, descriptor, close as closePort } from "platform:io";
import { channelPair } from "platform:worker_threads/native";
import { waitReady } from "platform:descriptor";
import { read, write } from "../io";
import { hostFailure } from "../host-failure";

function interrupted(error: Error): boolean {
    const detail = hostFailure(error);
    if (detail === null) return false;
    const code = detail.nativeCode;
    if (is<string>(code)) return code === "EINTR";
    return code !== null && code === 4; // EINTR on Linux and Darwin
}

function signal(writer: Endpoint): void {
    const byte: uint8[1] = [1];
    while (true) {
        try {
            const count = write(writer, byte, null);
            if (count === null) throw new Error("Wake channel closed");
            if (count > 1) throw new Error("Invalid wake write");
            // Zero means the nonblocking pair already holds a wake.
            return;
        } catch (error) {
            if (!interrupted(error)) throw move(error);
        }
    }
}

function drain(reader: Endpoint): void {
    let bytes: uint8[] = [];
    bytes.resize(1024, 0);
    while (true) {
        try {
            const count = read(reader, bytes.slice(0), null);
            if (count === null) return;
            if (count === 0) throw new Error("Wake channel closed");
        } catch (error) {
            if (!interrupted(error)) throw move(error);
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
        this.fds.add(fd);
        this.writing.add(writing);
        this.tokens.add(token);
    }

    change(this: mut<Interests>, fd: int32, input: uint64, output: uint64): void {
        if (fd < 0) throw new Error("Invalid wait descriptor");
        if (input !== 0 && input === output) throw new Error("Duplicate wait token");
        let kept: uint32 = 1;
        for (let i: uint32 = 1; i < this.fds.count; i += 1) {
            if (this.fds[i] === fd) continue;
            if (this.tokens[i] === input || this.tokens[i] === output) throw new Error("Wait token in use");
            kept += 1;
        }
        let extra: uint32 = 0;
        if (input !== 0) extra += 1;
        if (output !== 0) extra += 1;
        const limit: uint32 = 4294967295;
        if (kept > limit - extra) throw new Error("Too many wait interests");
        const size = kept + extra;
        if (size > this.fds.count) {
            this.fds.reserve(size);
            this.writing.reserve(size);
            this.tokens.reserve(size);
        }
        // Removal and insertion below only move scalars within reserved storage.
        for (let i = this.fds.count; i > 1; i -= 1) {
            if (this.fds[i - 1] !== fd) continue;
            this.fds.remove(i - 1);
            this.writing.remove(i - 1);
            this.tokens.remove(i - 1);
        }
        if (input !== 0) this.add(fd, false, input);
        if (output !== 0) this.add(fd, true, output);
    }

    discard(this: mut<Interests>): void {
        this.fds.resize(1, -1);
        this.writing.resize(1, false);
        this.tokens.resize(1, 0);
    }

    sleep(this: mut<Interests>, reader: Endpoint, milliseconds: int32): uint64[] {
        if (milliseconds < -1) throw new Error("Invalid wait timeout");
        const lease = acquire(reader);
        this.fds[0] = descriptor(lease);
        const timed = this.armed && milliseconds !== 0;
        const before: int64 = timed ? now(false) : 0;
        const rows = waitReady(this.fds, this.writing, milliseconds);
        this.elapsed = timed ? now(false) - before : 0;
        let ready: uint64[] = [];
        ready.reserve(rows.count);
        for (const row of rows) {
            if (row === 0) drain(reader);
            ready.add(this.tokens[row]);
        }
        return move(ready);
    }
}

function release(reader: Endpoint, writer: Endpoint): void {
    try { closePort(reader); }
    finally { closePort(writer); }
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

export class WaitSet implements Copyable {
    private readonly state: Shared<State>;

    constructor() {
        const pair = channelPair();
        try { this.state = new Shared<State>(new State(pair[0], pair[1])); }
        catch (error) {
            release(pair[0], pair[1]);
            throw move(error);
        }
    }

    change(fd: int32, input: uint64, output: uint64): void {
        using guard = this.state.value.table.lock();
        if (guard.value === null) throw new Error("Wait set closed");
        guard.value.change(fd, input, output);
    }

    discard(): void {
        using guard = this.state.value.table.lock();
        if (guard.value === null) throw new Error("Wait set closed");
        guard.value.discard();
    }

    arm(): void {
        using guard = this.state.value.table.lock();
        if (guard.value === null) throw new Error("Wait set closed");
        guard.value.armed = true;
    }

    elapsed(): int64 {
        using guard = this.state.value.table.lock();
        if (guard.value === null) throw new Error("Wait set closed");
        return guard.value.elapsed;
    }

    sleep(milliseconds: int32): uint64[] {
        let table: Interests | null = null;
        {
            using guard = this.state.value.table.lock();
            table = replace(guard.value, null);
        }
        if (table === null) throw new Error("Wait set closed");
        try {
            return table.sleep(this.state.value.reader, milliseconds);
        } finally {
            using guard = this.state.value.table.lock();
            guard.value = move(table);
        }
    }

    wake(): void { signal(this.state.value.writer); }

    close(): void {
        {
            using guard = this.state.value.table.lock();
            if (guard.value === null) return;
            guard.value = null;
        }
        release(this.state.value.reader, this.state.value.writer);
    }
}

export function open(): WaitSet { return new WaitSet(); }
export function change(set: WaitSet, fd: int32, read: uint64, write: uint64): void {
    set.change(fd, read, write);
}
export function sleep(set: WaitSet, milliseconds: int32): uint64[] { return set.sleep(milliseconds); }
export function wake(set: WaitSet): void { set.wake(); }
export function close(set: WaitSet): void { set.close(); }
