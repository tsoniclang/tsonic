import { Input, corrupt } from "../input";
import { Window } from "../window";
import { Bits, power } from "./bits";
import { Layout } from "./layout";
import { Distances, insertCode, copyCode, insertBase, copyBase, insertWidth, copyWidth } from "./commands";
import { lut0, lut1, lut2 } from "./contexts";
import { dictionary } from "./data";
import { word } from "./words";

const header: uint32 = 0;
const meta: uint32 = 1;
const skip: uint32 = 2;
const stored: uint32 = 3;
const trees: uint32 = 4;
const command: uint32 = 5;
const insert: uint32 = 6;
const offset: uint32 = 7;
const copy: uint32 = 8;
const transformed: uint32 = 9;
const end: uint32 = 10;

function windowBits(bits: mut<Bits>, input: mut<Input>): uint32 {
    if (bits.read(input, 1) === 0) {
        return 16;
    }
    const large = bits.read(input, 3);
    if (large !== 0) {
        return 17 + large;
    }
    const small = bits.read(input, 3);
    if (small === 1) {
        return corrupt("Reserved Brotli window size");
    }
    return small === 0 ? 17 : 8 + small;
}

export class BrotliReader {
    private phase: uint32;
    private bits: Bits;
    private history: Window;
    private maximum: uint32;
    private distances: Distances;
    private layout: Layout;
    private last: boolean;
    private remaining: uint32;
    private literals: uint32;
    private length: uint32;
    private implicit: boolean;
    private distance: uint32;
    private words: uint8[];
    private pending: uint8[];
    private index: uint32;
    private readonly first: uint8[];
    private readonly second: uint8[];
    private readonly signed: uint8[];

    constructor() {
        this.phase = header;
        this.bits = new Bits();
        this.history = new Window(0);
        this.maximum = 0;
        this.distances = new Distances();
        this.layout = new Layout();
        this.last = false;
        this.remaining = 0;
        this.literals = 0;
        this.length = 0;
        this.implicit = false;
        this.distance = 0;
        this.words = [];
        this.pending = [];
        this.index = 0;
        this.first = lut0();
        this.second = lut1();
        this.signed = lut2();
    }

    private block(this: mut<BrotliReader>, input: mut<Input>): void {
        const last = this.bits.read(input, 1) !== 0;
        if (last && this.bits.read(input, 1) !== 0) {
            this.phase = end;
            return;
        }
        const nibbles = this.bits.read(input, 2) + 4;
        if (nibbles === 7) {
            if (this.bits.read(input, 1) !== 0) {
                corrupt("Reserved Brotli metadata bit");
            }
            const size = this.bits.read(input, 2);
            const value = this.bits.read(input, size * 8);
            if (size > 1 && value < power((size - 1) * 8)) {
                corrupt("Nonminimal Brotli metadata length");
            }
            this.bits.align(input);
            this.remaining = size === 0 ? 0 : value + 1;
            this.phase = skip;
        } else {
            const value = this.bits.read(input, nibbles * 4);
            if (nibbles > 4 && value < power((nibbles - 1) * 4)) {
                corrupt("Nonminimal Brotli length");
            }
            if (!last && this.bits.read(input, 1) !== 0) {
                this.bits.align(input);
                this.phase = stored;
            } else {
                this.layout = new Layout();
                this.phase = trees;
            }
            this.remaining = value + 1;
        }
        this.last = last;
    }

    private lengths(this: mut<BrotliReader>, input: mut<Input>): void {
        const group = this.layout.category(1, this.bits, input);
        const symbol = this.layout.command(group, this.bits, input);
        const ic = insertCode(symbol);
        const cc = copyCode(symbol);
        const literals = insertBase(ic) + this.bits.read(input, insertWidth(ic));
        const length = copyBase(cc) + this.bits.read(input, copyWidth(cc));
        if (literals > this.remaining) {
            corrupt("Brotli insertion exceeds block");
        }
        this.layout.consumed(1);
        this.literals = literals;
        this.length = length;
        this.implicit = symbol < 128;
        this.phase = literals === 0 ? offset : insert;
    }

