import { replace } from "../ownership";
import { fromBytes } from "../text";
import { type Endpoint, close } from "platform:io";
import { write } from "../io";
import { receiveHandles, sendHandles } from "platform:worker_threads/native";

const inputOffset: uint32 = 4294967295;

function invalid(): never {
    throw new Error("ERR_INVALID_ARG_VALUE: Invalid worker frame");
}

function add(left: uint32, right: uint32): uint32 {
    if (right > 4294967295 - left) {
        invalid();
    }
    return left + right;
}

function number(out: mut<uint8[]>, value: uint32): void {
    out.push(uint8(value & 255));
    out.push(uint8((value >> 8) & 255));
    out.push(uint8((value >> 16) & 255));
    out.push(uint8(value >> 24));
}

function word(data: Slice<uint8>, start: uint32): uint32 {
    if (add(start, 4) > data.len()) {
        invalid();
    }
    return (
        uint32(data[start]) |
        (uint32(data[start + 1]) << 8) |
        (uint32(data[start + 2]) << 16) |
        (uint32(data[start + 3]) << 24)
    );
}

function append(out: mut<uint8[]>, data: Slice<uint8>): void {
    add(out.len(), data.len());
    for (const b of data) {
        out.push(b);
    }
}

export class Envelope {
    bytes: uint8[];
    rights: Endpoint[];

    constructor() {
        this.bytes = [];
        this.rights = [];
    }
}

export class Pending {
    frame: Envelope;
    sent: uint32;

    constructor(frame: owned<Envelope>) {
        this.frame = move(frame);
        this.sent = 0;
    }

    send(this: mut<Pending>, port: Endpoint): boolean {
        const data = this.frame.bytes.slice(this.sent);
        const n = this.frame.rights.len() === 0 ? write(port, data, null) : sendHandles(port, data, this.frame.rights);
        if (n === null) {
            throw new Error("ERR_MESSAGE_PORT_CLOSED: Broken worker channel");
        }
        if (n > data.len()) {
            invalid();
        }
        if (n === 0) {
            return false;
        }
        this.frame.rights.clear();
        this.sent += n;
        return this.sent === this.frame.bytes.len();
    }
}

// The saved wire includes every unsent range and the first byte owning each set of rights.
export class Wire {
    readonly port: Endpoint;
    input: Envelope;
    output: Pending[];
    head: uint32;

    constructor(port: Endpoint) {
        this.port = port;
        this.input = new Envelope();
        this.output = [];
        this.head = 0;
    }

    enqueue(this: mut<Wire>, message: owned<Envelope>): boolean {
        const first = this.output.len() === this.head;
        if (this.head !== 0 && this.head >= this.output.len() - this.head) {
            let rest: Pending[] = [];
            while (this.output.len() > this.head) {
                rest.push(this.output.remove(this.output.len() - 1));
            }
            this.output.clear();
            while (rest.len() > 0) {
                this.output.push(rest.remove(rest.len() - 1));
            }
            this.head = 0;
        }
        let pending = new Pending(move(message));
        if (first && pending.send(this.port)) {
            return false;
        }
        this.output.push(move(pending));
        return first;
    }

    flush(this: mut<Wire>): boolean {
        while (this.head < this.output.len()) {
            if (!this.output[this.head].send(this.port)) {
                return false;
            }
            this.output[this.head].frame.bytes.clear();
            this.head += 1;
        }
        this.output.clear();
        this.head = 0;
        return true;
    }

    private saveInput(out: mut<Envelope>, offsets: mut<uint32[]>): void {
        out.rights.push(this.port);
        number(out.bytes, this.input.bytes.len());
        append(out.bytes, this.input.bytes);
        for (const right of this.input.rights) {
            out.rights.push(right);
            offsets.push(inputOffset);
        }
    }

    save(out: mut<Envelope>): void {
        let offsets: uint32[] = [];
        this.saveInput(out, offsets);
        let size: uint32 = 0;
        for (let i = this.head; i < this.output.len(); i += 1) {
            for (const right of this.output[i].frame.rights) {
                out.rights.push(right);
                offsets.push(size);
            }
            size = add(size, this.output[i].frame.bytes.len() - this.output[i].sent);
        }
        number(out.bytes, size);
        for (let i = this.head; i < this.output.len(); i += 1) {
            append(out.bytes, this.output[i].frame.bytes.slice(this.output[i].sent));
        }
        number(out.bytes, offsets.len());
        for (const offset of offsets) {
            number(out.bytes, offset);
        }
    }

