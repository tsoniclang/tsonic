import { lengthBits, lengthBase, distanceBits, distanceBase } from "./window";

export class Writer {
    private bits: uint32;
    private width: uint32;
    private pending: uint8[];
    private offset: uint32;

    constructor() {
        this.bits = 0;
        this.width = 0;
        this.pending = [];
        this.offset = 0;
    }

    drain(this: mut<Writer>, output: mut<uint8[]>, limit: uint32): boolean {
        while (this.offset < this.pending.len()) {
            if (output.len() === limit) {
                return false;
            }
            output.push(this.pending[this.offset]);
            this.offset += 1;
        }
        this.pending.clear();
        this.offset = 0;
        return true;
    }

    put(this: mut<Writer>, value: uint32, width: uint32): void {
        this.bits |= value << this.width;
        this.width += width;
        while (this.width >= 8) {
            this.pending.push(uint8(this.bits & 255));
            this.bits = this.bits >> 8;
            this.width -= 8;
        }
    }

    align(this: mut<Writer>): void {
        if (this.width > 0) {
            this.put(0, 8 - this.width);
        }
    }

    word(this: mut<Writer>, value: uint32, little: boolean): void {
        for (let i: uint32 = 0; i < 4; i += 1) {
            const byte = (value >> (8 * (little ? i : 3 - i))) & 255;
            this.put(byte, 8);
        }
    }

    // Only the partial byte crosses a drained block boundary.
    partial(): Writer {
        let next = new Writer();
        next.put(this.bits, this.width);
        return move(next);
    }

    bitCount(): uint32 {
        return (this.pending.len() - this.offset) * 8 + this.width;
    }

    code(this: mut<Writer>, value: uint32, width: uint32): void {
        let reversed: uint32 = 0;
        for (let i: uint32 = 0; i < width; i += 1) {
            reversed = (reversed << 1) | ((value >> i) & 1);
        }
        this.put(reversed, width);
    }

    literal(this: mut<Writer>, symbol: uint32): void {
        if (symbol < 144) {
            this.code(symbol + 48, 8);
        } else if (symbol < 256) {
            this.code(symbol + 256, 9);
        } else if (symbol < 280) {
            this.code(symbol - 256, 7);
        } else {
            this.code(symbol - 88, 8);
        }
    }

    match(this: mut<Writer>, length: uint32, distance: uint32): void {
        let symbol: uint32 = 257;
        while (symbol < 285 && length >= lengthBase(symbol + 1)) {
            symbol += 1;
        }
        this.literal(symbol);
        this.put(length - lengthBase(symbol), lengthBits(symbol));
        let code: uint32 = 0;
        while (code < 29 && distance >= distanceBase(code + 1)) {
            code += 1;
        }
        this.code(code, 5);
        this.put(distance - distanceBase(code), distanceBits(code));
    }

    stored(this: mut<Writer>, size: uint32, last: boolean): void {
        this.put(last ? 1 : 0, 3);
        this.align();
        this.put(size, 16);
        this.put(65535 - size, 16);
    }
}
