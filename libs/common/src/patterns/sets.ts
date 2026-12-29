import { Position } from "../text/positions";
import { CharacterClass, Member, Predicate, Range } from "./program";
import { Unicode } from "./unicode";
import { whiteSpace } from "../text/scalars";

export function line(code: uint32): boolean {
    return code === 10 || code === 13 || code === 0x2028 || code === 0x2029;
}

function digit(c: uint32): boolean {
    return c >= char("0").code && c <= char("9").code;
}

export function word(data: Unicode, code: uint32, fold: boolean): boolean {
    const c = fold ? data.canonical(code) : code;
    return (
        digit(c) ||
        c === char("_").code ||
        (c >= char("a").code && c <= char("z").code) ||
        (c >= char("A").code && c <= char("Z").code)
    );
}

function property(data: Unicode, item: Predicate, c: uint32): boolean {
    if (item.name === "d") {
        return digit(c);
    }
    if (item.name === "s") {
        return (c !== 0x85 && whiteSpace(c)) || c === 0xfeff;
    }
    return data.contains(item.offset, c);
}

function includes(data: Unicode, item: Member, c: uint32): boolean {
    switch (item) {
        case is<Range>:
            return c >= item.low && c <= item.high;
        case is<Predicate>:
            return property(data, item, c) !== item.negative;
    }
}

export function accepts(data: Unicode, item: Member, code: uint32, fold: boolean): boolean {
    switch (item) {
        case is<Predicate>:
            // Word and its complement both use the folded character.
            if (item.name === "w") {
                return word(data, code, fold) !== item.negative;
            }
        case is<Range>:
            if (item.low === item.high) {
                return item.low === code || (fold && data.canonical(code) === data.canonical(item.low));
            }
    }
    // In u mode a Unicode property is complemented before closure under folding.
    if (includes(data, item, code)) {
        return true;
    }
    if (!fold) {
        return false;
    }
    const index = data.group(code);
    if (index === null) {
        return false;
    }
    const end = index + 1 + data.groups[index];
    for (let i = index + 1; i < end; i += 1) {
        if (includes(data, item, data.groups[i])) {
            return true;
        }
    }
    return false;
}

export function inClass(data: Unicode, set: CharacterClass, members: Slice<Member>, c: uint32, fold: boolean): boolean {
    for (let i = set.first; i < set.limit; i += 1) {
        if (accepts(data, members[i], c, fold)) {
            return !set.negative;
        }
    }
    return set.negative;
}

export function boundary(data: Unicode, kind: uint32, cursor: Position, multiline: boolean, fold: boolean): boolean {
    const previous = cursor.previous();
    const before = previous === null ? uint32(0x110000) : (previous.code() ?? 0x110000);
    const after = cursor.code() ?? 0x110000;
    if (kind === char("^").code) {
        return previous === null || (multiline && line(before));
    }
    if (kind === char("$").code) {
        return after === 0x110000 || (multiline && line(after));
    }
    const different = word(data, before, fold) !== word(data, after, fold);
    return different === (kind === char("b").code);
}
