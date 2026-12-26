import { rustUnstable } from "./identifiers.js";
import { has } from "@base/text/scalar-rows";
import type { uint32 } from "@platform/core";
import { startsAt, findUnits, sliceUnits, scalarAt, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import { validPath } from "./links.js";
import type { TypeId } from "@types/rows/type-rows";
import type { ClosureId, InstanceId, ExternalId } from "@core/storage/key";
import { concat, decimal } from "../platform/format.js";

export function functionName(id: InstanceId): string { return concat("f", decimal(id.position)); }

export function externalName(id: ExternalId): string { return concat("external_", decimal(id.position)); }

export function arrowName(id: TypeId): string { return concat("Function_", decimal(id.position)); }
export function arrowPath(id: TypeId): string { return concat("crate::tsonic_types::", arrowName(id)); }
export function closureName(id: ClosureId): string { return concat("closure_", decimal(id.position)); }

// Encode a non-identifier reversibly, including a source spelling that
// already begins with the escape prefix. Rust keywords use raw names.
// Rust compares identifiers in NFC. Escape non-normal scalars, combining
// marks and Hangul composition tails to keep source identities distinct.
function stable(text: string): boolean {
    let offset: uint32 = 0;
    while (offset < unitLength(text)) {
        const c = scalarAt(text, offset);
        if (c === null || (c >= 128 && has(rustUnstable, c))) return false;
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

export function qualified(path: string, name: string): string {
    let result = "";
    let start: uint32 = 0;
    for (;;) {
        const end = findUnits(path, "/", start);
        const limit = end === null ? unitLength(path) : end;
        const suffix = end === null && limit >= start + 3 && startsAt(path, limit - 3, ".ts");
        const part = sliceUnits(path, start, suffix ? limit - 3 : limit);
        if (part !== null) result = concat(result, concat(publicIdentifier(part), "::"));
        if (end === null) return concat(result, publicIdentifier(name));
        start = end + 1;
    }
}
