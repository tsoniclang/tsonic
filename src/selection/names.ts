import { rustUnstable, combiningOrder, pairOffsets, pairTails } from "./identifiers.js";
import { has, numberAt, rowOf } from "@base/text/scalar-rows";
import type { uint32 } from "@platform/core";
import { startsAt, findUnits, sliceUnits, scalarAt, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import { validPath } from "./links.js";
import type { TypeId } from "@types/rows/type-rows";
import type { ClosureId, InstanceId, ExternalId } from "@core/storage/key";
import { concat, decimal } from "../platform/format.js";

export function functionName(id: InstanceId): string { return concat("f", decimal(id.position)); }

export function externalName(id: ExternalId): string { return concat("external_", decimal(id.position)); }

export function externalWalk(id: ExternalId): string { return concat(externalName(id), "_walk"); }

export function arrowName(id: TypeId): string { return concat("Function_", decimal(id.position)); }
export function arrowPath(id: TypeId): string { return concat("crate::tsonic_types::", arrowName(id)); }
export function closureName(id: ClosureId): string { return concat("closure_", decimal(id.position)); }

function combining(c: uint32): uint32 {
    const row = rowOf(combiningOrder, 6, c);
    if (row === null || numberAt(combiningOrder, row, 4) !== c) return 0;
    return numberAt(combiningOrder, row + 4, 2);
}

function changes(first: uint32, next: uint32): boolean {
    if (first >= 0x1100 && first <= 0x1112 && next >= 0x1161 && next <= 0x1175) return true;
    if (first >= 0xac00 && first <= 0xd7a3 && (first - 0xac00) % 28 === 0 && next >= 0x11a8 && next <= 0x11c2) return true;
    const row = rowOf(pairOffsets, 10, first);
    if (row === null || numberAt(pairOffsets, row, 4) !== first) return false;
    const start = numberAt(pairOffsets, row + 4, 4);
    const count = numberAt(pairOffsets, row + 8, 2);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (numberAt(pairTails, start + i * 4, 4) === next) return true;
    }
    return false;
}

// Rust compares identifiers in NFC. Only an unblocked composition or
// a change in canonical order requires escaping an already stable scalar.
function stable(text: string): boolean {
    let offset: uint32 = 0;
    let starter: uint32 = 0;
    let last: uint32 = 0;
    while (offset < unitLength(text)) {
        const c = scalarAt(text, offset);
        if (c === null || (c >= 128 && has(rustUnstable, c))) return false;
        const rank: uint32 = c < 128 ? 0 : combining(c);
        if (rank !== 0 && last > rank) return false;
        if (c >= 128 && (last === 0 || last < rank) && changes(starter, c)) return false;
        if (rank === 0) starter = c;
        last = rank;
        offset += unitWidth(c);
    }
    return true;
}

export function publicWord(text: string): string {
    if (text !== "_" && text !== "self" && text !== "Self" && text !== "super" && text !== "crate" &&
        findUnits(text, ":", 0) === null && !startsAt(text, 0, "ts0_") && validPath(text) && stable(text)) return text;
    let result = "ts0_";
    let offset: uint32 = 0;
    while (offset < unitLength(text)) {
        const c = scalarAt(text, offset);
        if (c === null) break;
        result = concat(result, concat(decimal(c), "_"));
        offset += unitWidth(c);
    }
    return result;
}

export function publicIdentifier(text: string): string {
    const word = publicWord(text);
    const keywords = " as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while abstract become box do final gen macro override priv try typeof unsized virtual yield ";
    return findUnits(keywords, concat(" ", concat(word, " ")), 0) === null ? word : concat("r#", word);
}

export function qualified(path: string, identifier: string): string {
    let result = "";
    let start: uint32 = 0;
    for (;;) {
        const end = findUnits(path, "/", start);
        const limit = end === null ? unitLength(path) : end;
        const suffix = end === null && limit >= start + 3 && startsAt(path, limit - 3, ".ts");
        const part = sliceUnits(path, start, suffix ? limit - 3 : limit);
        if (part !== null) result = concat(result, concat(publicIdentifier(part), "::"));
        if (end === null) return concat(result, identifier);
        start = end + 1;
    }
}
