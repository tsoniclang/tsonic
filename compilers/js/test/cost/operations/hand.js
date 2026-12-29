import { Buffer } from "node:buffer";

class Mix {
    constructor(seed) {
        this.seed = seed;
    }
    next(n) {
        return ((n * 33) ^ this.seed) & 8191;
    }
}

class Shift {
    constructor(seed) {
        this.seed = seed;
    }
    next(n) {
        return (n * 17 + this.seed) & 8191;
    }
}

function repeat(count, change) {
    let n = 1;
    for (let i = 0; i < count; i++) {
        n = change.next(n);
    }
    return n;
}

export function methods(count, seed) {
    return repeat(count, seed & 1 ? new Mix(seed) : new Shift(seed));
}

function fold(count, change) {
    let n = 1;
    for (let i = 0; i < count; i++) {
        n = change(n);
    }
    return n;
}

export function captures(count, seed) {
    return fold(count, n => ((n * 33) ^ seed) & 8191);
}

export function joined(count, name) {
    const parts = [];
    for (let i = 0; i < count; i++) {
        parts.push(name);
    }
    return Buffer.byteLength(parts.join(", "));
}

function at(rows, index) {
    if (index >= rows.length) {
        throw new RangeError("list index");
    }
    return rows[index];
}

function find(text, token) {
    const offset = text.indexOf(token);
    return offset === -1 ? null : { text, offset };
}

function between(text) {
    const start = find(text, "{"),
        end = find(text, "}");
    if (start === null || end === null) {
        return 0;
    }
    if (start.text !== text || end.text !== text || start.offset > end.offset) {
        throw new RangeError("slice positions");
    }
    return Buffer.byteLength(text.slice(start.offset, end.offset));
}

export function cuts(count, name) {
    const lines = ["{" + name + "}", "title: {" + name + " again}!", "{}", "empty"];
    let bytes = 0;
    for (let i = 0; i < count; i++) {
        bytes = (bytes + between(at(lines, i & 3))) >>> 0;
    }
    return bytes;
}

export function largeCut(count, text) {
    let bytes = 0;
    for (let i = 0; i < count; i++) {
        bytes = (bytes + between(text)) >>> 0;
    }
    return bytes;
}

function compare(a, b) {
    if (a === b) {
        return 0;
    }
    for (let i = 0; i < a.length && i < b.length;) {
        const l = a.codePointAt(i),
            r = b.codePointAt(i);
        if (l !== r) {
            return l < r ? -1 : 1;
        }
        i += l > 0xffff ? 2 : 1;
    }
    return a.length < b.length ? -1 : 1;
}

export function compared(count, name) {
    const lines = [name, name + ".", "a name of great length", "after"];
    let sum = 0;
    for (let i = 0; i < count; i++) {
        sum = (sum + compare(at(lines, i & 3), name)) | 0;
    }
    return sum;
}

export function spelling(count) {
    let bytes = 0;
    for (let i = 0; i < count; i++) {
        bytes = (bytes + Buffer.byteLength(`${i}`)) >>> 0;
    }
    return bytes;
}

export function records(count) {
    const rows = [];
    for (let i = 0; i < count; i++) {
        rows.push({ key: i & 31, amount: i & 127 });
    }
    let total = 0;
    for (const row of rows) {
        if (row.key < 10) {
            total = (total + row.amount) | 0;
        }
    }
    return total;
}

export function countedWords(count, name) {
    const keys = [];
    for (let i = 0; i < 1009; i++) {
        keys.push(`${name} ${i}`);
    }
    const seen = new Map();
    for (let i = 0; i < count; i++) {
        const key = at(keys, i % 1009);
        seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return seen.get(at(keys, 5)) ?? 0;
}

export function removals(count) {
    const rows = new Map();
    for (let i = 0; i < count; i++) {
        rows.set(i, i & 127);
    }
    let sum = 0;
    for (let i = 0; i < count; i += 2) {
        sum = (sum + (rows.get(i) ?? 0)) | 0;
        rows.delete(i);
    }
    return (sum + rows.size) | 0;
}

function arm(i) {
    return (i & 3) === 0 ? true : i & 15;
}

export function choices(count) {
    let sum = 0;
    for (let i = 0; i < count; i++) {
        const item = arm(i);
        sum = (sum + (typeof item === "number" ? item : 1)) | 0;
    }
    return sum;
}

function maybe(i) {
    return (i & 3) === 0 ? null : i & 15;
}

export function optional(count) {
    let sum = 0;
    for (let i = 0; i < count; i++) {
        sum = (sum + (maybe(i) ?? 1)) | 0;
    }
    return sum;
}

function checked(i) {
    if ((i & 7) === 0) {
        throw new Error("bad");
    }
    return i & 3;
}

export function caught(count) {
    let sum = 0;
    for (let i = 0; i < count; i++) {
        try {
            sum = (sum + checked(i)) | 0;
        } catch (error) {
            sum = (sum + Buffer.byteLength(error.message)) | 0;
        }
    }
    return sum;
}

function release(item) {
    if (--item.owners === 0) {
        item.value = undefined;
    }
}

function read(item) {
    const result = item.value;
    release(item);
    return result;
}

export function owners(count, seed) {
    const items = [
        { value: seed, owners: 1 },
        { value: (seed + 2) | 0, owners: 1 },
    ];
    let sum = 0;
    for (let i = 0; i < count; i++) {
        const item = at(items, (sum >> 3) & 1);
        item.owners++;
        sum = (sum + read(item)) | 0;
    }
    for (const item of items) {
        release(item);
    }
    return sum;
}

function rawBetween(text) {
    const start = text.indexOf("{"),
        end = text.indexOf("}");
    if (start === -1 || end === -1) {
        return 0;
    }
    return Buffer.byteLength(text.slice(start, end));
}

function rawCuts(count, name) {
    const lines = ["{" + name + "}", "title: {" + name + " again}!", "{}", "empty"];
    let bytes = 0;
    for (let i = 0; i < count; i++) {
        bytes = (bytes + rawBetween(lines[i & 3])) >>> 0;
    }
    return bytes;
}

function rawLargeCut(count, text) {
    let bytes = 0;
    for (let i = 0; i < count; i++) {
        bytes = (bytes + rawBetween(text)) >>> 0;
    }
    return bytes;
}

function rawCompared(count, name) {
    const lines = [name, name + ".", "a name of great length", "after"];
    let sum = 0;
    for (let i = 0; i < count; i++) {
        sum = (sum + compare(lines[i & 3], name)) | 0;
    }
    return sum;
}

function rawCountedWords(count, name) {
    const keys = [];
    for (let i = 0; i < 1009; i++) {
        keys.push(`${name} ${i}`);
    }
    const seen = new Map();
    for (let i = 0; i < count; i++) {
        const key = keys[i % 1009];
        seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return seen.get(keys[5]) ?? 0;
}

function rawRead(item) {
    return item.value;
}

function rawOwners(count, seed) {
    const items = [{ value: seed }, { value: (seed + 2) | 0 }];
    let sum = 0;
    for (let i = 0; i < count; i++) {
        sum = (sum + rawRead(items[(sum >> 3) & 1])) | 0;
    }
    return sum;
}

export const raw = {
    cuts: rawCuts,
    largeCut: rawLargeCut,
    compared: rawCompared,
    countedWords: rawCountedWords,
    owners: rawOwners,
};
