import {
    code as textCode,
    next as textNext,
    after as textAfter,
    Position,
    byteCount,
    contains,
    end,
    endsWith,
    find,
    isEmpty,
    join,
    slice,
    split,
    start as textStart,
    startsWith,
} from "common:text";
import { Copy } from "lang:capabilities";

// Glob matching for the POSIX and Windows path syntaxes.

export function matchesGlobFor(path: string, pattern: string, windows: boolean): boolean {
    const target = normalizeGlobText(path, windows, false);
    const expression = normalizeGlobText(pattern, windows, true);
    return matchFrom(target, target.textStart(), expression, expression.textStart(), new Starts(true, true));
}

function normalizeGlobText(text: string, windows: boolean, isPattern: boolean): string {
    const source = windows || isPattern ? text.split("\\").join("/") : text;
    if (!source.contains("//")) {
        return source;
    }
    let parts: string[] = [];
    for (const part of source.split("/")) {
        if (!part.isEmpty()) {
            parts.push(part);
        }
    }
    if (parts.len() === 0) {
        return "/";
    }
    return (source.startsWith("/") ? "/" : "") + parts.join("/") + (source.endsWith("/") ? "/" : "");
}

class Starts implements Copy {
    readonly path: boolean;
    readonly pattern: boolean;

    constructor(path: boolean, pattern: boolean) {
        this.path = path;
        this.pattern = pattern;
    }
}

class Group {
    readonly alternatives: string[];
    readonly rest: string;

    constructor(alternatives: owned<string[]>, rest: owned<string>) {
        this.alternatives = move(alternatives);
        this.rest = rest;
    }
}

function matchFrom(path: string, spIn: Position, pattern: string, ppIn: Position, initial: Starts): boolean {
    let sp = spIn;
    let pp = ppIn;
    let starts = initial;
    while (pp.compare(pattern.end()) !== 0) {
        const code = pattern.textCode(pp) ?? 0;
        if (isExtOperator(code) && nextCodeIs(pattern, pp, char("(").code)) {
            const open = pattern.textNext(pp) ?? pattern.end();
            const close = findGroupClose(pattern, open);
            if (close !== null) {
                const alts = splitTop(pattern, pattern.textNext(open) ?? pattern.end(), close, char("|").code);
                const rest = pattern.slice(pattern.textNext(close) ?? pattern.end(), pattern.end());
                return matchGroup(code, path, sp, new Group(move(alts), rest), starts);
            }
        }
        if (code === char("*").code) {
            return wildcard(path, sp, pattern, pp, starts);
        }
        if (code === char("{").code) {
            const result = brace(path, sp, pattern, pp, starts);
            if (result !== null) {
                return result;
            }
        }
        if (sp.compare(path.end()) === 0) {
            return false;
        }
        const current = path.textCode(sp) ?? 0;
        if (code === char("?").code) {
            if (current === char("/").code || (starts.path && current === char(".").code)) {
                return false;
            }
        } else if (code === char("[").code) {
            const close = bracketClose(pattern, pp);
            if (close !== null) {
                if (current === char("/").code) {
                    return false;
                }
                if (starts.path && current === char(".").code && !bracketHasDot(pattern, pp, close)) {
                    return false;
                }
                if (!bracketMatches(pattern, pp, close, current)) {
                    return false;
                }
                pp = close;
            } else if (current !== code) {
                return false;
            }
        } else if (current !== code) {
            return false;
        }
        sp = path.textNext(sp) ?? path.end();
        pp = pattern.textNext(pp) ?? pattern.end();
        starts = new Starts(code === char("/").code, code === char("/").code);
    }
    return (
        sp.compare(path.end()) === 0 ||
        ((path.textCode(sp) ?? 0) === char("/").code && (path.textNext(sp) ?? path.end()).compare(path.end()) === 0)
    );
}

