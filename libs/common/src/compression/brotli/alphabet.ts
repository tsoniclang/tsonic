import { Writer } from "../writer";
import { power } from "./bits";
import { lengthSymbol } from "./prefix";

function ranked(frequencies: Slice<uint32>): uint32[] {
    let order: uint32[] = [];
    for (let i: uint32 = 0; i < frequencies.len(); i += 1) {
        if (frequencies[i] === 0) {
            continue;
        }
        let at = order.len();
        order.push(i);
        while (at !== 0 && frequencies[order[at - 1]] < frequencies[i]) {
            order[at] = order[at - 1];
            at -= 1;
        }
        order[at] = i;
    }
    if (order.len() === 0) {
        order.push(0);
    }
    return move(order);
}

function width(count: uint32): uint32 {
    let result: uint32 = 0;
    while (power(result) < count) {
        result += 1;
    }
    return result;
}

export class Alphabet {
    private readonly order: uint32[];
    private readonly widths: uint32[];
    private readonly values: uint32[];

    constructor(frequencies: Slice<uint32>) {
        const order = ranked(frequencies);
        const longest = width(order.len());
        const short = power(longest) - order.len();
        let widths: uint32[] = [];
        widths.resize(frequencies.len(), 0);
        for (let i: uint32 = 0; i < order.len(); i += 1) {
            widths[order[i]] = i < short ? longest - 1 : longest;
        }
        let values: uint32[] = [];
        values.resize(frequencies.len(), 0);
        let low: uint32 = 0;
        let high = short * 2;
        for (let i: uint32 = 0; i < widths.len(); i += 1) {
            if (widths[i] === 0) {
                continue;
            }
            if (widths[i] === longest) {
                values[i] = high;
                high += 1;
            } else {
                values[i] = low;
                low += 1;
            }
        }
        this.values = move(values);
        this.order = move(order);
        this.widths = move(widths);
    }

    write(out: mut<Writer>, symbol: uint32): void {
        out.code(this.values[symbol], this.widths[symbol]);
    }

    // Balanced widths and zero need at most three distinct symbols.
    private lengths(out: mut<Writer>): void {
        let left = this.order.len();
        for (let i: uint32 = 0; i < 18; i += 1) {
            const symbol = lengthSymbol(i);
            if (this.order.len() === 1 && symbol === this.order[0]) {
                out.put(7, 4);
            } else if (this.widths[symbol] === 0) {
                out.put(0, 2);
            } else {
                if (this.widths[symbol] === 1) {
                    out.put(7, 4);
                } else {
                    out.put(3, 3);
                }
                left -= 1;
                if (left === 0) {
                    break;
                }
            }
        }
    }

    describe(out: mut<Writer>): void {
        if (this.order.len() <= 4) {
            out.put(1, 2);
            out.put(this.order.len() - 1, 2);
            const bits = width(this.widths.len());
            for (const symbol of this.order) {
                out.put(symbol, bits);
            }
            if (this.order.len() === 4) {
                out.put(0, 1);
            }
            return;
        }
        out.put(0, 2);
        let size = this.widths.len();
        while (this.widths[size - 1] === 0) {
            size -= 1;
        }
        let histogram: uint32[] = [];
        histogram.resize(18, 0);
        for (let i: uint32 = 0; i < size; i += 1) {
            histogram[this.widths[i]] += 1;
        }
        const code = new Alphabet(histogram);
        code.lengths(out);
        for (let i: uint32 = 0; i < size; i += 1) {
            code.write(out, this.widths[i]);
        }
    }
}
