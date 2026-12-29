import { toBytes } from "../text";
import { replace } from "../ownership";
import { Queue } from "../collections/queue";
export const preface: string = "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n";
export const maximum: uint32 = 0x7fffffff;

export function invalid(message: string): never {
    throw new Error("ERR_HTTP2_SESSION_ERROR: " + message);
}

export function word(bytes: Slice<uint8>, offset: uint32): uint32 {
    return (
        (uint32(bytes[offset]) << 24) |
        (uint32(bytes[offset + 1]) << 16) |
        (uint32(bytes[offset + 2]) << 8) |
        uint32(bytes[offset + 3])
    );
}

export function put(bytes: mut<uint8[]>, value: uint32): void {
    bytes.push(uint8(value >> 24));
    bytes.push(uint8(value >> 16));
    bytes.push(uint8(value >> 8));
    bytes.push(uint8(value));
}

export function number(value: uint32): uint8[] {
    let bytes: uint8[] = [];
    put(bytes, value);
    return move(bytes);
}

export class Frame {
    readonly kind: uint8;
    readonly flags: uint8;
    readonly id: uint32;
    readonly data: uint8[];

    constructor(kind: uint8, flags: uint8, id: uint32, data: owned<uint8[]>) {
        this.kind = kind;
        this.flags = flags;
        this.id = id;
        this.data = move(data);
    }

    write(out: mut<uint8[]>): void {
        const count = this.data.len();
        if (count > 0xffffff || this.id > maximum) {
            invalid("Invalid frame size or stream number");
        }
        out.push(uint8(count >> 16));
        out.push(uint8(count >> 8));
        out.push(uint8(count));
        out.push(this.kind);
        out.push(this.flags);
        put(out, this.id);
        for (const b of this.data) {
            out.push(b);
        }
    }

    // Nonzero is an HTTP/2 connection error code.
    error(): uint32 {
        const n = this.data.len();
        if (this.id === 0 && (this.kind <= 3 || this.kind === 5 || this.kind === 9)) {
            return 1;
        }
        if (this.id !== 0 && (this.kind === 4 || this.kind === 6 || this.kind === 7)) {
            return 1;
        }
        if (this.kind === 3 || this.kind === 8) {
            return n === 4 ? 0 : 6;
        }
        if (this.kind === 4 && (n % 6 !== 0 || ((this.flags & 1) !== 0 && n !== 0))) {
            return 6;
        }
        if (this.kind === 5) {
            return 1;
        }
        if (this.kind === 6 && n !== 8) {
            return 6;
        }
        if (this.kind === 7 && n < 8) {
            return 6;
        }
        if (this.kind === 0 || this.kind === 1) {
            if (this.start() > n) {
                return 6;
            }
            if (this.padding() > n - this.start()) {
                return 1;
            }
        }
        return 0;
    }

    start(): uint32 {
        let offset: uint32 = (this.flags & 8) === 0 ? 0 : 1;
        if (this.kind === 1 && (this.flags & 32) !== 0) {
            offset += 5;
        }
        return offset;
    }

    padding(): uint32 {
        return (this.flags & 8) === 0 ? 0 : uint32(this.data[0]);
    }

    dependsOnSelf(): boolean {
        if (this.kind === 2) {
            return (word(this.data, 0) & maximum) === this.id;
        }
        if (this.kind !== 1 || (this.flags & 32) === 0) {
            return false;
        }
        return (word(this.data, this.start() - 5) & maximum) === this.id;
    }
}

export class Reader {
    private readonly expected: uint8[];
    private checked: uint32;
    private bytes: uint8[];
    private size: uint32;
    error: uint32;

    constructor(server: boolean) {
        this.expected = server ? preface.toBytes() : [];
        this.checked = 0;
        this.bytes = [];
        this.size = 9;
        this.error = 0;
    }

    byte(this: mut<Reader>, b: uint8, limit: uint32): Frame | null {
        if (this.checked < this.expected.len()) {
            if (b !== this.expected[this.checked]) {
                this.error = 1;
            }
            this.checked += 1;
            return null;
        }
        this.bytes.push(b);
        if (this.bytes.len() === 9) {
            const length = word(this.bytes, 0) >> 8;
            if (length > limit) {
                this.error = 6;
                return null;
            }
            this.size = 9 + length;
        }
        if (this.bytes.len() < this.size) {
            return null;
        }
        this.size = 9;
        const bytes = replace(this.bytes, []);
        return new Frame(bytes[3], bytes[4], word(bytes, 5) & maximum, [...bytes.slice(9)]);
    }
}

export function validSetting(id: uint32, value: uint32, fromServer: boolean): boolean {
    if (id === 2) {
        return value <= 1 && (!fromServer || value === 0);
    }
    if (id === 4) {
        return value <= maximum;
    }
    if (id === 5) {
        return value >= 16384 && value <= 16777215;
    }
    return id <= 65535;
}

export function settingValues(concurrent: uint32): uint32[] {
    return [4096, 1, concurrent, 65535, 16384, 0xffffffff];
}

export function submit(settings: Slice<uint32>, server: boolean, size: uint32): Frame {
    if (settings.len() % 2 !== 0 || settings.len() / 2 > size / 6) {
        invalid("Incomplete or oversized settings");
    }
    let bytes: uint8[] = [];
    for (let i: uint32 = 0; i < settings.len(); i += 2) {
        const id = settings[i];
        const value = settings[i + 1];
        if (!validSetting(id, value, server)) {
            invalid("Invalid setting");
        }
        bytes.push(uint8(id >> 8));
        bytes.push(uint8(id));
        put(bytes, value);
    }
    return new Frame(4, 0, 0, move(bytes));
}

export function split(
    frames: mut<Queue<Frame>>,
    id: uint32,
    block: Slice<uint8>,
    size: uint32,
    ending: boolean,
    exclusive: boolean,
): void {
    let at: uint32 = 0;
    let first = true;
    while (true) {
        let flags: uint8 = first && ending ? 1 : 0;
        let bytes: uint8[] = [];
        if (first && exclusive) {
            flags |= 32;
            put(bytes, 0x80000000);
            bytes.push(15);
        }
        const space = size - bytes.len();
        const end = block.len() - at <= space ? block.len() : at + space;
        for (const b of block.slice(at, end)) {
            bytes.push(b);
        }
        if (end === block.len()) {
            flags |= 4;
        }
        frames.push(new Frame(first ? 1 : 9, flags, id, move(bytes)));
        if (end === block.len()) {
            return;
        }
        first = false;
        at = end;
    }
}