function wildcard(path: string, sp: Position, pattern: string, pp: Position, starts: Starts): boolean {
    let next = pattern.textNext(pp) ?? pattern.end();
    if (starts.pattern && next.compare(pattern.end()) !== 0 && (pattern.textCode(next) ?? 0) === char("*").code) {
        const after = pattern.textNext(next) ?? pattern.end();
        if (after.compare(pattern.end()) === 0) {
            return matchGlobstar(path, sp, pattern, after, starts.path);
        }
        if ((pattern.textCode(after) ?? 0) === char("/").code) {
            const rest = pattern.textNext(after) ?? pattern.end();
            if (rest.compare(pattern.end()) === 0 && sp.compare(path.end()) !== 0 && !path.endsWith("/")) {
                return false;
            }
            return matchGlobstar(path, sp, pattern, rest, starts.path);
        }
    }
    while (next.compare(pattern.end()) !== 0 && (pattern.textCode(next) ?? 0) === char("*").code) {
        next = pattern.textNext(next) ?? pattern.end();
    }
    return matchStar(path, sp, pattern, next, starts.path);
}

function brace(path: string, sp: Position, pattern: string, pp: Position, starts: Starts): boolean | null {
    const close = findBraceClose(pattern, pp);
    if (close === null) {
        return null;
    }
    const bodyStart = pattern.textNext(pp) ?? pattern.end();
    const options = splitTop(pattern, bodyStart, close, char(",").code);
    const rest = pattern.slice(pattern.textNext(close) ?? pattern.end(), pattern.end());
    if (options.len() > 1) {
        for (const option of options) {
            const combined = option + rest;
            if (matchFrom(path, sp, combined, combined.textStart(), starts)) {
                return true;
            }
        }
        return false;
    }
    const parts = splitDoubleDot(pattern, bodyStart, close);
    return parts.len() >= 2 && validRange(parts) ? matchBraceRange(path, sp, parts, rest) : null;
}

function isExtOperator(code: uint32): boolean {
    return (
        code === char("@").code ||
        code === char("?").code ||
        code === char("*").code ||
        code === char("+").code ||
        code === char("!").code
    );
}

function nextCodeIs(text: string, at: Position, code: uint32): boolean {
    const next = text.textNext(at) ?? text.end();
    return next.compare(text.end()) !== 0 && (text.textCode(next) ?? 0) === code;
}

function matchStar(path: string, sp: Position, pattern: string, nextPat: Position, segStart: boolean): boolean {
    if (segStart && sp.compare(path.end()) !== 0 && (path.textCode(sp) ?? 0) === char(".").code) {
        return false;
    }
    if (segStart && (sp.compare(path.end()) === 0 || (path.textCode(sp) ?? 0) === char("/").code)) {
        return false;
    }
    let cand = sp;
    let candSegStart = segStart;
    while (true) {
        if (matchFrom(path, cand, pattern, nextPat, new Starts(candSegStart, false))) {
            return true;
        }
        if (cand.compare(path.end()) === 0 || (path.textCode(cand) ?? 0) === char("/").code) {
            return false;
        }
        cand = path.textNext(cand) ?? path.end();
        candSegStart = false;
    }
}

function matchGlobstar(path: string, sp: Position, pattern: string, restPos: Position, segStart: boolean): boolean {
    if (matchFrom(path, sp, pattern, restPos, new Starts(segStart, true))) {
        return true;
    }
    let cur = sp;
    while (cur.compare(path.end()) !== 0) {
        if ((path.textCode(cur) ?? 0) === char(".").code) {
            return false;
        }
        let endSeg = cur;
        while (endSeg.compare(path.end()) !== 0 && (path.textCode(endSeg) ?? 0) !== char("/").code) {
            endSeg = path.textNext(endSeg) ?? path.end();
        }
        let next = endSeg;
        if (next.compare(path.end()) !== 0) {
            next = path.textNext(next) ?? path.end();
        }
        if (matchFrom(path, next, pattern, restPos, new Starts(true, true))) {
            return true;
        }
        if (endSeg.compare(path.end()) === 0) {
            break;
        }
        cur = next;
    }
    return false;
}

function findGroupClose(pattern: string, open: Position): Position | null {
    let depth: uint32 = 1;
    let at = pattern.textNext(open) ?? pattern.end();
    let bracket = false;
    while (at.compare(pattern.end()) !== 0) {
        const code = pattern.textCode(at) ?? 0;
        if (bracket) {
            if (code === char("]").code) {
                bracket = false;
            }
        } else if (code === char("[").code) {
            bracket = true;
        } else if (code === char("(").code) {
            depth += 1;
        } else if (code === char(")").code) {
            depth -= 1;
            if (depth === 0) {
                return at;
            }
        }
        at = pattern.textNext(at) ?? pattern.end();
    }
    return null;
}

