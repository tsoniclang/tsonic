import type { Arena } from "../base/arena.js";
import { PairIndex } from "../base/pair-index.js";
import { Table } from "../base/table.js";
import { Facts } from "../flow/facts.js";
import { NumericDomain } from "../names/standard.js";
import type { NumericBits } from "../platform/bits.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { opGreater, opGreaterEqual, opLess, opLessEqual, type NumericOperator } from "../syntax/operators.js";
import { Calculation as Arithmetic } from "../types/arithmetic.js";
import { type NumericOperation, type Relation, relationEqual, relationNotEqual, relationLess,
    relationLessEqual, relationGreater, relationGreaterEqual } from "../types/operators.js";
import { Scalar, truth } from "../types/value.js";
import { ModuleRead, Required, StaticRead, type Awaiting, type Building, type Payload, type Projection, type ResourceCall, type View, Tested, type DefaultObject, Transfer, ArrowValue, FunctionReference, type KnownBody, type ValueCall, Calculation, Choice, Comparison,
    Conversion, DirectCall, type ErrorValue, type ExpressionId, Faulty, type Meaning, Negation, ArrayValue, Element, FinFrom, Present, Read, ShortCircuit, type Shown, type Undecided,
    type TypedExpression, UnaryCalculation } from "./expressions.js";
import type { Local, LocalId, Locals } from "./locals.js";

export type Value = Scalar | string | null;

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

function unknown(_operation: StaticRead | ArrayValue | Element | FinFrom | DirectCall | ArrowValue | FunctionReference | ValueCall | Building | Projection | View | Payload | ResourceCall | Awaiting | DefaultObject | Transfer
    | ErrorValue | Shown | Undecided | Faulty): null { return null; }

// What is known about a `const` around an arrow.
class KnownOutside implements ImplicitlyCopyable {
    readonly value: Value;
    readonly body: KnownBody | null;
    readonly closed: boolean;

    constructor(value: Value, body: KnownBody | null, closed: boolean) {
        this.closed = closed;
        this.value = value;
        this.body = body;
    }
}

// Facts refer to the initializer in this same body, so a local and its initializer cannot disagree.
export class Known {
    private values: Table<TypedExpression, Value>;
    private closed: Table<TypedExpression, boolean>;
    private locals: Facts<Local, TypedExpression>;
    private outsides: PairIndex;
    private outside: List<KnownOutside>;

    constructor() {
        this.values = new Table<TypedExpression, Value>();
        this.closed = new Table<TypedExpression, boolean>();
        this.locals = new Facts<Local, TypedExpression>();
        this.outsides = new PairIndex();
        this.outside = createList<KnownOutside>();
    }

    mark(): uint32 { return this.locals.mark(); }

    rewind(this: mut<Known>, expressions: uint32, mark: uint32): void {
        while (this.values.count() > expressions) {
            this.values.pop();
            this.closed.pop();
        }
        this.locals.undo(mark);
    }

    initializer(local: LocalId): ExpressionId | null { return this.locals.get(local); }

    bind(this: mut<Known>, local: LocalId, value: ExpressionId): void {
        this.locals.set(local, value);
    }

    enclose(this: mut<Known>, local: LocalId, value: Value, body: KnownBody | null, closed: boolean): void {
        this.outsides.insert(local.position, 0, rowCount(this.outside));
        appendRow(this.outside, new KnownOutside(value, body, closed));
    }

    private around(local: LocalId): KnownOutside | null {
        const position = this.outsides.lookup(local.position, 0);
        return position === null ? null : rowAt(this.outside, position);
    }

    local(rows: Arena<TypedExpression>, local: LocalId): Value {
        const initializer = this.locals.get(local);
        if (initializer !== null) return this.value(rows, initializer);
        const outer = this.around(local);
        return outer === null ? null : outer.value;
    }

    // Report the initializer that failed to establish a scalar, or the dynamic input that prevented it.
    reason(rows: Arena<TypedExpression>, local: LocalId): ExpressionId | null {
        let id = this.locals.get(local);
        while (id !== null) {
            const form = rows.at(id).meaning;
            if (is<Read>(form)) {
                const earlier = this.locals.get(form.local);
                if (earlier === null) return id;
                id = earlier;
            } else if (is<ShortCircuit>(form) && !this.closed.at(id)) {
                id = this.closed.at(form.left) ? form.right : form.left;
            } else return id;
        }
        return null;
    }

    localBody(rows: Arena<TypedExpression>, local: LocalId): KnownBody | null {
        const initializer = this.locals.get(local);
        if (initializer !== null) return this.body(rows, initializer);
        const outer = this.around(local);
        return outer === null ? null : outer.body;
    }

