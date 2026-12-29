import { corrupt } from "./input";

export class Window {
    private bytes: uint8[];
    private readonly mask: uint32;
    private head: uint32;

    constructor(bits: uint32) {
        const size: uint32 = uint32(1) << bits;
        let bytes: uint8[] = [];
        bytes.reserve(size);
        this.bytes = move(bytes);
        this.mask = size - 1;
        this.head = 0;
    }

    available(): uint32 {
        return this.bytes.len();
    }

    put(this: mut<Window>, value: uint8): void {
        if (this.head === this.bytes.len()) {
            this.bytes.push(value);
        } else {
            this.bytes[this.head] = value;
        }
        this.head = (this.head + 1) & this.mask;
    }

    load(this: mut<Window>, dictionary: Slice<uint8>): void {
        const size = this.mask + 1;
        let start: uint32 = dictionary.len() > size ? dictionary.len() - size : 0;
        while (start < dictionary.len()) {
            this.put(dictionary[start]);
            start += 1;
        }
    }

    previous(distance: uint32): uint8 {
        if (distance === 0 || distance > this.available()) {
            corrupt("invalid distance too far back");
        }
        return this.bytes[(this.head + this.mask + 1 - distance) & this.mask];
    }
}

// RFC 1951 section 3.2.5. Length codes are numbered from 257, distances from zero.
export function lengthBits(symbol: uint32): uint32 {
    return symbol < 265 || symbol === 285 ? 0 : ((symbol - 257) >> 2) - 1;
}

export function lengthBase(symbol: uint32): uint32 {
    if (symbol === 285) {
        return 258;
    }
    if (symbol < 265) {
        return symbol - 254;
    }
    return 3 + ((4 + ((symbol - 257) & 3)) << lengthBits(symbol));
}

export function distanceBits(symbol: uint32): uint32 {
    return symbol < 4 ? 0 : (symbol >> 1) - 1;
}

export function distanceBase(symbol: uint32): uint32 {
    if (symbol < 4) {
        return symbol + 1;
    }
    return 1 + ((2 + (symbol & 1)) << distanceBits(symbol));
}