    private receivePart(this: mut<Wire>, count: uint32): int32 {
        const at = this.input.bytes.len();
        this.input.bytes.resize(add(at, count), 0);
        let size = at;
        try {
            const packet = receiveHandles(this.port, this.input.bytes.slice(at));
            if (packet === null) {
                return 0;
            }
            if (packet.count > count || (packet.handles.len() !== 0 && (at !== 0 || packet.count === 0))) {
                for (const right of packet.handles) {
                    try {
                        close(right);
                    } catch (error) {
                        /* Preserve the invalid frame error. */
                    }
                }
                invalid();
            }
            if (packet.count === 0) {
                if (at !== 0) {
                    invalid();
                }
                return -1;
            }
            for (const right of packet.handles) {
                this.input.rights.push(right);
            }
            size += packet.count;
            return 1;
        } finally {
            this.input.bytes.resize(size, 0);
        }
    }

    receive(this: mut<Wire>): int32 {
        while (true) {
            const need = missing(this.input);
            if (need === 0) {
                return 1;
            }
            const count = need > 65536 ? 65536 : need;
            const status = this.receivePart(count);
            if (status !== 1) {
                return status;
            }
        }
    }
}

export function encode(tag: uint8, payload: Slice<uint8>, transfer: Wire | null): Envelope {
    let frame = new Envelope();
    frame.bytes.push(tag);
    number(frame.bytes, payload.len());
    if (transfer !== null) {
        transfer.save(frame);
    }
    append(frame.bytes, payload);
    return move(frame);
}

function missing(input: Envelope): uint32 {
    const size = input.bytes.len();
    if (size < 5) {
        return 5 - size;
    }
    const tag = input.bytes[0];
    const length = word(input.bytes, 1);
    if (tag > 2 || (tag === 0 && (length !== 0 || input.rights.len() !== 0))) {
        invalid();
    }
    let body: uint32 = 5;
    if (input.rights.len() !== 0) {
        if (size < 9) {
            return 9 - size;
        }
        const out = add(9, word(input.bytes, 5));
        const from = add(out, 4);
        if (size < from) {
            return from - size;
        }
        const table = add(from, word(input.bytes, out));
        const entries = add(table, 4);
        if (size < entries) {
            return entries - size;
        }
        const count = word(input.bytes, table);
        if (count !== input.rights.len() - 1 || count > 1073741823) {
            invalid();
        }
        body = add(entries, count * 4);
    }
    const end = add(body, length);
    if (size > end) {
        invalid();
    }
    return end - size;
}

function saveRange(wire: mut<Wire>, part: mut<Envelope>, bytes: Slice<uint8>): void {
    if (bytes.len() === 0) {
        return;
    }
    append(part.bytes, bytes);
    wire.output.push(new Pending(replace(part, new Envelope())));
}

function restore(frame: Envelope): Wire {
    let wire = new Wire(frame.rights[0]);
    const out = add(9, word(frame.bytes, 5));
    append(wire.input.bytes, frame.bytes.slice(9, out));
    const from = add(out, 4);
    const length = word(frame.bytes, out);
    const table = add(from, length);
    let offset: uint32 = 0;
    let group = new Envelope();
    for (let i: uint32 = 1; i < frame.rights.len(); i += 1) {
        const next = word(frame.bytes, table + i * 4);
        if (next === inputOffset) {
            if (out === 9 || offset !== 0 || group.rights.len() !== 0) {
                invalid();
            }
            wire.input.rights.push(frame.rights[i]);
        } else {
            if (next < offset || next >= length) {
                invalid();
            }
            saveRange(wire, group, frame.bytes.slice(from + offset, from + next));
            offset = next;
            group.rights.push(frame.rights[i]);
        }
    }
    saveRange(wire, group, frame.bytes.slice(from + offset, table));
    if (wire.input.bytes.len() !== 0) {
        missing(wire.input);
    }
    return move(wire);
}

export function payloadCopy(data: string | uint8[] | null): string | uint8[] | null {
    if (data === null) {
        return null;
    }
    if (is<string>(data)) {
        return data;
    }
    let bytes: uint8[] = [];
    bytes.reserve(data.len());
    append(bytes, data);
    return move(bytes);
}

export class Delivery {
    readonly data: string | uint8[] | null;
    transfer: Wire | null;

    constructor(frame: Envelope) {
        if (missing(frame) !== 0) {
            invalid();
        }
        const length = word(frame.bytes, 1);
        const start = frame.bytes.len() - length;
        if (frame.bytes[0] === 0) {
            this.data = null;
        } else if (frame.bytes[0] === 1) {
            const text = fromBytes(frame.bytes.slice(start));
            if (text === null) {
                invalid();
            }
            this.data = text;
        } else {
            let bytes: uint8[] = [];
            append(bytes, frame.bytes.slice(start));
            this.data = move(bytes);
        }
        this.transfer = frame.rights.len() === 0 ? null : restore(frame);
    }
}
