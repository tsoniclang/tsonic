import { IdList } from "@base/identity/list";
import { NumericOperation, NumericConversion } from "@types/domains/operators";
import type { SourceSite } from "@program/rows/program";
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
import { temporary } from "../../tree/binding.js";
import { Evaluate, If, Inferred, type Statement } from "../../tree/statement.js";
import { type ExpressionId, member, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { checked, typed } from "../values/number.js";
import { runtimeCall2 } from "./apply.js";
import { noted } from "./checks.js";

// Evaluate once. A failed calculation carries a harmless result so the lane
// still reaches the same barriers as the rest of the group.
export function deviceResult(frame: mut<Frame>, origin: SourceSite, value: ExpressionId, code: uint32): ExpressionId {
    const binding = frame.link.tree.bindings.add(temporary("operand", 1));
    frame.statement(new Inferred(binding, value, false));
    const result = reference(frame.link.tree, binding);
    const failed = member(frame.link.tree, result, "failed");
    const note = noted(frame, origin, code, "");
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Evaluate(note, true)));
    const yes = frame.link.tree.block(body);
    frame.statement(new If(failed, yes, null));
    return result;
}

function calculation(operation: NumericOperation): RuntimeName {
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

export function deviceNumber(
    frame: mut<Frame>,
    op: NumericOperation | NumericConversion,
    left: ExpressionId,
    right: ExpressionId | null,
    site: SourceSite,
): ExpressionId {
    let value: ExpressionId;
    if (is<NumericOperation>(op)) {
        if (right === null) {
            throw new Error("A shift needs a distance");
        }
        const first = typed(frame.link, op.domain, left);
        const second = typed(frame.link, domainUInt32, right);
        value = runtimeCall2(frame.link, calculation(op), first, second);
    } else {
        const input = typed(frame.link, op.from, left);
        value = checked(frame.link, runtimeTrywhole, op.to, input, null);
    }
    const code: uint32 = is<NumericConversion>(op) ? 6 : 5;
    const result = deviceResult(frame, site, value, code);
    return member(frame.link.tree, result, "value");
}
