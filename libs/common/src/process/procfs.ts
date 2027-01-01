import {
    after as textAfter,
    contains,
    findLast,
    isEmpty,
    parseFloat64,
    replaceAll,
    slice,
    split,
    start as textStart,
    startsWith,
    trim,
} from "../text";
import { parseInt64 } from "../numbers/integer";

function malformed(): never {
    throw new Error("Invalid kernel observation");
}

export function fields(text: string): string[] {
    let result: string[] = [];
    for (const word of text.replaceAll("\t", " ").trim().split(" ")) {
        if (!word.isEmpty()) {
            result.push(word);
        }
    }
    return move(result);
}

export function natural(text: string): int64 {
    if (text.startsWith("-") || text.startsWith("+")) {
        malformed();
    }
    const value = parseInt64(text);
    if (value === null || value < 0) {
        malformed();
    }
    return value;
}

export function decimal(text: string): float64 {
    let point = false;
    let digits = false;
    for (const code of text) {
        if (code.code === 46 && digits && !point) {
            point = true;
            digits = false;
        } else {
            if (code.code < 48 || code.code > 57) {
                malformed();
            }
            digits = true;
        }
    }
    if (!digits) {
        malformed();
    }
    const value = parseFloat64(text);
    if (value === null || !(value >= 0.0 && value < 1.0 / 0.0)) {
        malformed();
    }
    return value;
}

export function loads(text: string): float64[] {
    const words = fields(text);
    if (words.len() < 3) {
        malformed();
    }
    return [decimal(words[0]), decimal(words[1]), decimal(words[2])];
}

export function uptime(text: string): float64 {
    const words = fields(text);
    if (words.len() === 0) {
        malformed();
    }
    return decimal(words[0]);
}

export function age(stat: string, elapsed: float64, ticks: int64): float64 {
    const end = stat.findLast(")");
    if (end === null || ticks <= 0) {
        malformed();
    }
    const after = stat.textAfter(end, ") ");
    if (after === null || !stat.slice(stat.textStart(), end).contains("(")) {
        malformed();
    }
    // Word zero after the command is field 3. The start time is field 22.
    const words = fields(stat.slice(after));
    if (words.len() <= 19) {
        malformed();
    }
    const start = float64(natural(words[19])) / float64(ticks);
    return elapsed < start ? 0.0 : elapsed - start;
}

function bytes(count: int64, size: int64): int64 {
    if (size <= 0 || count > 9223372036854775807 / size) {
        malformed();
    }
    return count * size;
}

export function pages(statm: string, pageSize: int64, resident: boolean): int64 {
    const words = fields(statm);
    if (words.len() < 2) {
        malformed();
    }
    return bytes(natural(words[resident ? 1 : 0]), pageSize);
}

function kib(line: string): int64 {
    const words = fields(line);
    if (words.len() !== 3 || words[2] !== "kB") {
        malformed();
    }
    return bytes(natural(words[1]), 1024);
}

export function memory(text: string, total: boolean): int64 {
    let found: int64 | null = null;
    let fallback: string | null = null;
    for (const line of text.split("\n")) {
        if (line.startsWith(total ? "MemTotal:" : "MemAvailable:")) {
            if (found !== null) {
                malformed();
            }
            found = kib(line);
        } else if (!total && line.startsWith("MemFree:")) {
            fallback = line;
        }
    }
    if (found !== null) {
        return found;
    }
    if (fallback !== null) {
        return kib(fallback);
    }
    return malformed();
}
