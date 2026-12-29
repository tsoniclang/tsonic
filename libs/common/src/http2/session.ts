import { toBytes } from "../text";
import { Map } from "../collections";
import { replace } from "../ownership";
import { Queue } from "../collections/queue";
import { NativeEvent } from "./events";
import {
    Frame,
    Reader,
    preface,
    maximum,
    invalid,
    word,
    number,
    put,
    submit,
    split,
    settingValues,
    validSetting,
} from "./frames";
import { Compression } from "./hpack";
import { Stream, Request } from "./stream";
import { inspect } from "./fields";

class Block {
    readonly id: uint32;
    readonly ending: boolean;
    readonly self: boolean;
    bytes: uint8[];

    constructor(frame: Frame) {
        this.id = frame.id;
        this.ending = (frame.flags & 1) !== 0;
        this.self = frame.dependsOnSelf();
        this.bytes = [...frame.data.slice(frame.start(), frame.data.len() - frame.padding())];
    }
}

export class Session {
    private readonly server: boolean;
    private readonly limit: uint32;
    private reader: Reader;
    private compression: Compression;
    private block: Block | null;
    private local: uint32[];
    private peer: uint32[];
    private pending: Queue<uint32[]>;
    private sentSettings: uint32;
    private streams: Map<uint32, Stream>;
    private waiting: Queue<uint32>;
    private writers: Queue<uint32>;
    private frames: Queue<Frame>;
    private events: Queue<NativeEvent>;
    private active: uint32;
    private last: uint32;
    private admitted: uint32;
    private send: uint32;
    private receive: uint32;
    private outgoingEnd: boolean;
    private initial: boolean;
    private first: boolean;
    private stopping: boolean;
    private going: boolean;
    private failed: boolean;

    constructor(server: boolean, concurrent: uint32, limit: uint32) {
        this.server = server;
        this.limit = limit;
        this.reader = new Reader(server);
        this.compression = new Compression();
        this.block = null;
        this.local = settingValues(0xffffffff);
        this.peer = settingValues(concurrent);
        this.pending = new Queue<uint32[]>();
        this.sentSettings = 0;
        this.streams = new Map<uint32, Stream>();
        this.waiting = new Queue<uint32>();
        this.writers = new Queue<uint32>();
        this.frames = new Queue<Frame>();
        this.events = new Queue<NativeEvent>();
        this.active = 0;
        this.last = 0;
        this.admitted = 0;
        this.send = 65535;
        this.receive = 65535;
        this.outgoingEnd = false;
        this.initial = true;
        this.first = true;
        this.stopping = false;
        this.going = false;
        this.failed = false;
    }

    private event(this: mut<Session>, kind: uint32, id: uint32, code: uint32): void {
        this.events.push(new NativeEvent(kind, id, code, [], []));
    }

    next(this: mut<Session>): NativeEvent | null {
        if (!this.events.hasValue()) {
            return null;
        }
        return this.events.take();
    }

    settings(peer: boolean): uint32[] {
        if (peer) {
            return [...this.peer];
        }
        return [...this.local];
    }

    submit(this: mut<Session>, settings: Slice<uint32>): void {
        const frame = submit(settings, this.server, this.peer[4]);
        this.frames.push(move(frame));
        this.pending.push([...settings]);
    }

    ping(this: mut<Session>, bytes: Slice<uint8>): void {
        if (bytes.len() !== 8) {
            throw new Error("ERR_HTTP2_PING_LENGTH: A ping payload must be eight bytes");
        }
        this.frames.push(new Frame(6, 0, 0, [...bytes]));
    }

    private ids(): uint32[] {
        let ids: uint32[] = [];
        for (const entry of this.streams) {
            ids.push(entry.key);
        }
        return move(ids);
    }

    private forget(this: mut<Session>, id: uint32, code: uint32): void {
        const stream = this.streams.remove(id);
        if (stream === null) {
            return;
        }
        if (stream.request === null) {
            this.active -= 1;
        }
        this.event(3, id, code);
    }

    private closeIfDone(this: mut<Session>, id: uint32): void {
        if (
            this.streams.containsKey(id) &&
            this.streams[id].localEnd &&
            this.streams[id].remoteEnd &&
            this.streams[id].request === null
        ) {
            this.forget(id, 0);
        }
    }

    reset(this: mut<Session>, id: uint32, code: uint32): void {
        if (id === 0 || id > maximum) {
            invalid("Invalid reset stream");
        }
        if (!this.streams.containsKey(id) || this.streams[id].request === null) {
            this.frames.push(new Frame(3, 0, id, number(code)));
        }
        this.forget(id, code);
    }

