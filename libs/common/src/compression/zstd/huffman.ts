import { corrupt } from "../input";
import { Reverse, high, power, little } from "./bits";
import { distribution } from "./fse";

function expanded(source: Slice<uint8>): uint32[] {
    const table = distribution(source, 11, 6);
    const bytes = source.slice(table.used);
    let bits = new Reverse(bytes);
    let a = bits.read(bytes, table.log);
    let b = bits.read(bytes, table.log);
    let weights: uint32[] = [];
    while (weights.len() < 254) {
        const cell = table.rows[a];
        weights.push(cell.symbol);
        if (cell.width > bits.left()) {
            weights.push(table.rows[b].symbol);
            return move(weights);
        }
        a = b;
        b = cell.base + bits.read(bytes, cell.width);
    }
    return corrupt("Too many Huffman weights");
}

class Tree {
    private readonly symbols: uint8[];
    private readonly widths: uint32[];
    private readonly log: uint32;
    readonly used: uint32;

    constructor(source: Slice<uint8>) {
        if (source.len() === 0) {
            corrupt("Missing Huffman tree");
        }
        const tag = uint32(source[0]);
        const count: uint32 = tag >= 128 ? tag - 127 : 0;
        const used = 1 + (tag >= 128 ? (count + 1) / 2 : tag);
        if (used > source.len()) {
            corrupt("Truncated Huffman weights");
        }
        let weights: uint32[] = [];
        if (tag < 128) {
            weights = expanded(source.slice(1, used));
        } else {
            for (let i: uint32 = 0; i < count; i += 1) {
                const pair = uint32(source[1 + (i >> 1)]);
                weights.push((i & 1) === 0 ? pair >> 4 : pair & 15);
            }
        }
        let total: uint32 = 0;
        for (const weight of weights) {
            if (weight > 11) {
                corrupt("Invalid Huffman weight");
            }
            if (weight > 0) {
                total += power(weight - 1);
            }
        }
        const log = high(total) + 1;
        if (log > 11) {
            corrupt("Huffman tree exceeds 11 bits");
        }
        const missing = power(log) - total;
        if ((missing & (missing - 1)) !== 0) {
            corrupt("Incomplete Huffman tree");
        }
        weights.push(high(missing) + 1);
        let symbols: uint8[] = [];
        let widths: uint32[] = [];
        let longest: uint32 = 0;
        for (let weight: uint32 = 1; weight <= log; weight += 1) {
            for (let i: uint32 = 0; i < weights.len(); i += 1) {
                if (weights[i] !== weight) {
                    continue;
                }
                if (weight === 1) {
                    longest += 1;
                }
                const copies = power(weight - 1);
                for (let j: uint32 = 0; j < copies; j += 1) {
                    symbols.push(uint8(i));
                    widths.push(log + 1 - weight);
                }
            }
        }
        if (longest < 2 || (longest & 1) !== 0 || symbols.len() !== power(log)) {
            corrupt("Invalid Huffman tree");
        }
        this.log = log;
        this.used = used;
        this.symbols = move(symbols);
        this.widths = move(widths);
    }

    decode(bytes: Slice<uint8>, count: uint32, output: mut<uint8[]>): void {
        let bits = new Reverse(bytes);
        for (let i: uint32 = 0; i < count; i += 1) {
            const row = bits.peek(bytes, this.log);
            bits.skip(this.widths[row]);
            output.push(this.symbols[row]);
        }
        bits.finish();
    }
}

function four(tree: Tree, bytes: Slice<uint8>, count: uint32, output: mut<uint8[]>): void {
    const part = (count + 3) / 4;
    if (bytes.len() < 10 || 3 * part > count) {
        corrupt("Invalid four-stream literal section");
    }
    let start: uint32 = 6;
    for (let i: uint32 = 0; i < 3; i += 1) {
        const end = start + little(bytes, i * 2, 2);
        if (end >= bytes.len()) {
            corrupt("Invalid literal jump table");
        }
        tree.decode(bytes.slice(start, end), part, output);
        start = end;
    }
    tree.decode(bytes.slice(start), count - 3 * part, output);
}

export type Literals = { bytes: uint8[]; used: uint32 };

export class LiteralReader {
    private tree: Tree | null;
    constructor() {
        this.tree = null;
    }

    read(this: mut<LiteralReader>, bytes: Slice<uint8>, maximum: uint32): Literals {
        if (bytes.len() === 0) {
            return corrupt("Missing literals");
        }
        const tag = uint32(bytes[0]);
        const kind = tag & 3;
        const form = (tag >> 2) & 3;
        let output: uint8[] = [];
        if (kind < 2) {
            const size: uint32 = form === 1 ? 2 : form === 3 ? 3 : 1;
            const count = little(bytes, 0, size) >> (size === 1 ? 3 : 4);
            const used = size + (kind === 0 ? count : 1);
            if (count > maximum || used > bytes.len()) {
                return corrupt("Invalid literal count");
            }
            if (kind === 1) {
                output.resize(count, bytes[size]);
            } else {
                for (const byte of bytes.slice(size, used)) {
                    output.push(byte);
                }
            }
            return { bytes: move(output), used };
        }
        const header: uint32 = form < 2 ? 3 : form + 2;
        const width: uint32 = form < 2 ? 10 : form === 2 ? 14 : 18;
        const count = (little(bytes, 0, 3) >> 4) & (power(width) - 1);
        const shift = width + 4;
        const offset = shift >> 3;
        const encoded = little(bytes, offset, header - offset) >> (shift & 7);
        const used = header + encoded;
        if (used > bytes.len() || count > maximum) {
            return corrupt("Invalid compressed literal count");
        }
        let start = header;
        if (kind === 2) {
            const tree = new Tree(bytes.slice(header, used));
            start += tree.used;
            this.tree = move(tree);
        }
        if (this.tree === null) {
            return corrupt("Missing prior Huffman tree");
        }
        const streams = bytes.slice(start, used);
        output.reserve(count);
        if (form === 0) {
            this.tree.decode(streams, count, output);
        } else {
            four(this.tree, streams, count, output);
        }
        return { bytes: move(output), used };
    }
}
