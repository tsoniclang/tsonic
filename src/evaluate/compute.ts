import { Arithmetic, Bound, Compare, type Compute, Convert, Find, Test, Unary } from "../core/compute.js";
import type { Operand } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import type { Verified } from "../core/verified.js";
import { Id } from "../base/id.js";
import { domainUInt32, type NumericDomain } from "../names/standard.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import { NumericBits } from "../platform/bits.js";
import { type NumericOperator, opGreater, opGreaterEqual, opLess, opLessEqual } from "../syntax/operators.js";
import { compareIdentity, compareText, type Fault, faultBounds, faultForeign, faultKey, PlainSubject, positions, type Relation, relationEqual,
    relationGreater, relationGreaterEqual, relationLess, relationLessEqual,
    relationNotEqual } from "../types/operators.js";
import { Scalar, truth } from "../types/value.js";
import { isUnion } from "./constants.js";
import { armAt, give, owned, resolve, scalarAt, valueAt } from "./location.js";
import type { Machine } from "./machine.js";
import type { Source } from "./source.js";
import { CellPlace, EntryValue, type ObjectId, ObjectMark, plainCell, PositionValue, ShownValue, TextValue, type Value } from "./value.js";

// `fails` is what the body says about the operation. A fault that it excludes is a mistake of the compiler.
function number(machine: mut<Machine>, slot: SlotId, domain: NumericDomain, bits: NumericBits | null, fails: boolean): Fault | null {
    if (bits === null) {
        if (!fails) throw new Error("A calculation has failed that cannot fail");
        return machine.calculation.takeFault();
    }
    give(machine, slot, plainCell(Scalar.number(domain, bits)));
    return null;
}

function arithmetic(machine: mut<Machine>, source: Source, code: Verified, operation: Arithmetic): Fault | null {
    const left = scalarAt(machine, source, code, operation.left).bits;
    const right = scalarAt(machine, source, code, operation.right).bits;
    const bits = machine.calculation.calculate(operation.operator, operation.domain, operation.policy, left, right);
    return number(machine, operation.result, operation.domain, bits, operation.fails);
}

function unary(machine: mut<Machine>, source: Source, code: Verified, operation: Unary): Fault | null {
    const value = scalarAt(machine, source, code, operation.operand).bits;
    const bits = machine.calculation.calculate(operation.operator, operation.domain, operation.policy, value, null);
    return number(machine, operation.result, operation.domain, bits, operation.fails);
}

function convert(machine: mut<Machine>, source: Source, code: Verified, operation: Convert): Fault | null {
    const value = scalarAt(machine, source, code, operation.operand).bits;
    const bits = machine.calculation.convert(value, operation.from, operation.to, operation.policy);
    return number(machine, operation.result, operation.to, bits, operation.fails);
}

function order(relation: Relation): NumericOperator {
    if (relation.same(relationLess)) return opLess;
    if (relation.same(relationLessEqual)) return opLessEqual;
    if (relation.same(relationGreater)) return opGreater;
    if (relation.same(relationGreaterEqual)) return opGreaterEqual;
    throw new Error("Expected an order");
}

// The object that a place holds, lends or shows.
function objectOf(machine: Machine, value: Value): ObjectId {
    let current = value;
    while (!is<Id<ObjectMark>>(current)) {
        const place = is<ShownValue>(current) ? current.inside : current;
        if (!is<CellPlace>(place)) throw new Error("Expected an object");
        const inside = machine.memory.read(place.object, place.position).value;
        if (inside === null) throw new Error("The place is empty");
        current = inside;
    }
    return current;
}

function text(value: Value): string {
    if (!is<TextValue>(value)) throw new Error("Expected a text");
    return value.text;
}

// The texts have to be equal. Then the offsets say everything.
function places(machine: mut<Machine>, source: Source, code: Verified, operation: Compare): Fault | null {
    const left = valueAt(machine, source, code, operation.left);
    const right = valueAt(machine, source, code, operation.right);
    if (!is<PositionValue>(left) || !is<PositionValue>(right)) throw new Error("Expected two positions");
    if (left.text !== right.text) return faultForeign;
    const relation = operation.relation;
    if (relation.same(relationEqual)) return answer(machine, operation.result, left.offset === right.offset);
    if (relation.same(relationNotEqual)) return answer(machine, operation.result, left.offset !== right.offset);
    const first = new NumericBits(0, left.offset);
    const second = new NumericBits(0, right.offset);
    const holds = machine.calculation.compare(order(relation), domainUInt32, first, second);
    return answer(machine, operation.result, holds);
}