    private stop(this: mut<Session>, code: uint32): void {
        if (this.failed || (code === 0 && this.stopping)) {
            return;
        }
        this.stopping = true;
        while (this.waiting.hasValue()) {
            const id = this.waiting.take();
            this.forget(id, 7);
        }
        if (code !== 0) {
            this.failed = true;
            this.block = null;
            this.writers.clear();
            this.waiting.clear();
        }
        let bytes = number(this.server ? this.admitted : 0);
        put(bytes, code);
        this.frames.push(new Frame(7, 0, 0, move(bytes)));
    }

    goaway(this: mut<Session>): void {
        this.stop(0);
    }

    private remoteGoaway(this: mut<Session>, frame: Frame): void {
        const last = word(frame.data, 0) & maximum;
        this.going = true;
        this.events.push(new NativeEvent(6, last, word(frame.data, 4), [...frame.data.slice(8)], []));
        if (!this.server) {
            for (const id of this.ids()) {
                if (id > last || this.streams[id].request !== null) {
                    this.forget(id, 7);
                }
            }
        }
    }

    private change(this: mut<Session>, local: boolean, key: uint32, value: uint32): void {
        if (key === 0 || key > 6) {
            return;
        }
        if (key === 1) {
            if (local) {
                this.compression.localMaximum(value);
            } else {
                this.compression.peerMaximum(value);
            }
        }
        if (key === 4) {
            const delta = int64(value) - int64(local ? this.local[3] : this.peer[3]);
            for (const id of this.ids()) {
                if (local) {
                    this.streams[id].receive += delta;
                } else {
                    if (this.streams[id].send + delta > int64(maximum)) {
                        this.stop(3);
                        return;
                    }
                    this.streams[id].send += delta;
                }
            }
        }
        if (local) {
            this.local[key - 1] = value;
        } else {
            this.peer[key - 1] = value;
        }
    }

    private receiveSettings(this: mut<Session>, frame: Frame): void {
        if ((frame.flags & 1) !== 0) {
            if (this.sentSettings === 0) {
                this.stop(1);
                return;
            }
            this.sentSettings -= 1;
            const pairs = this.pending.take();
            for (let i: uint32 = 0; i < pairs.len(); i += 2) {
                this.change(true, pairs[i], pairs[i + 1]);
            }
            return;
        }
        for (let i: uint32 = 0; i < frame.data.len(); i += 6) {
            const key = (uint32(frame.data[i]) << 8) | uint32(frame.data[i + 1]);
            const value = word(frame.data, i + 2);
            if (!validSetting(key, value, !this.server)) {
                this.stop(key === 4 ? 3 : 1);
                return;
            }
            this.change(false, key, value);
            if (this.failed) {
                return;
            }
        }
        this.frames.push(new Frame(4, 1, 0, []));
        this.event(4, 0, 0);
    }

    private update(this: mut<Session>, id: uint32, credit: uint32): void {
        if (credit !== 0) {
            this.frames.push(new Frame(8, 0, id, number(credit)));
        }
    }

    consume(this: mut<Session>, id: uint32, count: uint32): void {
        if (!this.streams.containsKey(id)) {
            return;
        }
        this.streams[id].consume(count);
        if (!this.streams[id].remoteEnd) {
            this.update(id, count);
        }
    }

    private window(this: mut<Session>, frame: Frame): void {
        const n = word(frame.data, 0) & maximum;
        const id = frame.id;
        if (id === 0) {
            if (n === 0) {
                this.stop(1);
            } else if (n > maximum - this.send) {
                this.stop(3);
            } else {
                this.send += n;
            }
        } else if (this.streams.containsKey(id)) {
            if (n === 0) {
                this.reset(id, 1);
            } else if (!this.streams[id].increase(n)) {
                this.reset(id, 3);
            }
        }
    }

    private finishRemote(this: mut<Session>, id: uint32): void {
        if (!this.streams[id].complete()) {
            this.reset(id, 1);
            return;
        }
        this.streams[id].remoteEnd = true;
        this.event(2, id, 0);
        this.closeIfDone(id);
    }

    private data(this: mut<Session>, frame: Frame): void {
        const full = frame.data.len();
        if (full > this.receive) {
            this.stop(3);
            return;
        }
        this.receive -= full;
        const id = frame.id;
        if (!this.streams.containsKey(id)) {
            return;
        }
        const start = frame.start();
        const end = full - frame.padding();
        const n = end - start;
        const code = this.streams[id].accept(full, n);
        if (code !== 0) {
            this.reset(id, code);
            return;
        }
        this.update(id, full - n);
        if (n !== 0) {
            this.events.push(new NativeEvent(0, id, 0, [...frame.data.slice(start, end)], []));
        }
        if ((frame.flags & 1) !== 0) {
            this.finishRemote(id);
        }
    }

