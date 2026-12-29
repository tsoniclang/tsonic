export class Bytes {
    readonly data: uint8[];
    readonly size: uint32;
    constructor(data: owned<uint8[]>) {
        this.size = data.count;
        this.data = move(data);
    }
    check(at: uint32, length: uint32): void {
        if (at > this.size || length > this.size - at) {
            throw new Error("Truncated metadata");
        }
    }
    byte(at: uint32): uint32 {
        this.check(at, 1);
        return uint32(this.data[at]);
    }
    word(at: uint32): uint32 {
        return this.byte(at) + 256 * this.byte(at + 1);
    }
    long(at: uint32): uint32 {
        return this.word(at) + 65536 * this.word(at + 2);
    }
    text(at: uint32, end: uint32): string {
        let bytes: uint8[] = [];
        for (let i = at; i < end; i += 1) {
            if (this.byte(i) === 0) {
                const result = string.fromBytes(bytes);
                if (result === null) {
                    throw new Error("Invalid UTF-8 in metadata");
                }
                return result;
            }
            bytes.add(this.data[i]);
        }
        throw new Error("Unterminated metadata string");
    }
}

export class Cursor {
    readonly bytes: borrow<Bytes, bytes>;
    at: uint32;
    readonly end: uint32;
    constructor(bytes: Bytes, start: uint32, end: uint32) {
        this.bytes = bytes;
        this.at = start;
        this.end = end;
    }
    take(this: mut<Cursor>): uint32 {
        if (this.at >= this.end) {
            throw new Error("Truncated signature");
        }
        const value = this.bytes.byte(this.at);
        this.at += 1;
        return value;
    }
    number(this: mut<Cursor>): uint32 {
        const b = this.take();
        if (b < 128) {
            return b;
        }
        if (b < 192) {
            return (b - 128) * 256 + this.take();
        }
        if (b >= 224) {
            throw new Error("Invalid compressed integer");
        }
        let value = b - 192;
        for (let n: uint32 = 0; n < 3; n += 1) {
            value = value * 256 + this.take();
        }
        return value;
    }
}
