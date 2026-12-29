import { Copy } from "lang:capabilities";
import { corrupt } from "../input";
import { high, power, Forward } from "./bits";

export class Cell implements Copy {
    readonly symbol: uint32;
    readonly width: uint32;
    readonly base: uint32;

    constructor(symbol: uint32, width: uint32, base: uint32) {
        this.symbol = symbol;
        this.width = width;
        this.base = base;
    }
}

export class Table {
    readonly log: uint32;
    readonly rows: Cell[];
    readonly used: uint32;

    constructor(log: uint32, counts: Slice<int32>, used: uint32) {
        const size = power(log);
        let symbols: uint32[] = [];
        symbols.resize(size, 0);
        let next: uint32[] = [];
        let limit = size;
        let mass: uint32 = 0;
        let active: uint32 = 0;
        for (let i: uint32 = 0; i < counts.len(); i += 1) {
            const count = counts[i];
            if (count !== 0) {
                active += 1;
            }
            if (count === -1) {
                if (limit === 0) {
                    corrupt("Too many FSE symbols");
                }
                limit -= 1;
                symbols[limit] = i;
                next.push(1);
                mass += 1;
            } else {
                next.push(uint32(count));
                mass += uint32(count);
            }
        }
        if (mass !== size || (log !== 0 && active < 2)) {
            corrupt("Invalid FSE distribution");
        }
        const step = (size >> 1) + (size >> 3) + 3;
        let position: uint32 = 0;
        for (let i: uint32 = 0; i < counts.len(); i += 1) {
            for (let j: int32 = 0; j < counts[i]; j += 1) {
                symbols[position] = i;
                position = (position + step) & (size - 1);
                while (position >= limit) {
                    position = (position + step) & (size - 1);
                }
            }
        }
        if (position !== 0) {
            corrupt("Invalid FSE spread");
        }
        let rows: Cell[] = [];
        rows.reserve(size);
        for (const symbol of symbols) {
            const state = next[symbol];
            next[symbol] += 1;
            const width = log - high(state);
            rows.push(new Cell(symbol, width, (state << width) - size));
        }
        this.log = log;
        this.rows = move(rows);
        this.used = used;
    }
}

export function distribution(bytes: Slice<uint8>, maximum: uint32, logLimit: uint32): Table {
    let bits = new Forward();
    const log = bits.read(bytes, 4) + 5;
    if (log > logLimit) {
        return corrupt("FSE accuracy exceeds limit");
    }
    let left = power(log);
    let counts: int32[] = [];
    while (left !== 0) {
        if (counts.len() > maximum) {
            return corrupt("FSE symbol exceeds limit");
        }
        const width = high(left + 1);
        const small = power(width + 1) - (left + 2);
        let value = bits.read(bytes, width);
        if (value >= small && bits.read(bytes, 1) !== 0) {
            value += power(width) - small;
        }
        const count = int32(value) - 1;
        counts.push(count);
        const mass: uint32 = count === -1 ? 1 : uint32(count);
        if (mass > left) {
            return corrupt("Invalid FSE mass");
        }
        left -= mass;
        if (count === 0) {
            while (true) {
                const skip = bits.read(bytes, 2);
                if (counts.len() + skip > maximum + 1) {
                    return corrupt("FSE zero run exceeds limit");
                }
                for (let i: uint32 = 0; i < skip; i += 1) {
                    counts.push(0);
                }
                if (skip !== 3) {
                    break;
                }
            }
        }
    }
    return new Table(log, counts, bits.used());
}

export function single(symbol: uint32, maximum: uint32): Table {
    if (symbol > maximum) {
        return corrupt("Invalid FSE run symbol");
    }
    let counts: int32[] = [];
    counts.resize(symbol, 0);
    counts.push(1);
    return new Table(0, counts, 1);
}

// Predefined normalized distributions from RFC 8878 §3.1.1.3.2.2.
export function literalTable(): Table {
    const counts: int32[] = [
        4, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 2, 1, 1, 1, 1, 1, -1, -1, -1, -1,
    ];
    return new Table(6, counts, 0);
}

export function matchTable(): Table {
    const counts: int32[] = [
        1, 4, 3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
        1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1,
    ];
    return new Table(6, counts, 0);
}

export function offsetTable(): Table {
    const counts: int32[] = [
        1, 1, 1, 1, 1, 1, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1,
    ];
    return new Table(5, counts, 0);
}
