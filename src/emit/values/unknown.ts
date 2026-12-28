import type { BuiltInTarget, Call } from "@core/operations/call";
import { Error, type mut } from "@platform/core";
import { kindAbsence, kindBoolean, kindString, numeric } from "@types/domains/domains";
import { builtAsNumber, builtAsText, builtAsTruth, type BuiltIn, builtIsAbsent, builtUnknown } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeAbsentvalue, runtimeHandlevalue, type RuntimeName, runtimeNumbervalue, runtimeTextvalue, runtimeTruthvalue, runtimeUnknownabsent,
    runtimeUnknownnumber, runtimeUnknowntext, runtimeUnknowntruth } from "../../runtime/catalog.js";
import { applied, runtimeCall } from "../adapters/apply.js";
import { type ExpressionId, invoke0, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { numberKind } from "../../layout/shape.js";
import { input } from "../slots/operand.js";
import type { Source } from "../frame/source.js";

// name[DType.int32](value)
function withNumber(frame: mut<Frame>, source: Source, name: RuntimeName, type: TypeId, value: ExpressionId): ExpressionId {
    const domain = numeric(source.program.types.kind(type));
    if (domain === null) throw new Error("Expected a number type");
    const number = frame.link.plain(numberKind(domain));
    return applied(frame.link, name, number, value);
}

// `textvalue(x)`, `truthvalue(x)`, `numbervalue[DType.int32](x)`, `handlevalue(x)` or `absentvalue()`, by the type of the input.
function made(frame: mut<Frame>, source: Source, type: TypeId, operation: Call): ExpressionId {
    const kind = source.program.types.kind(type);
    if (kind.same(kindAbsence)) {
        const binding = frame.link.runtime(runtimeAbsentvalue);
        const callee = reference(frame.link.tree, binding);
        return invoke0(frame.link.tree, callee);
    }
    const value = input(frame, source, operation, 0);
    if (kind.same(kindString)) return runtimeCall(frame.link, runtimeTextvalue, value);
    if (kind.same(kindBoolean)) return runtimeCall(frame.link, runtimeTruthvalue, value);
    if (numeric(kind) === null) return runtimeCall(frame.link, runtimeHandlevalue, value);
    return withNumber(frame, source, runtimeNumbervalue, type, value);
}

function question(operation: BuiltIn): RuntimeName {
    if (operation.same(builtAsText)) return runtimeUnknowntext;
    if (operation.same(builtAsTruth)) return runtimeUnknowntruth;
    if (operation.same(builtIsAbsent)) return runtimeUnknownabsent;
    throw new Error("An operation that does not belong here");
}

// An operation of `Unknown`.
export function unknownCall(frame: mut<Frame>, source: Source, operation: Call, target: BuiltInTarget): ExpressionId {
    if (target.operation.same(builtUnknown)) return made(frame, source, target.type, operation);
    const asked = input(frame, source, operation, 0);
    return target.operation.same(builtAsNumber) ? withNumber(frame, source, runtimeUnknownnumber, target.type, asked)
        : runtimeCall(frame.link, question(target.operation), asked);
}
