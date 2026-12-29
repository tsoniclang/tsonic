import { corrupt } from "../input";

export function high(value: uint32): uint32 {
    if (value === 0) {
        return corrupt("Missing high bit");
    }
    let n: uint32 = 0;
    let v = value;
    while (v > 1) {
        n += 1;
        v >>= 1;
    }
    return n;
}

export function power(width: uint32): uint32 {
    return uint32(1) << width;
}

export function little(bytes: Slice<uint8>, start: uint32, count: uint32): uint32 {
    if (start > bytes.len() || count > bytes.len() - start) {
        return corrupt("Short Zstandard field");
    }
    let result: uint32 = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        result |= uint32(bytes[start + i]) << (8 * i);
    }
    return result;
}

function field(bytes: Slice<uint8>, first: uint32, count: uint32): uint32 {
    let at = first;
    let value: uint32 = 0;
    let offset: uint32 = 0;
    while (offset < count) {
        const shift = at & 7;
        const left = count - offset;
        const take = left < 8 - shift ? left : 8 - shift;
        const part = uint32(bytes[at >> 3]) >> shift;
        value |= (part & (power(take) - 1)) << offset;
        offset += take;
        at += take;
    }
    return value;
}

export class Forward {
    private at: uint32;
    constructor() {
        this.at = 0;
    }
    used(): uint32 {
        return (this.at + 7) >> 3;
    }

    read(this: mut<Forward>, source: Slice<uint8>, width: uint32): uint32 {
        if (this.at + width > source.len() * 8) {
            return corrupt("Short FSE distribution");
        }
        const result = field(source, this.at, width);
        this.at += width;
        return result;
    }
}

export class Reverse {
    private remaining: uint32;

    constructor(source: Slice<uint8>) {
        if (source.len() === 0) {
            corrupt("Missing Zstandard entropy stream");
        }
        const end = source.len() - 1;
        this.remaining = end * 8 + high(uint32(source[end]));
    }

    left(): uint32 {
        return this.remaining;
    }

    peek(source: Slice<uint8>, width: uint32): uint32 {
        const take = width > this.remaining ? this.remaining : width;
        return field(source, this.remaining - take, take) << (width - take);
    }

    skip(this: mut<Reverse>, width: uint32): void {
        if (width > this.remaining) {
            corrupt("Short Zstandard entropy stream");
        }
        this.remaining -= width;
    }

    read(this: mut<Reverse>, source: Slice<uint8>, width: uint32): uint32 {
        this.skip(width);
        return field(source, this.remaining, width);
    }

    finish(): void {
        if (this.remaining !== 0) {
            corrupt("Unused entropy bits");
        }
    }
}
