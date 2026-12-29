import { Input, corrupt } from "../input";
import { Bits, power, variants } from "./bits";
import { prefix, Prefix } from "./prefix";

function span(code: Prefix, bits: mut<Bits>, input: mut<Input>): uint32 {
    const bases: uint32[26] = [
        1, 5, 9, 13, 17, 25, 33, 41, 49, 65, 81, 97, 113, 145, 177, 209, 241, 305, 369, 497, 753, 1265, 2289, 4337,
        8433, 16625,
    ];
    const widths: uint32[26] = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 7, 8, 9, 10, 11, 12, 13, 24];
    const symbol = code.read(bits, input);
    return bases[symbol] + bits.read(input, widths[symbol]);
}

class Category {
    readonly count: uint32;
    private readonly types: Prefix | null;
    private readonly spans: Prefix | null;
    private previous: uint32;
    private current: uint32;
    private remaining: uint32;

    constructor(bits: mut<Bits>, input: mut<Input>) {
        this.count = variants(bits, input);
        this.previous = 1;
        this.current = 0;
        if (this.count === 1) {
            this.types = null;
            this.spans = null;
            this.remaining = 0;
        } else {
            this.types = prefix(bits, input, this.count + 2);
            const lengths = prefix(bits, input, 26);
            this.remaining = span(lengths, bits, input);
            this.spans = move(lengths);
        }
    }

    select(this: mut<Category>, bits: mut<Bits>, input: mut<Input>): uint32 {
        if (this.remaining === 0 && this.types !== null && this.spans !== null) {
            const code = this.types.read(bits, input);
            const next = code === 0 ? this.previous : code === 1 ? (this.current + 1) % this.count : code - 2;
            const length = span(this.spans, bits, input);
            this.previous = this.current;
            this.current = next;
            this.remaining = length;
            bits.commit();
        }
        return this.current;
    }

    consume(this: mut<Category>): void {
        if (this.count !== 1) {
            this.remaining -= 1;
        }
    }
}

class Indices {
    count: uint32;
    private rle: uint32;
    private code: Prefix | null;
    private values: uint32[];

    constructor() {
        this.count = 0;
        this.rle = 0;
        this.code = null;
        this.values = [];
    }

    private finish(this: mut<Indices>, inverse: boolean): void {
        let seen: boolean[] = [];
        seen.resize(this.count, false);
        let order: uint32[] = [];
        for (let i: uint32 = 0; i < this.count; i += 1) {
            order.push(i);
        }
        for (let i: uint32 = 0; i < this.values.len(); i += 1) {
            const index = this.values[i];
            if (inverse) {
                const value = order[index];
                for (let j = index; j > 0; j -= 1) {
                    order[j] = order[j - 1];
                }
                order[0] = value;
                this.values[i] = value;
            }
            seen[this.values[i]] = true;
        }
        for (const present of seen) {
            if (!present) {
                corrupt("Unused Brotli context tree");
            }
        }
        this.code = null;
    }

    read(this: mut<Indices>, bits: mut<Bits>, input: mut<Input>, size: uint32): boolean {
        if (this.count === 0) {
            const count = variants(bits, input);
            if (count === 1) {
                this.count = 1;
                return true;
            }
            const rle: uint32 = bits.read(input, 1) === 0 ? 0 : bits.read(input, 4) + 1;
            this.code = prefix(bits, input, count + rle);
            this.rle = rle;
            this.count = count;
            this.values.reserve(size);
            return false;
        }
        if (this.values.len() === size) {
            const inverse = bits.read(input, 1) !== 0;
            this.finish(inverse);
            return true;
        }
        if (this.code === null) {
            return corrupt("Missing Brotli context alphabet");
        }
        const symbol = this.code.read(bits, input);
        if (symbol === 0) {
            this.values.push(0);
        } else if (symbol > this.rle) {
            this.values.push(symbol - this.rle);
        } else {
            const run = power(symbol) + bits.read(input, symbol);
            if (run > size - this.values.len()) {
                return corrupt("Brotli context map overrun");
            }
            for (let i: uint32 = 0; i < run; i += 1) {
                this.values.push(0);
            }
        }
        return false;
    }

    get(index: uint32): uint32 {
        return this.count === 1 ? 0 : this.values[index];
    }
}

export class Layout {
    private groups: Category[];
    private modes: uint32[];
    private literalMap: Indices;
    private distanceMap: Indices;
    private maps: uint32;
    private literals: Prefix[];
    private commands: Prefix[];
    private distances: Prefix[];
    postfix: uint32;
    direct: uint32;

    constructor() {
        this.groups = [];
        this.modes = [];
        this.literalMap = new Indices();
        this.distanceMap = new Indices();
        this.maps = 0;
        this.literals = [];
        this.commands = [];
        this.distances = [];
        this.postfix = 0;
        this.direct = 0;
    }

    prepare(this: mut<Layout>, bits: mut<Bits>, input: mut<Input>): boolean {
        if (this.groups.len() < 3) {
            const group = new Category(bits, input);
            this.groups.push(move(group));
        } else if (this.modes.len() === 0) {
            const postfix = bits.read(input, 2);
            const direct = bits.read(input, 4) << postfix;
            let modes: uint32[] = [];
            for (let i: uint32 = 0; i < this.groups[0].count; i += 1) {
                modes.push(bits.read(input, 2));
            }
            this.postfix = postfix;
            this.direct = direct;
            this.modes = move(modes);
        } else if (this.maps === 0) {
            if (this.literalMap.read(bits, input, 64 * this.groups[0].count)) {
                this.maps = 1;
            }
        } else if (this.maps === 1) {
            if (this.distanceMap.read(bits, input, 4 * this.groups[2].count)) {
                this.maps = 2;
            }
        } else if (this.literals.len() < this.literalMap.count) {
            this.literals.push(prefix(bits, input, 256));
        } else if (this.commands.len() < this.groups[1].count) {
            this.commands.push(prefix(bits, input, 704));
        } else if (this.distances.len() < this.distanceMap.count) {
            this.distances.push(prefix(bits, input, 16 + this.direct + (uint32(48) << this.postfix)));
        } else {
            return true;
        }
        return false;
    }

    category(this: mut<Layout>, kind: uint32, bits: mut<Bits>, input: mut<Input>): uint32 {
        return this.groups[kind].select(bits, input);
    }
    consumed(this: mut<Layout>, kind: uint32): void {
        this.groups[kind].consume();
    }
    mode(index: uint32): uint32 {
        return this.modes[index];
    }
    literal(index: uint32, context: uint32, bits: mut<Bits>, input: mut<Input>): uint8 {
        const code = this.literalMap.get(64 * index + context);
        return uint8(this.literals[code].read(bits, input));
    }
    command(index: uint32, bits: mut<Bits>, input: mut<Input>): uint32 {
        return this.commands[index].read(bits, input);
    }
    distance(index: uint32, context: uint32, bits: mut<Bits>, input: mut<Input>): uint32 {
        const code = this.distanceMap.get(4 * index + context);
        return this.distances[code].read(bits, input);
    }
}
