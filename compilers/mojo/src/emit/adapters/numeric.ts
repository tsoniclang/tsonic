import { IdList } from "@base/identity/list";
import { Arithmetic, Convert } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import { domainUInt32 } from "@names/declarations/standard";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { opShiftLeft, opShiftRight, opShiftRightUnsigned } from "@syntax/tokens/operators";
import {
    type RuntimeName,
    runtimeTryleft,
    runtimeTrylogical,
    runtimeTryright,
    runtimeTrywhole,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Evaluate, If, Inferred, type Statement } from "../../tree/statement.js";
import { type ExpressionId, member, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { operand } from "../slots/operand.js";
import { checked, typed } from "../values/number.js";
import { runtimeCall2 } from "./apply.js";
import { noted } from "./checks.js";

// Evaluate once. A failed calculation carries a harmless result so the lane
// still reaches the same barriers as the rest of the group.
export function deviceResult(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    value: ExpressionId,
    code: uint32,
): ExpressionId {
    const binding = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Inferred(binding, value, false));
    const result = reference(frame.link.tree, binding);
    const failed = member(frame.link.tree, result, "failed");
    const origin = source.code.body.row(id).origin;
    const note = noted(frame.link, origin, code, "");
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Evaluate(note, true)));
    const yes = frame.link.tree.block(body);
    frame.statement(new If(failed, yes, null));
    return result;
}

function calculation(operation: Arithmetic): RuntimeName {
    const op = operation.operator;
    if (op.same(opShiftLeft)) {
        return runtimeTryleft;
    }
    if (op.same(opShiftRight)) {
        return runtimeTryright;
    }
    if (op.same(opShiftRightUnsigned)) {
        return runtimeTrylogical;
    }
    throw new Error("Expected a shift");
}

function apply(frame: mut<Frame>, source: Source, operation: Arithmetic | Convert): ExpressionId {
    if (is<Arithmetic>(operation)) {
        const left = operand(frame, source, operation.left);
        const right = operand(frame, source, operation.right);
        const first = typed(frame.link, operation.domain, left);
        const second = typed(frame.link, domainUInt32, right);
        return runtimeCall2(frame.link, calculation(operation), first, second);
    }
    const value = operand(frame, source, operation.operand);
    const input = typed(frame.link, operation.from, value);
    return checked(frame.link, runtimeTrywhole, operation.to, input, null);
}

export function deviceNumber(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    operation: Arithmetic | Convert,
): ExpressionId {
    const value = apply(frame, source, operation);
    const code: uint32 = is<Convert>(operation) ? 6 : 5;
    const result = deviceResult(frame, source, id, value, code);
    return member(frame.link.tree, result, "value");
}