function findBraceClose(pattern: string, open: Position): Position | null {
    let depth: uint32 = 1;
    let at = pattern.textNext(open) ?? pattern.end();
    while (at.compare(pattern.end()) !== 0) {
        const code = pattern.textCode(at) ?? 0;
        if (code === char("{").code) {
            depth += 1;
        } else if (code === char("}").code) {
            depth -= 1;
            if (depth === 0) {
                return at;
            }
        }
        at = pattern.textNext(at) ?? pattern.end();
    }
    return null;
}

function splitTop(text: string, start: Position, end: Position, sepCode: uint32): string[] {
    let result: string[] = [];
    let partStart = start;
    let at = start;
    let parens: uint32 = 0;
    let braces: uint32 = 0;
    let bracket = false;
    while (at.compare(end) !== 0) {
        const code = text.textCode(at) ?? 0;
        if (bracket) {
            if (code === char("]").code) {
                bracket = false;
            }
        } else if (code === char("[").code) {
            bracket = true;
        } else if (code === char("(").code) {
            parens += 1;
        } else if (code === char(")").code) {
            if (parens > 0) {
                parens -= 1;
            }
        } else if (code === char("{").code) {
            braces += 1;
        } else if (code === char("}").code) {
            if (braces > 0) {
                braces -= 1;
            }
        } else if (code === sepCode && parens === 0 && braces === 0) {
            result.push(text.slice(partStart, at));
            partStart = text.textNext(at) ?? end;
        }
        at = text.textNext(at) ?? end;
    }
    result.push(text.slice(partStart, end));
    return move(result);
}

function matchGroup(op: uint32, path: string, sp: Position, group: Group, starts: Starts): boolean {
    if (op === char("!").code) {
        return matchNegated(path, sp, group, starts);
    }
    const optional = op === char("?").code || op === char("*").code;
    if (optional && matchFrom(path, sp, group.rest, group.rest.textStart(), new Starts(starts.path, false))) {
        return true;
    }
    return scanGroup(path, sp, group, starts, op === char("*").code || op === char("+").code);
}

function scanGroup(path: string, sp: Position, group: Group, starts: Starts, repeat: boolean): boolean {
    let cand = sp;
    let boundary = starts.path;
    while (true) {
        if (matchesAltSlice(path, sp, cand, group, starts)) {
            if (matchFrom(path, cand, group.rest, group.rest.textStart(), new Starts(boundary, false))) {
                return true;
            }
            if (
                repeat &&
                cand.compare(sp) !== 0 &&
                scanGroup(path, cand, group, new Starts(boundary, starts.pattern), true)
            ) {
                return true;
            }
        }
        if (cand.compare(path.end()) === 0) {
            break;
        }
        boundary = (path.textCode(cand) ?? 0) === char("/").code;
        cand = path.textNext(cand) ?? path.end();
    }
    return false;
}

function matchNegated(path: string, sp: Position, group: Group, starts: Starts): boolean {
    if (starts.path && sp.compare(path.end()) !== 0 && (path.textCode(sp) ?? 0) === char(".").code) {
        return false;
    }
    let cand = sp;
    let boundary = starts.path;
    while (true) {
        if (
            !matchesAltSlice(path, sp, cand, group, starts) &&
            matchFrom(path, cand, group.rest, group.rest.textStart(), new Starts(boundary, false))
        ) {
            return true;
        }
        if (cand.compare(path.end()) === 0 || (path.textCode(cand) ?? 0) === char("/").code) {
            break;
        }
        cand = path.textNext(cand) ?? path.end();
        boundary = false;
    }
    return false;
}

function matchesAltSlice(path: string, sp: Position, ep: Position, group: Group, starts: Starts): boolean {
    const piece = path.slice(sp, ep);
    for (const alt of group.alternatives) {
        if (matchFrom(piece, piece.textStart(), alt, alt.textStart(), starts)) {
            return true;
        }
    }
    return false;
}

