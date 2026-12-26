import type { uint32 } from "@platform/core";
import { startsAt, findUnits, scalarAt, unitLength } from "@platform/strings";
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
export function publicWord(text: string): string {
    if (text !== "_" && text !== "self" && text !== "Self" && text !== "super" && text !== "crate" &&
        findUnits(text, ":", 0) === null && !startsAt(text, 0, "ts0_") && validPath(text)) return text;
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
