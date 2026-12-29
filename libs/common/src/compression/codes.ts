import { corrupt, Input } from "./input";

// Canonical order within each width is the original symbol order.
export class Codes {
    readonly counts: uint32[];
    readonly symbols: uint32[];
    readonly longest: uint32;

    constructor(lengths: Slice<uint32>, alphabet: boolean) {
        let counts: uint32[] = [];
        counts.resize(16, 0);
        let maximum: uint32 = 0;
        for (const width of lengths) {
            if (width > 15) {
                corrupt("invalid code width");
            }
            if (width === 0) {
                continue;
            }
            counts[width] += 1;
            if (width > maximum) {
                maximum = width;
            }
        }
        let available: uint32 = 1;
        let symbols: uint32[] = [];
        for (let width: uint32 = 1; width <= maximum; width += 1) {
            available *= 2;
            if (counts[width] > available) {
                corrupt("oversubscribed code set");
            }
            available -= counts[width];
            for (let symbol: uint32 = 0; symbol < lengths.len(); symbol += 1) {
                if (lengths[symbol] === width) {
                    symbols.push(symbol);
                }
            }
        }
        if (available !== 0 && (alphabet || maximum > 1)) {
            corrupt("incomplete code set");
        }
        this.counts = move(counts);
        this.symbols = move(symbols);
        this.longest = maximum;
    }
}

export class SymbolReader {
    private width: uint32;
    private relative: uint32;
    private first: uint32;

    constructor() {
        this.width = 1;
        this.relative = 0;
        this.first = 0;
    }

    read(this: mut<SymbolReader>, input: mut<Input>, codes: Codes): uint32 | null {
        while (this.width <= codes.longest) {
            const bit = input.read(1);
            if (bit === null) {
                return null;
            }
            const value = this.relative + bit;
            const count = codes.counts[this.width];
            if (value < count) {
                const result = codes.symbols[this.first + value];
                this.width = 1;
                this.relative = 0;
                this.first = 0;
                return result;
            }
            this.first += count;
            this.relative = (value - count) << 1;
            this.width += 1;
        }
        corrupt("invalid prefix code");
    }
}

export class Tables {
    readonly literal: Codes;
    readonly distance: Codes;

    constructor(lengths: Slice<uint32>, split: uint32) {
        if (lengths[256] === 0) {
            corrupt("missing end-of-block");
        }
        this.literal = new Codes(lengths.slice(0, split), false);
        this.distance = new Codes(lengths.slice(split), false);
    }
}

export function fixedTables(): Tables {
    let lengths: uint32[] = [];
    lengths.resize(144, 8);
    lengths.resize(256, 9);
    lengths.resize(280, 7);
    lengths.resize(288, 8);
    lengths.resize(320, 5);
    return new Tables(lengths, 288);
}

export class Dynamic {
    private readonly split: uint32;
    private readonly total: uint32;
    private readonly count: uint32;
    private index: uint32;
    private widths: uint32[];
    private codes: Codes | null;
    private reader: SymbolReader;
    private repeat: uint32;
    private lengths: uint32[];

    constructor(header: uint32) {
        const split = (header & 31) + 257;
        if (split > 286) {
            corrupt("too many length codes");
        }
        this.split = split;
        this.total = split + 1 + ((header >> 5) & 31);
        this.count = (header >> 10) + 4;
        this.index = 0;
        let widths: uint32[] = [];
        widths.resize(19, 0);
        this.widths = move(widths);
        this.codes = null;
        this.reader = new SymbolReader();
        this.repeat = 0;
        this.lengths = [];
    }

    private alphabet(this: mut<Dynamic>, input: mut<Input>): boolean {
        const order: uint32[] = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
        while (this.index < this.count) {
            const width = input.read(3);
            if (width === null) {
                return false;
            }
            this.widths[order[this.index]] = width;
            this.index += 1;
        }
        this.codes = new Codes(this.widths, true);
        return true;
    }

    private expand(this: mut<Dynamic>, input: mut<Input>): boolean {
        const kind = this.repeat;
        const extra = input.read(kind === 16 ? 2 : kind === 17 ? 3 : 7);
        if (extra === null) {
            return false;
        }
        const count = this.lengths.len();
        if (kind === 16 && count === 0) {
            corrupt("repeat without previous length");
        }
        const base: uint32 = kind === 18 ? 11 : 3;
        const end = count + extra + base;
        if (end > this.total) {
            corrupt("code repeat exceeds alphabet");
        }
        const width = kind === 16 ? this.lengths[count - 1] : 0;
        this.lengths.resize(end, width);
        this.repeat = 0;
        return true;
    }

    read(this: mut<Dynamic>, input: mut<Input>): Tables | null {
        if (this.codes === null && !this.alphabet(input)) {
            return null;
        }
        while (this.lengths.len() < this.total) {
            if (this.repeat === 0) {
                if (this.codes === null) {
                    corrupt("missing code alphabet");
                }
                const symbol = this.reader.read(input, this.codes);
                if (symbol === null) {
                    return null;
                }
                if (symbol < 16) {
                    this.lengths.push(symbol);
                } else {
                    this.repeat = symbol;
                }
            }
            if (this.repeat !== 0 && !this.expand(input)) {
                return null;
            }
        }
        return new Tables(this.lengths, this.split);
    }
}
