import type { mut } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Program } from "@program/rows/program";
import { hasEntries, kindSet, kindArray, kindList, kindSlice } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { structPath } from "../../layout/class.js";
import { pointer } from "../../layout/loan.js";
import { nullable, onlyArm, tagged, unionPath } from "../../layout/union.js";
import { scalarType } from "../../layout/shape.js";
import { Type } from "../../tree/type.js";

export function valueType(tree: mut<Tree>, program: Program, id: TypeId): Type | null {
    const kind = program.types.kind(id);
    if (tagged(program, id)) {
        const choice = new Type(unionPath(id), null, null, null);
        if (!nullable(program, id)) return choice;
        return new Type("Option", tree.types.add(choice), null, null);
    }
    const arm = onlyArm(program, id);
    if (arm !== null) {
        const payload = valueType(tree, program, arm);
        if (payload === null) return null;
        return new Type("Option", tree.types.add(payload), null, null);
    }
    if (hasEntries(kind)) {
        const key = valueType(tree, program, program.types.argument(id, 0));
        if (key === null) return null;
        const first = tree.types.add(key);
        if (kind.same(kindSet)) return new Type("tsonic_runtime::map::Set", first, null, null);
        const value = valueType(tree, program, program.types.argument(id, 1));
        if (value === null) return null;
        return new Type("tsonic_runtime::map::Map", first, null, tree.types.add(value));
    }
    if (program.rows.fieldsOf(id) !== null) return new Type(structPath(id), null, null, null);
    if (!kind.same(kindList) && !kind.same(kindArray) && !kind.same(kindSlice)) return scalarType(kind);
    const item = valueType(tree, program, program.types.argument(id, 0));
    if (item === null) return null;
    if (kind.same(kindSlice)) return new Type("slice", tree.types.add(item), null, null);
    if (kind.same(kindArray)) {
        const size = program.types.size(program.types.extent(id));
        if (size === null) return null;
        return new Type("", tree.types.add(item), size, null);
    }
    return new Type("Vec", tree.types.add(item), null, null);
}

export function contentType(tree: mut<Tree>, program: Program, id: TypeId, mode: PassingMode, input: boolean): Type | null {
    const type = valueType(tree, program, id);
    if (type === null || !pointer(program, id, mode)) return type;
    if (input) return new Type(mode.mutable() ? "&mut" : "&", tree.types.add(type), null, null);
    return new Type(mode.mutable() ? "*mut" : "*const", tree.types.add(type), null, null);
}
