import { IdList } from "@base/identity/list";
import type { BuiltInTarget } from "@core/operations/call";
import { type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { builtUnknown, builtAsNumber, builtAsText, builtAsTruth, builtIsAbsent } from "@types/builtins/operations";
import { kindAbsence, kindBoolean, kindString } from "@types/domains/domains";
import { scalarType } from "../../layout/shape.js";
import { concat } from "../../platform/format.js";
import { Builtin, type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

function operation(program: Program, target: BuiltInTarget): string | null {
    const op = target.operation;
    const kind = program.types.kind(target.type);
    if (op.same(builtUnknown)) {
        if (kind.same(kindAbsence)) {
            return "tsonic_runtime::Unknown::absent";
        }
        if (kind.same(kindBoolean) || kind.same(kindString) || kind.numeric()) {
            return "tsonic_runtime::Unknown::from";
        }
        return "tsonic_runtime::Unknown::handle";
    }
    if (op.same(builtIsAbsent)) {
        return "tsonic_runtime::Unknown::is_absent";
    }
    if (op.same(builtAsTruth)) {
        return "tsonic_runtime::Unknown::truth";
    }
    if (op.same(builtAsText)) {
        return "tsonic_runtime::Unknown::text";
    }
    if (!op.same(builtAsNumber)) {
        return null;
    }
    const type = scalarType(kind);
    if (type === null) {
        return null;
    }
    return concat("tsonic_runtime::Unknown::number::<", concat(type.name, ">"));
}

export function unknownCall(
    tree: mut<Tree>,
    program: Program,
    target: BuiltInTarget,
    inputs: IdList<Expression>,
): Builtin | null {
    const path = operation(program, target);
    if (path === null) {
        return null;
    }
    const empty = target.operation.same(builtUnknown) && program.types.kind(target.type).same(kindAbsence);
    const run = empty ? tree.expressions.run(new IdList<Expression>()) : tree.expressions.run(inputs);
    return new Builtin(path, run, false);
}
