import { PackedProjection, type PackedPlacement } from "@core/storage/packed";
import type { borrow, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";
import { fieldName, type FieldNames } from "./class.js";

// A larger outer alignment can make some, but not all, fields addressable.
// Rust must see those fields directly on the aligned class.
export function storageWrapper(plan: PackedPlacement, logical: uint32): string | null {
    if (plan.alignment() <= plan.cap) {
        return null;
    }
    const field = plan.field(logical);
    const projection = new PackedProjection(plan.alignment(), field.offset);
    if (projection.aligned(field.natural)) {
        return null;
    }
    return concat("ts0_packed_", concat(decimal(plan.type.position), concat("_", decimal(logical))));
}

export function fieldPath(program: Program, names: FieldNames, type: TypeId, position: uint32): string {
    const name = fieldName(program, names, type, position);
    const plan: borrow<PackedPlacement | null> = program.packed(type);
    return plan === null || storageWrapper(plan, position) === null ? name : concat(name, ".0");
}