function bracketClose(pattern: string, open: Position): Position | null {
    let at = pattern.textNext(open) ?? pattern.end();
    if (at.compare(pattern.end()) === 0) {
        return null;
    }
    let first = true;
    const lead = pattern.textCode(at) ?? 0;
    if (lead === char("!").code || lead === char("^").code) {
        at = pattern.textNext(at) ?? pattern.end();
    }
    while (at.compare(pattern.end()) !== 0) {
        const code = pattern.textCode(at) ?? 0;
        if (code === char("[").code && nextCodeIs(pattern, at, char(":").code)) {
            const after = pattern.textAfter(at, "[:");
            if (after !== null) {
                const nameEnd = pattern.find(":]", after);
                if (nameEnd !== null) {
                    first = false;
                    at = pattern.textAfter(nameEnd, ":]") ?? pattern.end();
                    continue;
                }
            }
        }
        if (code === char("]").code && !first) {
            return at;
        }
        first = false;
        at = pattern.textNext(at) ?? pattern.end();
    }
    return null;
}

function bracketHasDot(pattern: string, open: Position, close: Position): boolean {
    return pattern.slice(open, close) === "[.";
}

function classMatches(name: string, code: uint32): boolean {
    const digit = code >= 48 && code <= 57;
    const lower = code >= 97 && code <= 122;
    const upper = code >= 65 && code <= 90;
    const letter = lower || upper;
    if (name === "digit") {
        return digit;
    }
    if (name === "xdigit") {
        return digit || (code >= 65 && code <= 70) || (code >= 97 && code <= 102);
    }
    if (name === "alpha") {
        return letter;
    }
    if (name === "alnum") {
        return letter || digit;
    }
    if (name === "lower") {
        return lower;
    }
    if (name === "upper") {
        return upper;
    }
    if (name === "blank") {
        return code === 32 || code === 9;
    }
    if (name === "space") {
        return code === 32 || (code >= 9 && code <= 13);
    }
    if (name === "cntrl") {
        return code <= 31 || code === 127;
    }
    if (name === "ascii") {
        return code <= 127;
    }
    if (name === "print") {
        return code >= 32 && code <= 126;
    }
    if (name === "graph") {
        return code >= 33 && code <= 126;
    }
    if (name === "punct") {
        return code >= 33 && code <= 126 && !digit && !letter;
    }
    if (name === "word") {
        return letter || digit || code === 95;
    }
    return false;
}

function bracketMatches(pattern: string, open: Position, close: Position, target: uint32): boolean {
    let at = pattern.textNext(open) ?? close;
    let negate = false;
    if (at.compare(close) !== 0) {
        const lead = pattern.textCode(at) ?? 0;
        if (lead === char("!").code || lead === char("^").code) {
            negate = true;
            at = pattern.textNext(at) ?? close;
        }
    }
    let matched = false;
    while (at.compare(close) !== 0) {
        const start = pattern.textAfter(at, "[:");
        if (start !== null) {
            const end = pattern.find(":]", start);
            if (end !== null && end.compare(close) < 0) {
                if (classMatches(pattern.slice(start, end), target)) {
                    matched = true;
                }
                at = pattern.textAfter(end, ":]") ?? close;
                continue;
            }
        }
        const low = pattern.textCode(at) ?? 0;
        const next = pattern.textNext(at) ?? close;
        if (next.compare(close) !== 0 && (pattern.textCode(next) ?? 0) === char("-").code) {
            const highPos = pattern.textNext(next) ?? close;
            if (highPos.compare(close) !== 0) {
                const high = pattern.textCode(highPos) ?? 0;
                if (target >= low && target <= high) {
                    matched = true;
                }
                at = pattern.textNext(highPos) ?? close;
                continue;
            }
        }
        if (target === low) {
            matched = true;
        }
        at = next;
    }
    return negate ? !matched : matched;
}

function splitDoubleDot(text: string, start: Position, end: Position): string[] {
    let result: string[] = [];
    let partStart = start;
    let at = start;
    while (at.compare(end) !== 0) {
        if ((text.textCode(at) ?? 0) === char(".").code) {
            const next = text.textNext(at) ?? end;
            if (next.compare(end) !== 0 && (text.textCode(next) ?? 0) === char(".").code) {
                result.push(text.slice(partStart, at));
                at = text.textNext(next) ?? end;
                partStart = at;
                continue;
            }
        }
        at = text.textNext(at) ?? end;
    }
    result.push(text.slice(partStart, end));
    return move(result);
}