    private receiveBlock(this: mut<Session>, source: owned<Block>): void {
        let block = move(source);
        const id = block.id;
        const fresh = !this.streams.containsKey(id);
        let fields: string[] | null = null;
        const bound = this.local[5] < this.limit ? this.local[5] : this.limit;
        try {
            fields = this.compression.decode(replace(block.bytes, []), bound);
        } catch {
            this.stop(9);
            return;
        }
        if (fresh) {
            if (!this.server || id <= this.last) {
                this.reset(id, 5);
                return;
            }
            this.last = id;
            if (this.stopping || this.active >= this.local[2]) {
                this.reset(id, 7);
                return;
            }
        } else if (this.streams[id].remoteEnd) {
            this.reset(id, 5);
            return;
        }
        if (fields === null || block.self) {
            this.reset(id, fields === null ? 11 : 1);
            return;
        }
        const trailers = !fresh && this.streams[id].gotHead;
        const head = inspect(fields, this.server, trailers, block.ending);
        if (head === null) {
            this.reset(id, 1);
            return;
        }
        if (fresh) {
            this.streams.set(id, new Stream(id, this.peer[3], this.local[3]));
            this.active += 1;
            this.admitted = id;
        }
        this.streams[id].got(head);
        if (block.ending && !this.streams[id].complete()) {
            this.reset(id, 1);
            return;
        }
        this.events.push(new NativeEvent(1, id, 0, [], move(fields)));
        if (block.ending) {
            this.finishRemote(id);
        }
    }

    private header(this: mut<Session>, frame: Frame): void {
        if (frame.kind === 1) {
            if ((frame.id & 1) === 0 || (!this.server && frame.id > this.admitted)) {
                this.stop(1);
                return;
            }
            this.block = new Block(frame);
        } else {
            if (this.block === null) {
                this.stop(1);
                return;
            }
            for (const b of frame.data) {
                this.block.bytes.push(b);
            }
        }
        if ((frame.flags & 4) !== 0) {
            const complete = replace(this.block, null);
            if (complete !== null) {
                this.receiveBlock(move(complete));
            }
        }
    }

    private packet(this: mut<Session>, frame: Frame): void {
        const error = frame.error();
        if (error !== 0) {
            this.stop(error);
            return;
        }
        if (this.first) {
            if (frame.kind !== 4 || (frame.flags & 1) !== 0) {
                this.stop(1);
                return;
            }
            this.first = false;
        }
        if (this.block !== null && (frame.kind !== 9 || frame.id !== this.block.id)) {
            this.stop(1);
            return;
        }
        const id = frame.id;
        if (
            (frame.kind === 0 || frame.kind === 3 || frame.kind === 8) &&
            id !== 0 &&
            ((id & 1) === 0 || id > (this.server ? this.last : this.admitted))
        ) {
            this.stop(1);
            return;
        }
        if (frame.kind === 0) {
            this.data(frame);
        } else if (frame.kind === 1 || frame.kind === 9) {
            this.header(frame);
        } else if (frame.kind === 2) {
            if (frame.data.len() !== 5) {
                this.reset(id, 6);
            } else if (frame.dependsOnSelf()) {
                this.reset(id, 1);
            }
        } else if (frame.kind === 3) {
            this.forget(id, word(frame.data, 0));
        } else if (frame.kind === 4) {
            this.receiveSettings(frame);
        } else if (frame.kind === 6) {
            if ((frame.flags & 1) === 0) {
                this.frames.push(new Frame(6, 1, 0, [...frame.data]));
            } else {
                this.events.push(new NativeEvent(5, 0, 0, [...frame.data], []));
            }
        } else if (frame.kind === 7) {
            this.remoteGoaway(frame);
        } else if (frame.kind === 8) {
            this.window(frame);
        }
    }

    feed(this: mut<Session>, bytes: Slice<uint8>): void {
        if (this.failed) {
            invalid("Session has failed");
        }
        for (const b of bytes) {
            const frame = this.reader.byte(b, this.local[4]);
            if (this.reader.error !== 0) {
                this.stop(this.reader.error);
                return;
            }
            if (frame !== null) {
                this.packet(frame);
            }
            if (this.failed) {
                return;
            }
        }
        const credit = 65535 - this.receive;
        this.update(0, credit);
        this.receive += credit;
    }

