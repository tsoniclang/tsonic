import { Input, corrupt } from "../input";

export function power(width: uint32): uint32 {
    return uint32(1) << width;
}

export class Bits {
    private bytes: uint8[];
    private start: uint32;
    private at: uint32;
    short: boolean;

    constructor() {
        this.bytes = [];
        this.start = 0;
        this.at = 0;
        this.short = false;
    }

    read(this: mut<Bits>, input: mut<Input>, width: uint32): uint32 {
        let value: uint32 = 0;
        let done: uint32 = 0;
        while (done < width) {
            const index = this.at >> 3;
            if (index === this.bytes.len()) {
                if (input.left() === 0) {
                    if (input.final()) {
                        return corrupt("Incomplete Brotli stream");
                    }
                    this.short = true;
                    throw new Error("Brotli field needs input");
                }
                this.bytes.push(input.byte());
            }
            const offset = this.at & 7;
            const count = width - done < 8 - offset ? width - done : 8 - offset;
            const part = (uint32(this.bytes[index]) >> offset) & (power(count) - 1);
            value |= part << done;
            done += count;
            this.at += count;
        }
        return value;
    }

    align(this: mut<Bits>, input: mut<Input>): void {
        const offset = this.at & 7;
        if (offset !== 0 && this.read(input, 8 - offset) !== 0) {
            corrupt("Nonzero Brotli fill bits");
        }
    }

    commit(this: mut<Bits>): void {
        this.start = this.at & 7;
        if (this.start === 0) {
            this.bytes.clear();
        } else {
            const last = this.bytes[this.bytes.len() - 1];
            this.bytes.clear();
            this.bytes.push(last);
        }
        this.at = this.start;
    }

    rewind(this: mut<Bits>): void {
        this.at = this.start;
        this.short = false;
    }
}

export function variants(bits: mut<Bits>, input: mut<Input>): uint32 {
    if (bits.read(input, 1) === 0) {
        return 1;
    }
    const width = bits.read(input, 3);
    return 1 + power(width) + bits.read(input, width);
}
