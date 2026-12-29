import { Rc } from "common:rc";
import { Map } from "common:collections";
import { byteCount, compare, find, join, slice } from "common:text";

interface Change {
    next(n: int32): int32;
}

class Mix implements Change {
    seed: int32;
    constructor(seed: int32) {
        this.seed = seed;
    }
    next(n: int32): int32 {
        return ((n * 33) ^ this.seed) & 8191;
    }
}

class Shift implements Change {
    seed: int32;
    constructor(seed: int32) {
        this.seed = seed;
    }
    next(n: int32): int32 {
        return (n * 17 + this.seed) & 8191;
    }
}

function repeat(count: int32, change: Change): int32 {
    let n: int32 = 1;
    for (let i: int32 = 0; i < count; i += 1) {
        n = change.next(n);
    }
    return n;
}

export function methods(count: int32, seed: int32): int32 {
    if ((seed & 1) !== 0) {
        return repeat(count, new Mix(seed));
    }
    return repeat(count, new Shift(seed));
}

function fold(count: int32, change: (n: int32) => int32): int32 {
    let n: int32 = 1;
    for (let i: int32 = 0; i < count; i += 1) {
        n = change(n);
    }
    return n;
}

export function captures(count: int32, seed: int32): int32 {
    const mix = (n: int32): int32 => ((n * 33) ^ seed) & 8191;
    return fold(count, mix);
}

export function joined(count: int32, name: string): uint32 {
    let parts: string[] = [];
    for (let i: int32 = 0; i < count; i += 1) {
        parts.push(name);
    }
    return parts.join(", ").byteCount();
}

export function cuts(count: uint32, name: string): uint32 {
    const lines = ["{" + name + "}", "title: {" + name + " again}!", "{}", "empty"];
    let bytes: uint32 = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        const line: borrow<string> = lines[i & 3];
        const start = line.find("{");
        const end = line.find("}");
        if (start !== null && end !== null) {
            bytes += line.slice(start, end).byteCount();
        }
    }
    return bytes;
}

export function largeCut(count: int32, text: string): uint32 {
    let bytes: uint32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        const start = text.find("{");
        const end = text.find("}");
        if (start !== null && end !== null) {
            bytes += text.slice(start, end).byteCount();
        }
    }
    return bytes;
}

export function compared(count: uint32, name: string): int32 {
    const lines = [name, name + ".", "a name of great length", "after"];
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        sum += lines[i & 3].compare(name);
    }
    return sum;
}

export function spelling(count: int32): uint32 {
    let bytes: uint32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        bytes += `${i}`.byteCount();
    }
    return bytes;
}

type Row = { key: int32; amount: int32 };

export function records(count: int32): int32 {
    let rows: Row[] = [];
    for (let i: int32 = 0; i < count; i += 1) {
        rows.push({ key: i & 31, amount: i & 127 });
    }
    let total: int32 = 0;
    for (const row of rows) {
        if (row.key < 10) {
            total += row.amount;
        }
    }
    return total;
}

export function countedWords(count: uint32, name: string): int32 {
    let keys: string[] = [];
    for (let i: uint32 = 0; i < 1009; i += 1) {
        keys.push(`${name} ${i}`);
    }
    let seen = new Map<string, int32>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const key: borrow<string> = keys[i % 1009];
        seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return seen.get(keys[5]) ?? 0;
}

export function removals(count: int32): int32 {
    let rows = new Map<int32, int32>();
    for (let i: int32 = 0; i < count; i += 1) {
        rows.set(i, i & 127);
    }
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 2) {
        sum += rows.remove(i) ?? 0;
    }
    return sum + int32(rows.len());
}

function arm(i: int32): int32 | boolean {
    return (i & 3) === 0 ? true : i & 15;
}

export function choices(count: int32): int32 {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        const item = arm(i);
        sum += is<int32>(item) ? item : 1;
    }
    return sum;
}

function maybe(i: int32): int32 | null {
    return (i & 3) === 0 ? null : i & 15;
}

export function optional(count: int32): int32 {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        sum += maybe(i) ?? 1;
    }
    return sum;
}

function checked(i: int32): int32 {
    if ((i & 7) === 0) {
        throw new Error("bad");
    }
    return i & 3;
}

export function caught(count: int32): int32 {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        try {
            sum += checked(i);
        } catch (error) {
            sum += int32(error.message.byteCount());
        }
    }
    return sum;
}

function read(item: owned<Rc<int32>>): int32 {
    return item.value;
}

export function owners(count: int32, seed: int32): int32 {
    const items = [new Rc<int32>(seed), new Rc<int32>(seed + 2)];
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        sum += read(items[uint32((sum >> 3) & 1)].clone());
    }
    return sum;
}

export function labelledBreak(count: int32, seed: int32): int32 {
    const items = [new Rc<int32>(seed), new Rc<int32>(seed + 2)];
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        const stop = (i + seed) & 15;
        rows: for (let r: int32 = 0; r < 3; r += 1) {
            const part = items[uint32((sum >> 3) & 1)].clone();
            for (let c: int32 = 0; c < 4; c += 1) {
                sum += (part.value + c) & 15;
                if (r * 4 + c === stop) {
                    break rows;
                }
            }
            sum += r;
        }
    }
    return sum;
}

export function floatText(x: float64): string {
    return `${x}`;
}