    headers(this: mut<Session>, stream: int32, fields: Slice<string>, ending: boolean, exclusive: boolean): uint32 {
        if (this.failed || stream === 0 || stream < -1) {
            invalid("Invalid stream number");
        }
        const fresh = stream === -1;
        if (fresh && (this.server || this.going || this.stopping || this.last === maximum)) {
            invalid("Cannot open stream");
        }
        const id: uint32 = fresh ? (this.last === 0 ? 1 : this.last + 2) : uint32(stream);
        if (
            !fresh &&
            (!this.streams.containsKey(id) ||
                this.streams[id].request !== null ||
                this.streams[id].localEnd ||
                this.streams[id].ending ||
                this.streams[id].writing())
        ) {
            invalid("Stream is not writable");
        }
        const trailers = !fresh && this.streams[id].sentHead;
        const head = inspect(fields, !this.server, trailers, ending);
        if (head === null) {
            invalid("Invalid header fields");
        }
        if (fresh) {
            this.last = id;
            this.streams.set(id, new Stream(id, this.peer[3], this.local[3]));
            this.streams[id].method = head.method;
            this.streams[id].request = new Request(fields, exclusive);
            this.waiting.push(id);
        } else {
            const block = this.compression.encode(fields);
            split(this.frames, id, block, this.peer[4], ending, exclusive);
        }
        this.streams[id].ending = ending;
        if (!head.informational) {
            this.streams[id].sentHead = true;
        }
        return fresh ? id : 0;
    }

    write(this: mut<Session>, id: uint32, bytes: owned<uint8[]>, ending: boolean): void {
        if (this.failed || !this.streams.containsKey(id)) {
            invalid("Unknown stream");
        }
        this.streams[id].write(move(bytes), ending);
        this.writers.push(id);
    }

    private admit(this: mut<Session>): void {
        while (this.waiting.hasValue() && this.active < this.peer[2]) {
            const id = this.waiting.take();
            if (!this.streams.containsKey(id)) {
                continue;
            }
            if (this.going || this.stopping) {
                this.forget(id, 7);
                continue;
            }
            const request = replace(this.streams[id].request, null);
            if (request === null) {
                continue;
            }
            this.active += 1;
            this.admitted = id;
            const block = this.compression.encode(request.fields);
            const ending = this.streams[id].ending;
            split(this.frames, id, block, this.peer[4], ending, request.exclusive);
            return;
        }
    }

    private payload(this: mut<Session>, out: mut<uint8[]>): boolean {
        let remaining = this.writers.len();
        const limit = this.send < this.peer[4] ? this.send : this.peer[4];
        while (remaining > 0) {
            remaining -= 1;
            const id = this.writers.take();
            if (!this.streams.containsKey(id)) {
                continue;
            }
            if (this.streams[id].request !== null) {
                this.writers.push(id);
                continue;
            }
            const frame = this.streams[id].pull(limit);
            if (this.streams[id].writing()) {
                this.writers.push(id);
            }
            if (frame === null) {
                continue;
            }
            this.send -= frame.data.len();
            frame.write(out);
            if (!this.streams[id].writing()) {
                this.event(10, id, 0);
                this.closeIfDone(id);
            }
            return true;
        }
        return false;
    }

    private sent(this: mut<Session>, frame: Frame): void {
        const id = frame.id;
        if (frame.kind === 1) {
            this.outgoingEnd = (frame.flags & 1) !== 0;
        }
        if ((frame.kind === 1 || frame.kind === 9) && (frame.flags & 4) !== 0 && this.streams.containsKey(id)) {
            this.event(7, id, 0);
            if (this.outgoingEnd) {
                this.streams[id].localEnd = true;
            }
            this.closeIfDone(id);
        } else if (frame.kind === 4 && (frame.flags & 1) === 0) {
            this.sentSettings += 1;
        } else if (frame.kind === 7) {
            const code = word(frame.data, 4);
            this.event(code === 0 ? 9 : 8, 0, code);
        }
    }

    output(this: mut<Session>): uint8[] {
        let out: uint8[] = [];
        if (this.initial) {
            if (!this.pending.hasValue()) {
                invalid("Initial settings required");
            }
            if (!this.server) {
                out = preface.toBytes();
            }
            this.initial = false;
        }
        while (out.len() < 65536) {
            if (!this.frames.hasValue() && !this.failed) {
                this.admit();
            }
            if (this.frames.hasValue()) {
                const frame = this.frames.take();
                frame.write(out);
                this.sent(frame);
            } else if (this.failed || !this.payload(out)) {
                break;
            }
        }
        return move(out);
    }
}