    private context(mode: uint32): uint32 {
        const count = this.history.available();
        const a: uint32 = count === 0 ? 0 : uint32(this.history.previous(1));
        if (mode === 0) {
            return a & 63;
        }
        if (mode === 1) {
            return a >> 2;
        }
        const b: uint32 = count < 2 ? 0 : uint32(this.history.previous(2));
        if (mode === 2) {
            return uint32(this.first[a]) | uint32(this.second[b]);
        }
        return (uint32(this.signed[a]) << 3) | uint32(this.signed[b]);
    }

    private reference(this: mut<BrotliReader>, input: mut<Input>): void {
        let code: uint32 = 0;
        if (!this.implicit) {
            const group = this.layout.category(2, this.bits, input);
            const context: uint32 = this.length > 4 ? 3 : this.length - 2;
            code = this.layout.distance(group, context, this.bits, input);
        }
        const distance = this.distances.read(code, this.layout.direct, this.layout.postfix, this.bits, input);
        if (!this.implicit) {
            this.layout.consumed(2);
        }
        const available = this.history.available();
        const limit = available < this.maximum ? available : this.maximum;
        if (distance > limit) {
            if (this.words.len() === 0) {
                this.words = dictionary();
            }
            this.pending = word(this.words, this.length, distance - limit - 1);
            if (this.pending.len() > this.remaining) {
                corrupt("Brotli word exceeds block");
            }
            this.index = 0;
            this.phase = this.pending.len() === 0 ? command : transformed;
        } else {
            if (this.length > this.remaining) {
                corrupt("Brotli copy exceeds block");
            }
            if (code !== 0) {
                this.distances.remember(distance);
            }
            this.distance = distance;
            this.phase = copy;
        }
    }

    private emit(this: mut<BrotliReader>, result: mut<uint8[]>, value: uint8): void {
        this.history.put(value);
        this.remaining -= 1;
        result.push(value);
    }

    private step(this: mut<BrotliReader>, input: mut<Input>, result: mut<uint8[]>): void {
        if (this.phase === header) {
            const width = windowBits(this.bits, input);
            this.maximum = power(width) - 16;
            this.history = new Window(width);
            this.phase = meta;
        } else if (this.phase === meta) {
            this.block(input);
        } else if (this.remaining === 0) {
            this.phase = this.last ? end : meta;
        } else if (this.phase === skip) {
            this.bits.read(input, 8);
            this.remaining -= 1;
        } else if (this.phase === stored) {
            const byte = uint8(this.bits.read(input, 8));
            this.emit(result, byte);
        } else if (this.phase === trees) {
            if (this.layout.prepare(this.bits, input)) {
                this.phase = command;
            }
        } else if (this.phase === command) {
            this.lengths(input);
        } else if (this.phase === insert) {
            const group = this.layout.category(0, this.bits, input);
            const context = this.context(this.layout.mode(group));
            const byte = this.layout.literal(group, context, this.bits, input);
            this.layout.consumed(0);
            this.emit(result, byte);
            this.literals -= 1;
            if (this.literals === 0) {
                this.phase = offset;
            }
        } else if (this.phase === offset) {
            this.reference(input);
        } else if (this.phase === copy) {
            const byte = this.history.previous(this.distance);
            this.emit(result, byte);
            this.length -= 1;
            if (this.length === 0) {
                this.phase = command;
            }
        } else {
            const byte = this.pending[this.index];
            this.emit(result, byte);
            this.index += 1;
            if (this.index === this.pending.len()) {
                this.phase = command;
            }
        }
    }

    pull(this: mut<BrotliReader>, input: mut<Input>, limit: uint32, flush: int32): uint8[] {
        let result: uint8[] = [];
        while (result.len() < limit) {
            try {
                if (this.phase === end) {
                    this.bits.align(input);
                    if (input.left() !== 0) {
                        corrupt("Trailing Brotli bytes");
                    }
                    input.drain(true);
                    break;
                }
                this.step(input, result);
                this.bits.commit();
            } catch (error) {
                if (!this.bits.short) {
                    throw move(error);
                }
                this.bits.rewind();
                input.drain(false);
                break;
            }
        }
        return move(result);
    }
}