function validRange(parts: string[]): boolean {
    if (parts.len() > 3 || (parts.len() === 3 && integer(parts[2]) === null)) {
        return false;
    }
    return (
        (integer(parts[0]) !== null && integer(parts[1]) !== null) ||
        (letter(parts[0]) !== null && letter(parts[1]) !== null)
    );
}

// Test the number in the input directly. A large sequence takes no extra storage or expansion.
function matchBraceRange(path: string, sp: Position, parts: string[], rest: string): boolean {
    const given: int64 = parts.len() === 3 ? (integer(parts[2]) ?? 1) : 1;
    const step: uint64 = given === 0 ? 1 : magnitude(given);
    const first = letter(parts[0]);
    if (first !== null) {
        const code = path.textCode(sp);
        if (code === null || !inSequence(int64(code), first, letter(parts[1]) ?? first, step)) {
            return false;
        }
        return matchFrom(path, path.textNext(sp) ?? path.end(), rest, rest.textStart(), new Starts(false, false));
    }
    const low = integer(parts[0]) ?? 0;
    const high = integer(parts[1]) ?? 0;
    const left = parts[0].byteCount();
    const right = parts[1].byteCount();
    const padded = isPadded(parts[0]) || isPadded(parts[1]);
    const width: uint32 = padded ? (left > right ? left : right) : 0;
    const negative = path.textAfter(sp, "-") !== null;
    const start = path.textAfter(sp, "-") ?? sp;
    let at = start;
    let value: uint64 = 0;
    let consumed: uint32 = negative ? 1 : 0;
    while (at.compare(path.end()) !== 0) {
        const code = path.textCode(at) ?? 0;
        if (!canAppend(value, code, negative)) {
            break;
        }
        if (!padded && at.compare(start) !== 0 && (path.textCode(start) ?? 0) === 48) {
            break;
        }
        value = value * 10 + uint64(code - 48);
        at = path.textNext(at) ?? path.end();
        consumed += 1;
        if (padded && consumed !== width) {
            continue;
        }
        if (negative && value === 0) {
            continue;
        }
        if (
            inSequence(signed(value, negative), low, high, step) &&
            matchFrom(path, at, rest, rest.textStart(), new Starts(false, false))
        ) {
            return true;
        }
    }
    return false;
}

function magnitude(value: int64): uint64 {
    if (value >= 0) {
        return uint64(value);
    }
    return uint64(-(value + 1)) + 1;
}

function distance(low: int64, high: int64): uint64 {
    if (low < 0 && high >= 0) {
        return magnitude(low) + uint64(high);
    }
    return uint64(high - low);
}

function inSequence(value: int64, first: int64, last: int64, step: uint64): boolean {
    if (first <= last) {
        return value >= first && value <= last && distance(first, value) % step === 0;
    }
    return value <= first && value >= last && distance(value, first) % step === 0;
}

function canAppend(value: uint64, code: uint32, negative: boolean): boolean {
    if (code < 48 || code > 57) {
        return false;
    }
    if (value !== 922337203685477580) {
        return value < 922337203685477580;
    }
    return negative ? code <= 56 : code <= 55;
}

function signed(value: uint64, negative: boolean): int64 {
    if (value === 9223372036854775808) {
        return -9223372036854775808;
    }
    return negative ? -int64(value) : int64(value);
}

function letter(text: string): int64 | null {
    const first = text.textStart();
    if ((text.textNext(first) ?? text.end()).compare(text.end()) !== 0) {
        return null;
    }
    const code = text.textCode(first) ?? 0;
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
        return int64(code);
    }
    return null;
}

function isPadded(text: string): boolean {
    const first = text.textAfter(text.textStart(), "-") ?? text.textStart();
    return (text.textCode(first) ?? 0) === 48 && (text.textNext(first) ?? text.end()).compare(text.end()) !== 0;
}

function integer(text: string): int64 | null {
    const negative = text.startsWith("-");
    let at = text.textAfter(text.textStart(), "-") ?? text.textStart();
    if (at.compare(text.end()) === 0) {
        return null;
    }
    let value: uint64 = 0;
    while (at.compare(text.end()) !== 0) {
        const code = text.textCode(at) ?? 0;
        if (!canAppend(value, code, negative)) {
            return null;
        }
        value = value * 10 + uint64(code - 48);
        at = text.textNext(at) ?? text.end();
    }
    return signed(value, negative);
}
