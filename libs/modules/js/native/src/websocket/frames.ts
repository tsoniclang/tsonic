import { replace } from "common:ownership";
import { fromBytes, toBytes } from "common:text";
import { fillRandom } from "common:random";

const messageLimit: uint64 = 134217728;

export function masked(opcode: uint8, data: Slice<uint8>): uint8[] {
    const length = data.len();
    if (opcode >= 8 && length > 125) {
        throw new Error("Invalid WebSocket control frame");
    }
    const extra: uint32 = length <= 125 ? 0 : length <= 65535 ? 2 : 8;
    if (length > 0xffff_ffff - 6 - extra) {
        throw new Error("ERR_OUT_OF_RANGE: WebSocket frame is too large");
    }
    let key: uint8[4] = [0, 0, 0, 0];
    fillRandom(key);
    let bytes: uint8[] = [];
    bytes.reserve(length + 6 + extra);
    bytes.push(128 | opcode);
    if (extra === 0) {
        bytes.push(128 | uint8(length));
    } else {
        bytes.push(extra === 2 ? 254 : 255);
        for (let n = extra; n > 0; n -= 1) {
            bytes.push(uint8((uint64(length) >> ((n - 1) * 8)) & 255));
        }
    }
    for (const byte of key) {
        bytes.push(byte);
    }
    for (let i: uint32 = 0; i < length; i += 1) {
        bytes.push(data[i] ^ key[i & 3]);
    }
    return move(bytes);
}

export function closeBytes(code: int32, reason: string): uint8[] {
    if (code === 1005) {
        return [];
    }
    return [uint8(code >> 8), uint8(code & 255), ...reason.toBytes()];
}

function allowed(code: int32): boolean {
    if (code >= 3000 && code <= 4999) {
        return true;
    }
    return code >= 1000 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006;
}

export class Packet {
    readonly opcode: uint8;
    readonly bytes: uint8[];
    readonly text: string;
    readonly code: int32;

    constructor(opcode: uint8, data: owned<uint8[]>, text: string, code: int32) {
        this.opcode = opcode;
        this.bytes = move(data);
        this.text = text;
        this.code = code;
    }
}

export class Decoder {
    private input: uint8[];
    private offset: uint32;
    private head: uint8[];
    private needed: uint32;
    private remaining: uint32;
    private opcode: uint8;
    private final: boolean;
    private dataKind: uint8;
    private size: uint64;
    private data: uint8[];
    private control: uint8[];
    failure: int32;

    constructor(first: owned<uint8[]>) {
        this.input = move(first);
        this.offset = 0;
        this.head = [];
        this.needed = 2;
        this.remaining = 0;
        this.opcode = 0;
        this.final = false;
        this.dataKind = 0;
        this.size = 0;
        this.data = [];
        this.control = [];
        this.failure = 1002;
    }

    put(this: mut<Decoder>, data: owned<uint8[]>): void {
        this.input = move(data);
        this.offset = 0;
    }

    private header(this: mut<Decoder>): boolean {
        while (this.head.len() < this.needed) {
            if (this.offset === this.input.len()) {
                return false;
            }
            this.head.push(this.input[this.offset]);
            this.offset += 1;
            if (this.head.len() === 2) {
                if ((this.head[0] & 112) !== 0 || (this.head[1] & 128) !== 0) {
                    throw new Error("WebSocket reserved field");
                }
                this.opcode = this.head[0] & 15;
                this.final = (this.head[0] & 128) !== 0;
                if (this.opcode >= 8 && (!this.final || this.head[1] > 125)) {
                    throw new Error("Invalid WebSocket control frame");
                }
                this.needed = this.head[1] === 127 ? 10 : this.head[1] === 126 ? 4 : 2;
            }
        }
        let length: uint64 = uint64(this.head[1]);
        if (this.needed !== 2) {
            if (this.needed === 10 && this.head[2] >= 128) {
                throw new Error("Invalid WebSocket length");
            }
            length = 0;
            for (let i: uint32 = 2; i < this.needed; i += 1) {
                length = length * 256 + uint64(this.head[i]);
            }
            if (length <= 125 || (this.needed === 10 && length <= 65535)) {
                throw new Error("Nonminimal WebSocket length");
            }
        }
        if (this.opcode <= 2) {
            if ((this.opcode === 0) !== (this.dataKind !== 0)) {
                throw new Error("Unexpected WebSocket fragment");
            }
            if (this.opcode !== 0) {
                this.dataKind = this.opcode;
            }
            if (length > messageLimit - this.size) {
                this.failure = 1009;
                throw new Error("WebSocket message exceeds 128 MiB");
            }
            this.size += length;
        } else if (this.opcode < 8 || this.opcode > 10) {
            throw new Error("Unknown WebSocket opcode");
        }
        this.remaining = uint32(length);
        this.needed = 0;
        this.head.clear();
        return true;
    }

    private consume(this: mut<Decoder>): boolean {
        if (this.remaining === 0) {
            return true;
        }
        const available = this.input.len() - this.offset;
        if (available === 0) {
            return false;
        }
        const count = this.remaining < available ? this.remaining : available;
        const end = this.offset + count;
        if (this.opcode >= 8) {
            for (const byte of this.input.slice(this.offset, end)) {
                this.control.push(byte);
            }
        } else if (this.data.len() === 0 && this.offset === 0 && end === this.input.len()) {
            this.data = replace(this.input, []);
            this.remaining -= count;
            return this.remaining === 0;
        } else {
            for (const byte of this.input.slice(this.offset, end)) {
                this.data.push(byte);
            }
        }
        this.offset = end;
        this.remaining -= count;
        return this.remaining === 0;
    }

    private text(this: mut<Decoder>, bytes: Slice<uint8>): string {
        const value = fromBytes(bytes);
        if (value !== null) {
            return value;
        }
        this.failure = 1007;
        throw new Error("Invalid WebSocket UTF-8");
    }

    private close(this: mut<Decoder>): Packet {
        const data = replace(this.control, []);
        if (data.len() === 0) {
            return new Packet(8, [], "", 1005);
        }
        if (data.len() === 1) {
            throw new Error("Missing WebSocket close code");
        }
        const code = int32(data[0]) * 256 + int32(data[1]);
        if (!allowed(code)) {
            throw new Error("Invalid WebSocket close code");
        }
        const reason = this.text(data.slice(2, data.len()));
        return new Packet(8, move(data), reason, code);
    }

    next(this: mut<Decoder>): Packet | null {
        while (true) {
            if (this.needed !== 0 && !this.header()) {
                return null;
            }
            if (!this.consume()) {
                return null;
            }
            this.needed = 2;
            if (this.opcode === 8) {
                return this.close();
            }
            if (this.opcode >= 9) {
                return new Packet(this.opcode, replace(this.control, []), "", 0);
            }
            if (!this.final) {
                continue;
            }
            const kind = this.dataKind;
            this.dataKind = 0;
            this.size = 0;
            const data = replace(this.data, []);
            if (kind === 1) {
                return new Packet(1, [], this.text(data), 0);
            }
            return new Packet(2, move(data), "", 0);
        }
    }
}