    // The body of a function value that was made from an arrow or a declared function.
    body(rows: Arena<TypedExpression>, id: ExpressionId): KnownBody | null {
        let current = id;
        while (true) {
            const meaning = rows.at(current).meaning;
            if (is<ArrowValue>(meaning)) return meaning.arrow;
            if (is<FunctionReference>(meaning)) return meaning.target;
            if (is<Transfer>(meaning)) current = meaning.operand;
            else if (is<Read>(meaning)) {
                const initializer = this.locals.get(meaning.local);
                if (initializer === null) {
                    const outer = this.around(meaning.local);
                    return outer === null ? null : outer.body;
                }
                current = initializer;
            } else return null;
        }
    }

    value(rows: Arena<TypedExpression>, id: ExpressionId): Value {
        const meaning = rows.at(id).meaning;
        if (is<Scalar>(meaning)) return meaning;
        if (is<string>(meaning)) return meaning;
        return this.values.at(id);
    }

    constant(rows: Arena<TypedExpression>, id: ExpressionId): Value {
        return this.closed.at(id) ? this.value(rows, id) : null;
    }

    localClosed(locals: Locals, local: LocalId): boolean {
        const initializer = this.locals.get(local);
        if (initializer !== null) return locals.at(local).content.owned() && this.closed.at(initializer);
        const outer = this.around(local);
        return outer !== null && outer.closed;
    }

    // Eligibility follows all operands. A fault matters only if the selected path reaches it.
    private eligible(locals: Locals, meaning: Meaning): boolean {
        if (is<Scalar>(meaning) || is<string>(meaning) || is<ModuleRead>(meaning) || is<StaticRead>(meaning)) return true;
        if (is<Required>(meaning)) return true;
        if (is<Read>(meaning)) return this.localClosed(locals, meaning.local);
        if (is<Present>(meaning)) return this.closed.at(meaning.source);
        if (is<Tested>(meaning)) return this.closed.at(meaning.subject);
        if (is<Negation>(meaning)) return this.closed.at(meaning.operand);
        if (is<UnaryCalculation>(meaning)) return this.closed.at(meaning.operand);
        if (is<Conversion>(meaning)) return this.closed.at(meaning.operand);
        if (is<Choice>(meaning)) return this.closed.at(meaning.test) && this.closed.at(meaning.yes) && this.closed.at(meaning.no);
        if (is<Comparison>(meaning)) return this.both(meaning.left, meaning.right);
        if (is<Calculation>(meaning)) return this.both(meaning.left, meaning.right);
        if (is<ShortCircuit>(meaning)) return this.both(meaning.left, meaning.right);
        return false;
    }

    private both(left: ExpressionId, right: ExpressionId): boolean {
        return this.closed.at(left) && this.closed.at(right);
    }

    bits(rows: Arena<TypedExpression>, id: ExpressionId): NumericBits | null {
        const value = this.value(rows, id);
        return is<Scalar>(value) ? value.bits : null;
    }

    test(rows: Arena<TypedExpression>, id: ExpressionId): boolean | null {
        const value = this.value(rows, id);
        return is<Scalar>(value) ? value.booleanValue() : null;
    }

    // Read a previously selected request through immutable aliases without replaying its computation.
    deferred(rows: Arena<TypedExpression>, id: ExpressionId): ExpressionId | null {
        const read = rows.at(id).meaning;
        if (!is<Read>(read) || !this.closed.at(id)) return null;
        const source = this.reason(rows, read.local);
        if (source === null) return null;
        return is<ModuleRead | Required>(rows.at(source).meaning) ? source : null;
    }

    update(this: mut<Known>, original: Known, rows: Arena<TypedExpression>, id: ExpressionId, answer: Value): void {
        this.closed.append(original.closed.at(id));
        const form = rows.at(id).meaning;
        if (is<Read>(form)) {
            const initial = original.locals.get(form.local);
            const value = initial === null ? original.value(rows, id) : this.value(rows, initial);
            this.values.append(value);
        } else {
            const value = answer ?? this.derive(rows, form);
            this.values.append(value);
        }
    }

    record(this: mut<Known>, rows: Arena<TypedExpression>, locals: Locals, meaning: Meaning): void {
        const closed = this.eligible(locals, meaning);
        this.closed.append(closed);
        const proof = this.derive(rows, meaning);
        this.values.append(proof);
    }

    private derive(rows: Arena<TypedExpression>, meaning: Meaning): Value {
        if (is<Scalar>(meaning) || is<string>(meaning)) return null;
        if (is<ModuleRead>(meaning)) return meaning.value;
        if (is<Required>(meaning)) return this.value(rows, meaning.operand);
        if (is<Read>(meaning)) return this.local(rows, meaning.local);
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
            // `flag || true` is true for both values of the flag.
            if (value === null) {
                const other = this.test(rows, meaning.right);
                return other !== null && other === meaning.decisive ? truth(other) : null;
            }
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
