import { Input, corrupt } from "../input";
import { Codes } from "../codes";
import { Bits, power } from "./bits";

export class Prefix {
    private readonly codes: Codes;

    constructor(lengths: Slice<uint32>) {
        this.codes = new Codes(lengths, false);
        if (this.codes.symbols.len() === 0) {
            corrupt("Empty Brotli alphabet");
        }
    }

    read(bits: mut<Bits>, input: mut<Input>): uint32 {
        if (this.codes.symbols.len() === 1) {
            return this.codes.symbols[0];
        }
        let relative: uint32 = 0;
        let first: uint32 = 0;
        for (let width: uint32 = 1; width <= this.codes.longest; width += 1) {
            const value = relative + bits.read(input, 1);
            const count = this.codes.counts[width];
            if (value < count) {
                return this.codes.symbols[first + value];
            }
            relative = (value - count) * 2;
            first += count;
        }
        return corrupt("Invalid Brotli prefix");
    }
}

function simple(bits: mut<Bits>, input: mut<Input>, alphabet: uint32): Prefix {
    const count = bits.read(input, 2) + 1;
    let width: uint32 = 0;
    while (power(width) < alphabet) {
        width += 1;
    }
    let lengths: uint32[] = [];
    lengths.resize(alphabet, 0);
    let order: uint32[] = [];
    for (let i: uint32 = 0; i < count; i += 1) {
        const symbol = bits.read(input, width);
        if (symbol >= alphabet || lengths[symbol] !== 0) {
            return corrupt("Invalid simple Brotli symbol");
        }
        order.push(symbol);
        lengths[symbol] = 1;
    }
    if (count === 3) {
        lengths[order[1]] = 2;
        lengths[order[2]] = 2;
    } else if (count === 4) {
        const skew = bits.read(input, 1) !== 0;
        lengths[order[0]] = skew ? 1 : 2;
        lengths[order[1]] = 2;
        lengths[order[2]] = skew ? 3 : 2;
        lengths[order[3]] = skew ? 3 : 2;
    }
    return new Prefix(lengths);
}

function small(bits: mut<Bits>, input: mut<Input>): uint32 {
    const value = bits.read(input, 2);
    if (value === 0) {
        return 0;
    }
    if (value === 1) {
        return 4;
    }
    if (value === 2) {
        return 3;
    }
    if (bits.read(input, 1) === 0) {
        return 2;
    }
    return bits.read(input, 1) === 0 ? 1 : 5;
}

export function lengthSymbol(index: uint32): uint32 {
    const order: uint32[18] = [1, 2, 3, 4, 0, 5, 17, 6, 16, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    return order[index];
}

function alphabetCode(bits: mut<Bits>, input: mut<Input>, skip: uint32): Prefix {
    let lengths: uint32[] = [];
    lengths.resize(18, 0);
    let available: uint32 = 32;
    let used: uint32 = 0;
    let last: uint32 = 0;
    for (let i = skip; i < 18 && available !== 0; i += 1) {
        const width = small(bits, input);
        if (width === 0) {
            continue;
        }
        const space = power(5 - width);
        if (space > available) {
            return corrupt("Invalid Brotli code-length alphabet");
        }
        available -= space;
        used += 1;
        last = lengthSymbol(i);
        lengths[last] = width;
    }
    if (used === 1) {
        lengths[last] = 1;
    } else if (available !== 0) {
        return corrupt("Incomplete Brotli code-length alphabet");
    }
    return new Prefix(lengths);
}

export function prefix(bits: mut<Bits>, input: mut<Input>, alphabet: uint32): Prefix {
    const skip = bits.read(input, 2);
    if (skip === 1) {
        return simple(bits, input, alphabet);
    }
    const code = alphabetCode(bits, input, skip);
    let lengths: uint32[] = [];
    let space: uint32 = 32768;
    let previous: uint32 = 8;
    let repeat: uint32 = 0;
    let last: uint32 = 0;
    while (space > 0) {
        const symbol = code.read(bits, input);
        let width = symbol;
        let count: uint32 = 1;
        if (symbol >= 16) {
            width = symbol === 16 ? previous : 0;
            const extra: uint32 = symbol === 16 ? 2 : 3;
            const prior: uint32 = last === symbol ? repeat : 0;
            repeat = bits.read(input, extra) + 3;
            if (prior !== 0) {
                repeat += (prior - 2) << extra;
            }
            count = repeat - prior;
        } else if (symbol !== 0) {
            previous = symbol;
        }
        if (count > alphabet - lengths.len()) {
            return corrupt("Brotli code lengths exceed alphabet");
        }
        if (width !== 0) {
            const amount = count * power(15 - width);
            if (amount > space) {
                return corrupt("Oversubscribed Brotli alphabet");
            }
            space -= amount;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            lengths.push(width);
        }
        last = symbol;
    }
    return new Prefix(lengths);
}