function equal(machine: Machine, source: Source, code: Verified, subject: PlainSubject, operation: Compare): boolean {
    const left = valueAt(machine, source, code, operation.left);
    const right = valueAt(machine, source, code, operation.right);
    if (subject.same(compareText)) return text(left) === text(right);
    if (subject.same(compareIdentity)) return objectOf(machine, left).same(objectOf(machine, right));
    // Truth values and indexes.
    if (!is<Scalar>(left) || !is<Scalar>(right)) throw new Error("Expected a number or a truth value");
    return left.bits.low === right.bits.low;
}

function compare(machine: mut<Machine>, source: Source, code: Verified, operation: Compare): boolean {
    const subject = operation.subject;
    const relation = operation.relation;
    const equality = relation.same(relationEqual) || relation.same(relationNotEqual);
    if (is<PlainSubject>(subject)) {
        if (!equality) throw new Error("The values have no order");
        return equal(machine, source, code, subject, operation) === relation.same(relationEqual);
    }
    const left = scalarAt(machine, source, code, operation.left).bits;
    const right = scalarAt(machine, source, code, operation.right).bits;
    if (equality) return machine.calculation.equal(left, right, subject) === relation.same(relationEqual);
    return machine.calculation.compare(order(relation), subject, left, right);
}

function bound(machine: Machine, source: Source, code: Verified, index: Operand, length: Operand): Fault | null {
    const position = scalarAt(machine, source, code, index).bits;
    return position.high === 0 && position.low < scalarAt(machine, source, code, length).bits.low ? null : faultBounds;
}

function test(machine: Machine, source: Source, code: Verified, operation: Test): boolean {
    const type = code.body.rows.places.at(operation.place).type;
    const arm = isUnion(source.types(), type) ? armAt(machine, source, resolve(machine, source, code, operation.place)) : type;
    for (let position: uint32 = 0; position < operation.arms.count; position += 1) {
        if (code.body.rows.pool.at(operation.arms, position).same(arm)) return true;
    }
    return false;
}

export function booleanAt(machine: Machine, source: Source, code: Verified, operand: Operand): boolean {
    const value = scalarAt(machine, source, code, operand).booleanValue();
    if (value === null) throw new Error("Expected a truth value");
    return value;
}

function answer(machine: mut<Machine>, slot: SlotId, value: boolean): null {
    give(machine, slot, plainCell(truth(value)));
    return null;
}

function find(machine: mut<Machine>, source: Source, code: Verified, operation: Find): Fault | null {
    const place = owned(resolve(machine, source, code, operation.map));
    const map = objectOf(machine, place);
    const key = valueAt(machine, source, code, operation.key);
    const position = machine.memory.entries.find(map, key);
    if (position === null && operation.fails) return faultKey;
    give(machine, operation.result, plainCell(new EntryValue(position)));
    return null;
}

export function compute(machine: mut<Machine>, source: Source, code: Verified, operation: Compute): Fault | null {
    if (is<Arithmetic>(operation)) return arithmetic(machine, source, code, operation);
    if (is<Unary>(operation)) return unary(machine, source, code, operation);
    if (is<Convert>(operation)) return convert(machine, source, code, operation);
    if (is<Bound>(operation)) return bound(machine, source, code, operation.index, operation.length);
    if (is<Compare>(operation)) {
        if (positions(operation.subject)) return places(machine, source, code, operation);
        const same = compare(machine, source, code, operation);
        return answer(machine, operation.result, same);
    }
    if (is<Find>(operation)) return find(machine, source, code, operation);
    if (is<Test>(operation)) {
        const active = test(machine, source, code, operation);
        return answer(machine, operation.result, active);
    }
    const value = booleanAt(machine, source, code, operation.operand);
    return answer(machine, operation.result, !value);
}
