import { IdList } from "@base/identity/list";
import { Arithmetic, Convert, type Unary } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import { domainUInt32 } from "@names/declarations/standard";
import { Error, is, type mut, type uint32 } from "@platform/core";
import {
    opAdd,
    opMultiply,
    opPower,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opSubtract,
    shift,
} from "@syntax/tokens/operators";
import { floating } from "@types/domains/domains";
import { modeChecked } from "@types/domains/operators";
import {
    type RuntimeName,
    runtimeTryleft,
    runtimeTryleftchecked,
    runtimeTrylogical,
    runtimeTryminus,
    runtimeTrynarrow,
    runtimeTrynegative,
    runtimeTryplus,
    runtimeTrypower,
    runtimeTryright,
    runtimeTrytimes,
    runtimeTrywhole,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Evaluate, If, Inferred, type Statement } from "../../tree/statement.js";
import { type ExpressionId, member, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { operand } from "../slots/operand.js";
import { checked, typed } from "../values/number.js";
import { runtimeCall, runtimeCall2 } from "./apply.js";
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
    if (op.same(opAdd)) {
        return runtimeTryplus;
    }
    if (op.same(opSubtract)) {
        return runtimeTryminus;
    }
    if (op.same(opMultiply)) {
        return runtimeTrytimes;
    }
    if (op.same(opPower)) {
        return runtimeTrypower;
    }
    if (op.same(opShiftLeft)) {
        return operation.policy.same(modeChecked) ? runtimeTryleftchecked : runtimeTryleft;
    }
    if (op.same(opShiftRight)) {
        return runtimeTryright;
    }
    if (op.same(opShiftRightUnsigned)) {
        return runtimeTrylogical;
    }
    throw new Error("Expected checked arithmetic or a shift");
}

function apply(frame: mut<Frame>, source: Source, operation: Arithmetic | Unary | Convert): ExpressionId {
    if (is<Arithmetic>(operation)) {
        const left = operand(frame, source, operation.left);
        const right = operand(frame, source, operation.right);
        const count = shift(operation.operator) || operation.operator.same(opPower);
        const first = typed(frame.link, operation.domain, left);
        const second = typed(frame.link, count ? domainUInt32 : operation.domain, right);
        return runtimeCall2(frame.link, calculation(operation), first, second);
    }
    if (is<Convert>(operation)) {
        const value = operand(frame, source, operation.operand);
        const input = typed(frame.link, operation.from, value);
        return checked(
            frame.link,
            floating(operation.from) ? runtimeTrywhole : runtimeTrynarrow,
            operation.to,
            input,
            null,
        );
    }
    const value = operand(frame, source, operation.operand);
    const input = typed(frame.link, operation.domain, value);
    return runtimeCall(frame.link, runtimeTrynegative, input);
}

export function deviceNumber(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    operation: Arithmetic | Unary | Convert,
): ExpressionId {
    const value = apply(frame, source, operation);
    const code: uint32 = is<Convert>(operation) && floating(operation.from) ? 6 : 5;
    const result = deviceResult(frame, source, id, value, code);
    return member(frame.link.tree, result, "value");
}
