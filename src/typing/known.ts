import type { Arena } from "../base/arena.js";
import { Table } from "../base/table.js";
import { Facts } from "../flow/facts.js";
import { NumericDomain } from "../names/standard.js";
import type { NumericBits } from "../platform/bits.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import { opGreater, opGreaterEqual, opLess, opLessEqual, type NumericOperator } from "../syntax/operators.js";
import { Calculation as Arithmetic } from "../types/arithmetic.js";
import { type NumericOperation, type Relation, relationEqual, relationNotEqual, relationLess,
    relationLessEqual, relationGreater, relationGreaterEqual } from "../types/operators.js";
import { Scalar, truth } from "../types/value.js";
import { type StaticRead, type Building, type Projection, type View, Tested, type DefaultObject, type Transfer, Calculation, Choice, Comparison,
    Conversion, DirectCall, type ErrorValue, type ExpressionId, Faulty, type Meaning, Negation, ArrayValue, Element, FinFrom, Present, Read, ShortCircuit,
    type TypedExpression, UnaryCalculation } from "./expressions.js";
import type { Local, LocalId } from "./locals.js";

type Value = Scalar | string | null;

function ordering(relation: Relation): NumericOperator {
    if (relation.same(relationLess)) return opLess;
    if (relation.same(relationLessEqual)) return opLessEqual;
    if (relation.same(relationGreater)) return opGreater;
    if (relation.same(relationGreaterEqual)) return opGreaterEqual;
    throw new Error("Expected ordered relation");
}

function compared(test: Comparison, left: Scalar | string, right: Scalar | string): Scalar {
    const subject = test.subject;
    const relation = test.relation;
    let equal = false;
    if (is<string>(left)) {
        equal = is<string>(right) && left === right;
    } else if (is<Scalar>(right)) {
        if (is<NumericDomain>(subject)) {
            let arithmetic = new Arithmetic();
            if (!relation.same(relationEqual) && !relation.same(relationNotEqual)) {
                return truth(arithmetic.compare(ordering(relation), subject, left.bits, right.bits));
            }
            equal = arithmetic.equal(left.bits, right.bits, subject);
        } else {
            equal = left.bits.low === right.bits.low;
        }
    }
    return truth(relation.same(relationEqual) ? equal : !equal);
}

// A failed calculation supplies no proof. Its runtime operation still executes in source order.
function calculate(operation: NumericOperation, left: Scalar, right: Scalar | null): Scalar | null {
    let arithmetic = new Arithmetic();
    const second = right === null ? null : right.bits;
    const result = arithmetic.calculate(operation.operator, operation.domain, operation.policy, left.bits, second);
    return result === null ? null : Scalar.number(operation.domain, result);
}

function unknown(_operation: StaticRead | ArrayValue | Element | FinFrom | DirectCall | Building | Projection | View | DefaultObject | Transfer
    | ErrorValue | Faulty): null { return null; }

// Facts refer to the initializer in this same body, so a local and its initializer cannot disagree.
export class Known {
    private values: Table<TypedExpression, Value>;
    private locals: Facts<Local, TypedExpression>;

    constructor() {
        this.values = new Table<TypedExpression, Value>();
        this.locals = new Facts<Local, TypedExpression>();
    }

    mark(): uint32 { return this.locals.mark(); }

    rewind(this: mut<Known>, expressions: uint32, mark: uint32): void {
        while (this.values.count() > expressions) this.values.pop();
        this.locals.undo(mark);
    }

    bind(this: mut<Known>, local: LocalId, value: ExpressionId): void {
        this.locals.set(local, value);
    }

    value(rows: Arena<TypedExpression>, id: ExpressionId): Value {
        const meaning = rows.at(id).meaning;
        if (is<Scalar>(meaning)) return meaning;
        if (is<string>(meaning)) return meaning;
        return this.values.at(id);
    }

    bits(rows: Arena<TypedExpression>, id: ExpressionId): NumericBits | null {
        const value = this.value(rows, id);
        return is<Scalar>(value) ? value.bits : null;
    }

    test(rows: Arena<TypedExpression>, id: ExpressionId): boolean | null {
        const value = this.value(rows, id);
        return is<Scalar>(value) ? value.booleanValue() : null;
    }

    record(this: mut<Known>, rows: Arena<TypedExpression>, meaning: Meaning): void {
        const proof = this.derive(rows, meaning);
        this.values.append(proof);
    }

    private derive(rows: Arena<TypedExpression>, meaning: Meaning): Value {
        if (is<Scalar>(meaning) || is<string>(meaning)) return null;
        if (is<Read>(meaning)) {
            const initializer = this.locals.get(meaning.local);
            return initializer === null ? null : this.value(rows, initializer);
        }
        if (is<Present>(meaning)) return this.value(rows, meaning.source);
        if (is<Tested>(meaning)) return meaning.known === null ? null : truth(meaning.known);
        if (is<Negation>(meaning)) {
            const value = this.test(rows, meaning.operand);
            return value === null ? null : truth(!value);
        }
        if (is<Choice>(meaning)) {
            const value = this.test(rows, meaning.test);
            return value === null ? null : this.value(rows, value ? meaning.yes : meaning.no);
        }
        if (is<ShortCircuit>(meaning)) {
            const value = this.test(rows, meaning.left);
            if (value === null) return null;
            return value === meaning.decisive ? truth(value) : this.value(rows, meaning.right);
        }
        if (is<Comparison>(meaning)) {
            const left = this.value(rows, meaning.left);
            const right = this.value(rows, meaning.right);
            if (left === null || right === null) return null;
            return compared(meaning, left, right);
        }
        if (is<Calculation>(meaning)) {
            const left = this.value(rows, meaning.left);
            const right = this.value(rows, meaning.right);
            if (!is<Scalar>(left) || !is<Scalar>(right)) return null;
            return calculate(meaning.operation, left, right);
        }
        if (is<UnaryCalculation>(meaning)) {
            const operand = this.value(rows, meaning.operand);
            return is<Scalar>(operand) ? calculate(meaning.operation, operand, null) : null;
        }
        if (is<Conversion>(meaning)) {
            const operand = this.value(rows, meaning.operand);
            if (!is<Scalar>(operand)) return null;
            let arithmetic = new Arithmetic();
            const operation = meaning.operation;
            const bits = arithmetic.convert(operand.bits, operation.from, operation.to, operation.policy);
            return bits === null ? null : Scalar.number(operation.to, bits);
        }
        return unknown(meaning);
    }
}
