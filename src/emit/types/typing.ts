import type { mut } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Program } from "@program/rows/program";
import { kindList } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { structPath } from "../../layout/class.js";
import { pointer } from "../../layout/loan.js";
import { scalarType } from "../../layout/shape.js";
import { Type } from "../../tree/type.js";

function valueType(tree: mut<Tree>, program: Program, id: TypeId): Type | null {
    const kind = program.types.kind(id);
    if (program.rows.fieldsOf(id) !== null) return new Type(structPath(id), null);
    if (!kind.same(kindList)) return scalarType(kind);
    const item = valueType(tree, program, program.types.argument(id, 0));
    if (item === null) return null;
    return new Type("Vec", tree.types.add(item));
}

export function contentType(tree: mut<Tree>, program: Program, id: TypeId, mode: PassingMode, input: boolean): Type | null {
    const type = valueType(tree, program, id);
    if (type === null || !pointer(program, id, mode)) return type;
    if (input) return new Type(mode.mutable() ? "&mut" : "&", tree.types.add(type));
    return new Type(mode.mutable() ? "*mut" : "*const", tree.types.add(type));
}
