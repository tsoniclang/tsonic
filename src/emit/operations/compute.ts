import { Arithmetic, Bound, Compare, type Compute, Convert, Find, Not, Test, through, Unary } from "@core/operations/compute";
import { Id } from "@base/identity/id";
import type { OperationId } from "@core/operations/operation";
import type { Operand, Place } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import type { TypeId } from "@types/rows/type-rows";
import { resultOf } from "@core/bodies/inputs";
import { typeAfter } from "../../layout/model/place.js";
import { UnionShape, ViewShape } from "../../layout/model/shape.js";
import { compareIdentity, PlainSubject, positions } from "@types/domains/operators";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { runtimeBounds, runtimeForeign } from "../../runtime/catalog.js";
import { Reference, Unary as Negation } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { operatorGreater, operatorGreaterEqual, operatorNot, operatorNotEqual, operatorOr } from "../../tree/operator.js";
import { Evaluate } from "../../tree/statement.js";
import { binary, type ExpressionId, member, unary } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import { findEntry } from "./map.js";
import { arithmetic, convert, relation, single } from "../values/number.js";
import { operand, placeValue, Stored } from "../values/place.js";
import { give } from "../slots/result.js";
import { faultSite, type Source } from "../frame/source.js";
import { active, testsTwice } from "../values/union.js";

// Two interface values are the same if the objects behind them are.
function compared(frame: mut<Frame>, source: Source, compare: Compare, value: Operand): ExpressionId {
    const result = operand(frame, source, value);
    const subject = compare.subject;
    if (!is<PlainSubject>(subject) || !subject.same(compareIdentity) || !is<Id<Place>>(value)) return result;
    const place = source.place(value);
    const type = typeAfter(source.code.body, place, place.steps.count, source.rootType(place));
    return is<ViewShape>(source.layout.shapes.at(type)) && source.layout.classes.delivery(type) === null ? member(frame.link.tree, result, "value") : result;
}

// Whether the operation names this type. It can name none.
function names(source: Source, operation: Test, type: TypeId): boolean {
    for (let position: uint32 = 0; position < operation.arms.count; position += 1) {
        if (source.code.body.at(operation.arms, position).same(type)) return true;
    }
    return false;
}

function test(frame: mut<Frame>, source: Source, operation: Test): ExpressionId {
    const place = source.place(operation.place);
    const union = typeAfter(source.code.body, place, place.steps.count, source.rootType(place));
    let value = placeValue(frame, source, operation.place);
    const arms = operation.arms;
    if (arms.count === 0 || !is<UnionShape>(source.layout.shapes.at(union))) {
        const root = place.root;
        // The answer is known. A nested value is computed here.
        if (is<Id<Slot>>(root) && source.nested(root) && !frame.stable(value)) frame.statement(new Evaluate(value));
        return frame.link.tree.expressions.add(new TruthLiteral(names(source, operation, union)));
    }
    const twice = arms.count > 1 || testsTwice(source.layout, union, source.code.body.at(arms, 0));
    // A variable cannot change inside one expression.
    if (twice && !is<Reference>(frame.link.tree.expressions.at(value))) value = frame.keep(value, null);
    let result = active(frame.link.tree, source.layout, union, value, source.code.body.at(arms, 0));
    for (let position: uint32 = 1; position < arms.count; position += 1) {
        const next = active(frame.link.tree, source.layout, union, value, source.code.body.at(arms, position));
        result = binary(frame.link.tree, operatorOr, result, next);
    }
    return result;
}

function bound(frame: mut<Frame>, source: Source, id: OperationId, operation: Bound): void {
    const index = operand(frame, source, operation.index);
    const length = operand(frame, source, operation.length);
    if (!operation.check(source.layout.test)) {
        frame.effect(index);
        frame.effect(length);
        return;
    }
    const comparison = operation.comparison.same(through) ? operatorGreater : operatorGreaterEqual;
    const outside = binary(frame.link.tree, comparison, index, length);
    frame.fault(outside, runtimeBounds, faultSite(source, id, "Index"));
}

export function compute(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Compute): void {
    if (is<Bound>(operation)) {
        bound(frame, source, id, operation);
        return;
    }
    const value = valueOf(frame, source, id, operation);
    const result = resultOf(operation);
    if (result !== null) give(frame, source, homes, result, new Stored(value, null));
}

// Two positions by their numbers, if their texts are equal.
function positionOrder(frame: mut<Frame>, source: Source, id: OperationId, operation: Compare): ExpressionId {
    const first = operand(frame, source, operation.left);
    const second = operand(frame, source, operation.right);
    const left = frame.keep(first, null);
    const right = frame.keep(second, null);
    const one = member(frame.link.tree, left, "text");
    const other = member(frame.link.tree, right, "text");
    const differs = binary(frame.link.tree, operatorNotEqual, one, other);
    frame.fault(differs, runtimeForeign, faultSite(source, id, "Compare"));
    const start = member(frame.link.tree, left, "at");
    const end = member(frame.link.tree, right, "at");
    return binary(frame.link.tree, relation(operation.relation), start, end);
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId,
    operation: Compute): ExpressionId {
    if (is<Find>(operation)) return findEntry(frame, source, id, operation);
    if (is<Arithmetic>(operation)) {
        const left = operand(frame, source, operation.left);
        const right = operand(frame, source, operation.right);
        const site = operation.fails ? faultSite(source, id, operation.operator.label) : null;
        return arithmetic(frame, operation, left, right, site, source.reducedBySum(operation.result));
    }
    if (is<Unary>(operation)) {
        const value = operand(frame, source, operation.operand);
        return single(frame, operation, value, operation.fails ? faultSite(source, id, operation.operator.label) : null);
    }
    if (is<Compare>(operation)) {
        if (positions(operation.subject)) return positionOrder(frame, source, id, operation);
        const left = compared(frame, source, operation, operation.left);
        const right = compared(frame, source, operation, operation.right);
        return binary(frame.link.tree, relation(operation.relation), left, right);
    }
    if (is<Not>(operation)) {
        const value = operand(frame, source, operation.operand);
        const row = frame.link.tree.expressions.at(value);
        if (is<Negation>(row) && row.operator.same(operatorNot)) return row.operand;
        return unary(frame.link.tree, operatorNot, value);
    }
    if (is<Convert>(operation)) {
        const value = operand(frame, source, operation.operand);
        return convert(frame, operation, value, operation.fails ? faultSite(source, id, "Convert") : null);
    }
    if (is<Test>(operation)) {
        if (!source.presence(id)) return test(frame, source, operation);
        const found = placeValue(frame, source, operation.place);
        return unary(frame.link.tree, operatorNot, found);
    }
    throw new Error("Expected a closed value operation");
}
