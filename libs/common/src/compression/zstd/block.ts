import { replace } from "../../ownership";
import { corrupt } from "../input";
import { power, little, Reverse } from "./bits";
import { Table, distribution, single, literalTable, matchTable, offsetTable } from "./fse";
import { LiteralReader } from "./huffman";

export function literalWidth(code: uint32): uint32 {
    if (code < 16) {
        return 0;
    }
    if (code < 20) {
        return 1;
    }
    if (code < 22) {
        return 2;
    }
    if (code < 24) {
        return 3;
    }
    return code === 24 ? 4 : code - 19;
}

export function literalBase(code: uint32): uint32 {
    if (code < 16) {
        return code;
    }
    if (code < 20) {
        return 16 + (code - 16) * 2;
    }
    if (code < 22) {
        return 24 + (code - 20) * 4;
    }
    if (code < 24) {
        return 32 + (code - 22) * 8;
    }
    return code === 24 ? 48 : power(code - 19);
}

export function matchWidth(code: uint32): uint32 {
    if (code < 32) {
        return 0;
    }
    if (code < 36) {
        return 1;
    }
    if (code < 42) {
        return 2 + ((code - 36) >> 1);
    }
    return code === 42 ? 5 : code - 36;
}

export function matchBase(code: uint32): uint32 {
    if (code < 32) {
        return code + 3;
    }
    if (code < 36) {
        return 35 + (code - 32) * 2;
    }
    if (code < 38) {
        return 43 + (code - 36) * 4;
    }
    if (code < 40) {
        return 51 + (code - 38) * 8;
    }
    if (code < 42) {
        return 67 + (code - 40) * 16;
    }
    return code === 42 ? 99 : 3 + power(code - 36);
}

class History {
    private readonly limit: uint32;
    private bytes: uint8[];
    private oldest: uint32;
    private first: uint32;
    private second: uint32;
    private third: uint32;

    constructor(window: uint32) {
        this.limit = window;
        this.bytes = [];
        this.oldest = 0;
        this.first = 1;
        this.second = 4;
        this.third = 8;
    }

    add(this: mut<History>, value: uint8): void {
        if (this.bytes.len() < this.limit) {
            this.bytes.push(value);
        } else {
            this.bytes[this.oldest] = value;
            this.oldest += 1;
            if (this.oldest === this.limit) {
                this.oldest = 0;
            }
        }
    }

    private distance(this: mut<History>, value: uint32, empty: boolean): uint32 {
        if (value <= 3) {
            const repeat = empty ? value + 1 : value;
            if (repeat === 1) {
                return this.first;
            }
            const offset = repeat === 2 ? this.second : repeat === 3 ? this.third : this.first - 1;
            if (repeat !== 2) {
                this.third = this.second;
            }
            this.second = this.first;
            this.first = offset;
        } else {
            this.third = this.second;
            this.second = this.first;
            this.first = value - 3;
        }
        return this.first;
    }

    match(this: mut<History>, output: mut<uint8[]>, value: uint32, empty: boolean, count: uint32): void {
        const distance = this.distance(value, empty);
        if (distance === 0 || distance > this.bytes.len()) {
            corrupt("Invalid Zstandard match offset");
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const end = this.bytes.len() < this.limit ? this.bytes.len() : this.oldest;
            const index = distance <= end ? end - distance : this.bytes.len() - (distance - end);
            const byte = this.bytes[index];
            this.add(byte);
            output.push(byte);
        }
    }
}

class Alphabet {
    private readonly maximum: uint32;
    private table: Table | null;

    constructor(maximum: uint32) {
        this.maximum = maximum;
        this.table = null;
    }

    setup(this: mut<Alphabet>, data: Slice<uint8>, mode: uint32): uint32 {
        if (mode === 3) {
            if (this.table === null) {
                corrupt("Missing prior sequence table");
            }
            return 0;
        }
        if (mode === 0) {
            if (this.maximum === 35) {
                this.table = literalTable();
            } else if (this.maximum === 52) {
                this.table = matchTable();
            } else {
                this.table = offsetTable();
            }
            return 0;
        }
        if (mode === 1) {
            this.table = single(little(data, 0, 1), this.maximum);
            return 1;
        }
        const table = distribution(data, this.maximum, this.maximum === 31 ? 8 : 9);
        const used = table.used;
        this.table = move(table);
        return used;
    }

