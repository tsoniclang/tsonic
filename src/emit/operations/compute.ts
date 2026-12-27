import { Id } from "@base/identity/id";
import { Arithmetic, Bound, Compare, type Compute, Convert, Find, Not, OpenCompute, Test, Unary } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import type { Constant } from "@core/storage/constant";
import type { SlotId } from "@core/storage/slot";
import { NumericDomain } from "@names/declarations/standard";
import { Error, is, type mut } from "@platform/core";
import { opDivide, opRemainder } from "@syntax/tokens/operators";
import { compareIdentity, compareText, NumericOperation, PlainSubject, positions } from "@types/domains/operators";
import { runtimeCompareplaces, runtimeSameobject, runtimeSameplace } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicStaticString } from "../../tree/intrinsic.js";
import { type BinaryOperator, operatorEqual, operatorIs, operatorIsNot, operatorNotEqual } from "../../tree/operator.js";
import { deviceNumber } from "../adapters/numeric.js";
import { division } from "../adapters/checks.js";
import { runtimeCall2, runtimeCall3 } from "../adapters/apply.js";
import { negated } from "../control/control.js";
import { binary, type ExpressionId, integer, invoke1 } from "../frame/expression.js";
import { type Frame, literal, Result } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { bound } from "./list.js";
import { find } from "./map.js";
import { arithmetic, convert, operands, relation, single } from "../values/number.js";
import { give, operand } from "../slots/operand.js";
import type { Source } from "../frame/source.js";
import { test } from "../values/union.js";
import type { Variables } from "../slots/variable.js";

// Where a failure of the operation says that it was, or null if it cannot fail.
function placeOf(frame: mut<Frame>, source: Source, id: OperationId, fails: boolean): Id<Expression> | null {
    return fails ? frame.link.place(source.code.body.rows.operations.at(id).origin) : null;
}

// `sameobject(a, b)`, whether two loans are of one object.
function identical(link: mut<Link>, operator: BinaryOperator, left: ExpressionId, right: ExpressionId): ExpressionId {
    const same = runtimeCall2(link, runtimeSameobject, left, right);
    return operator.text === operatorEqual.text ? same : negated(link.tree, same);
}

// The places of two equal texts: `sameplace(a, b, place)`, or `compareplaces(a, b, place) < 0`.
function ordered(link: mut<Link>, operator: BinaryOperator, left: ExpressionId, right: ExpressionId, place: ExpressionId): ExpressionId {
    const equal = operator.same(operatorEqual);
    if (equal || operator.same(operatorNotEqual)) {
        const same = runtimeCall3(link, runtimeSameplace, left, right, place);
        return equal ? same : negated(link.tree, same);
    }
    const order = runtimeCall3(link, runtimeCompareplaces, left, right, place);
    const none = integer(link.tree, 0);
    return binary(link.tree, operator, order, none);
}

function compared(frame: mut<Frame>, source: Source, id: OperationId, operation: Compare): ExpressionId {
    const subject = operation.subject;
    const left = operand(frame, source, operation.left);
    const right = operand(frame, source, operation.right);
    const operator = relation(operation.relation);
    if (is<NumericDomain>(subject)) return operands(frame.link, subject, operator, left, right);
    if (is<PlainSubject>(subject) && subject.same(compareIdentity)) {
        const place = operation.left;
        if (!is<Id<Constant>>(place)) {
            const type = source.place(place).type;
            const layout = source.program.rows.classLayout(type);
            if (layout !== null && layout.form.external !== null && layout.form.compares) {
                return binary(frame.link.tree, operator.same(operatorEqual) ? operatorIs : operatorIsNot, left, right);
            }
        }
        return identical(frame.link, operator, left, right);
    }
    if (positions(subject)) {
        const place = frame.link.place(source.code.body.rows.operations.at(id).origin);
        return ordered(frame.link, operator, left, right, place);
    }
    if (!subject.same(compareText) || !literal(frame.link.tree, left) || !literal(frame.link.tree, right)) {
        return binary(frame.link.tree, operator, left, right);
    }
    const type = frame.link.tree.expressions.add(intrinsicStaticString);
    const first = invoke1(frame.link.tree, type, left);
    return binary(frame.link.tree, operator, first, right);
}

export function compute(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Compute): void {
    if (is<OpenCompute>(operation)) throw new Error("A body of an instance has an operation of a template");
    if (is<Bound>(operation)) return bound(frame, source, id, operation);
    if (is<Test>(operation)) return test(frame, source, variables, operation);
    if (is<Find>(operation)) return find(frame, source, variables, id, operation);
    simple(frame, source, variables, id, operation);
}

function simple(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Arithmetic | Unary | Compare | Not | Convert): void {
    // A conversion that changes nothing is the place itself.
    const same = is<Convert>(operation) && operation.from.same(operation.to);
    const value = valueOf(frame, source, id, operation);
    const late = same && frame.late;
    give(frame, source, variables, resultSlot(operation), new Result(value, late));
}

function resultSlot(operation: Arithmetic | Unary | Compare | Not | Convert): SlotId {
    if (is<Arithmetic>(operation)) return operation.result;
    if (is<Unary>(operation)) return operation.result;
    if (is<Compare>(operation)) return operation.result;
    return is<Not>(operation) ? operation.result : operation.result;
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId, operation: Arithmetic | Unary | Compare | Not | Convert): ExpressionId {
    if (is<Compare>(operation)) return compared(frame, source, id, operation);
    if (is<Not>(operation)) {
        const value = operand(frame, source, operation.operand);
        return negated(frame.link.tree, value);
    }
    const device = frame.link.gpu.device !== null;
    if (is<Arithmetic>(operation)) {
        const divide = operation.operator.same(opDivide) || operation.operator.same(opRemainder);
        if (device && operation.fails && !divide) return deviceNumber(frame, source, id, operation);
        const left = operand(frame, source, operation.left);
        const right = operand(frame, source, operation.right);
        if (device && operation.fails) return division(frame, source, operation, left, right);
        const place = placeOf(frame, source, id, operation.fails);
        return arithmetic(frame.link, new NumericOperation(operation.operator, operation.domain, operation.policy), left, right, place);
    }
    if (is<Convert>(operation)) {
        if (device && operation.fails) return deviceNumber(frame, source, id, operation);
        const value = operand(frame, source, operation.operand);
        const place = placeOf(frame, source, id, operation.fails);
        return convert(frame.link, operation, value, place);
    }
    if (device && operation.fails) return deviceNumber(frame, source, id, operation);
    const value = operand(frame, source, operation.operand);
    const place = placeOf(frame, source, id, operation.fails);
    return single(frame.link, new NumericOperation(operation.operator, operation.domain, operation.policy), value, place);
}