    current(): borrow<Table, this> {
        if (this.table === null) {
            return corrupt("Missing sequence table");
        }
        return this.table;
    }
}

function literals(history: mut<History>, output: mut<uint8[]>, bytes: Slice<uint8>): void {
    for (const byte of bytes) {
        history.add(byte);
        output.push(byte);
    }
}

function execute(
    history: mut<History>,
    maximum: uint32,
    source: Slice<uint8>,
    count: uint32,
    data: Slice<uint8>,
    lengths: Table,
    offsets: Table,
    matches: Table,
): uint8[] {
    let bits = new Reverse(source);
    let l = bits.read(source, lengths.log);
    let o = bits.read(source, offsets.log);
    let m = bits.read(source, matches.log);
    let output: uint8[] = [];
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        const ll = lengths.rows[l];
        const of = offsets.rows[o];
        const ml = matches.rows[m];
        const value = power(of.symbol) + bits.read(source, of.symbol);
        const length = matchBase(ml.symbol) + bits.read(source, matchWidth(ml.symbol));
        const run = literalBase(ll.symbol) + bits.read(source, literalWidth(ll.symbol));
        if (run > data.len() - next || run + length > maximum - output.len()) {
            return corrupt("Zstandard sequence exceeds block");
        }
        literals(history, output, data.slice(next, next + run));
        next += run;
        history.match(output, value, run === 0, length);
        if (i + 1 < count) {
            l = ll.base + bits.read(source, ll.width);
            m = ml.base + bits.read(source, ml.width);
            o = of.base + bits.read(source, of.width);
        }
    }
    bits.finish();
    if (data.len() - next > maximum - output.len()) {
        return corrupt("Excess Zstandard literals");
    }
    literals(history, output, data.slice(next));
    return move(output);
}

export class Blocks {
    private history: History;
    private literals: LiteralReader;
    private lengths: Alphabet;
    private offsets: Alphabet;
    private matches: Alphabet;
    readonly maximum: uint32;

    constructor(window: uint32) {
        this.history = new History(window);
        this.literals = new LiteralReader();
        this.lengths = new Alphabet(35);
        this.offsets = new Alphabet(31);
        this.matches = new Alphabet(52);
        this.maximum = window > 131072 ? 131072 : window;
    }

    plain(this: mut<Blocks>, bytes: Slice<uint8>): void {
        for (const byte of bytes) {
            this.history.add(byte);
        }
    }

    decode(this: mut<Blocks>, block: Slice<uint8>): uint8[] {
        let decoded = this.literals.read(block, this.maximum);
        const bytes = block.slice(decoded.used);
        const head = little(bytes, 0, 1);
        if (head === 0) {
            if (bytes.len() !== 1) {
                return corrupt("Trailing bytes after literals");
            }
            this.plain(decoded.bytes);
            return replace(decoded.bytes, []);
        }
        let count = head;
        let at: uint32 = 1;
        if (head === 255) {
            count = 0x7f00 + little(bytes, 1, 2);
            at = 3;
        } else if (head >= 128) {
            count = ((head - 128) << 8) + little(bytes, 1, 1);
            at = 2;
        }
        if (count === 0 || count > this.maximum / 3) {
            return corrupt("Invalid sequence count");
        }
        const modes = little(bytes, at, 1);
        if ((modes & 3) !== 0) {
            return corrupt("Reserved sequence mode");
        }
        at += 1;
        at += this.lengths.setup(bytes.slice(at), modes >> 6);
        at += this.offsets.setup(bytes.slice(at), (modes >> 4) & 3);
        at += this.matches.setup(bytes.slice(at), (modes >> 2) & 3);
        return execute(
            this.history,
            this.maximum,
            bytes.slice(at),
            count,
            decoded.bytes,
            this.lengths.current(),
            this.offsets.current(),
            this.matches.current(),
        );
    }
}
