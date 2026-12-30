import type { Arena } from "../../base/identity/arena.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { Facts } from "../../flow/facts.js";
import { NumericDomain } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { Calculation as Arithmetic, IntegerOverflow } from "../../types/domains/arithmetic.js";
import { kindAbsence } from "../../types/domains/domains.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import {
    orderOf,
    type NumericOperation,
    platformPower,
    relationEqual,
    relationNotEqual,
} from "../../types/domains/operators.js";
import { Scalar, truth } from "../../types/domains/value.js";
import {
    MadeBody,
    ModuleRead,
    Required,
    type IdentityRead,
    StaticRead,
    type Awaiting,
    type Building,
    type Joining,
    type Projection,
    QuotedRead,
    type ResourceCall,
    type View,
    Tested,
    type DefaultObject,
    Transfer,
    ArrowValue,
    FunctionReference,
    type KnownBody,
    type ValueCall,
    BoundCalculation,
    Calculation,
    Choice,
    Comparison,
    Conversion,
    DirectCall,
    type ErrorValue,
    type ExpressionId,
    Faulty,
    type Meaning,
    Negation,
    ArrayValue,
    ListSource,
    ListValue,
    RecordSource,
    RecordValue,
    Element,
    Present,
    Read,
    ShortCircuit,
    type Shown,
    type Undecided,
    OpenCalculation,
    type TypedExpression,
    UnaryCalculation,
} from "./expressions.js";
import type { Local, LocalId, Locals } from "./locals.js";

export type Value = Scalar | string | null;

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
                return truth(arithmetic.compare(orderOf(relation), subject, left.bits, right.bits));
            }
            equal = arithmetic.equal(left.bits, right.bits, subject);
        } else {
            equal = left.bits.word3 === right.bits.word3;
        }
    }
    return truth(relation.same(relationEqual) ? equal : !equal);
}

// A failed calculation supplies no proof. Its runtime operation still executes in source order.
function calculate(operation: NumericOperation, left: Scalar, right: Scalar | null): Scalar | IntegerOverflow | null {
    if (platformPower(operation.operator, operation.domain)) {
        return null;
    }
    let arithmetic = new Arithmetic();
    const second = right === null ? null : right.bits;
    const result = arithmetic.calculate(operation, left.bits, second);
    if (is<IntegerOverflow>(result)) {
        return result;
    }
    return result === null ? null : Scalar.number(operation.domain, result);
}

function unknown(
    _operation:
        | OpenNumber
        | BoundCalculation
        | OpenCalculation
        | IdentityRead
        | StaticRead
        | QuotedRead
        | ArrayValue
        | ListValue
        | ListSource
        | RecordValue
        | RecordSource
        | Element
        | DirectCall
        | ArrowValue
        | FunctionReference
        | ValueCall
        | Building
        | Projection
        | View
        | ResourceCall
        | Joining
        | Awaiting
        | DefaultObject
        | ErrorValue
        | Shown
        | Undecided
        | Faulty,
): null {
    return null;
}

// What decides a value: running code, the source alone, or also the answer of a request.
const varying: uint32 = 0;
const fixed: uint32 = 1;
const awaited: uint32 = 2;

function joined(left: uint32, right: uint32): uint32 {
    if (left === varying || right === varying) {
        return varying;
    }
    return left > right ? left : right;
}

// What is known about a `const` around an arrow.
class KnownOutside implements ImplicitlyCopyable {
    readonly value: Value;
    readonly body: KnownBody | null;
    readonly standing: uint32;

    constructor(value: Value, body: KnownBody | null, standing: uint32) {
        this.standing = standing;
        this.value = value;
        this.body = body;
    }
}

// Facts refer to the initializer in this same body, so a local and its initializer cannot disagree.
export class Known {
    private values: Table<TypedExpression, Value | IntegerOverflow>;
    private standings: Table<TypedExpression, uint32>;
    private locals: Facts<Local, TypedExpression>;
    private outsides: PairIndex;
    private outside: List<KnownOutside>;

    constructor() {
        this.values = new Table<TypedExpression, Value | IntegerOverflow>();
        this.standings = new Table<TypedExpression, uint32>();
        this.locals = new Facts<Local, TypedExpression>();
        this.outsides = new PairIndex();
        this.outside = createList<KnownOutside>();
    }

    mark(): uint32 {
        return this.locals.mark();
    }

    rewind(this: mut<Known>, expressions: uint32, mark: uint32): void {
        while (this.values.count() > expressions) {
            this.values.pop();
            this.standings.pop();
        }
        this.locals.undo(mark);
    }

    initializer(local: LocalId): ExpressionId | null {
        return this.locals.get(local);
    }

    bind(this: mut<Known>, local: LocalId, value: ExpressionId): void {
        this.locals.set(local, value);
    }

    enclose(this: mut<Known>, local: LocalId, value: Value, body: KnownBody | null, standing: uint32): void {
        this.outsides.insert(local.position, 0, rowCount(this.outside));
        appendRow(this.outside, new KnownOutside(value, body, standing));
    }

    private around(local: LocalId): KnownOutside | null {
        const position = this.outsides.lookup(local.position, 0);
        return position === null ? null : rowAt(this.outside, position);
    }

    local(rows: Arena<TypedExpression>, local: LocalId): Value {
        const initializer = this.locals.get(local);
        if (initializer !== null) {
            return this.value(rows, initializer);
        }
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
                if (earlier === null) {
                    return id;
                }
                id = earlier;
            } else if (is<ShortCircuit>(form) && !this.settled(id)) {
                id = this.settled(form.left) ? form.right : form.left;
            } else {
                return id;
            }
        }
        return null;
    }

    localBody(rows: Arena<TypedExpression>, local: LocalId): KnownBody | null {
        const initializer = this.locals.get(local);
        if (initializer !== null) {
            return this.body(rows, initializer);
        }
        const outer = this.around(local);
        return outer === null ? null : outer.body;
    }

    // The body of a function value that was made from an arrow or a declared function.
    body(rows: Arena<TypedExpression>, id: ExpressionId): KnownBody | null {
        let current = id;
        while (true) {
            const row = rows.at(current);
            const meaning = row.meaning;
            if (is<ArrowValue>(meaning)) {
                return meaning.arrow;
            }
            if (is<Required>(meaning)) {
                return meaning.made ? new MadeBody(row.node) : null;
            }
            if (is<FunctionReference>(meaning)) {
                return meaning.target;
            }
            if (is<Transfer>(meaning)) {
                current = meaning.operand;
            } else if (is<Read>(meaning)) {
                const initializer = this.locals.get(meaning.local);
                if (initializer === null) {
                    const outer = this.around(meaning.local);
                    return outer === null ? null : outer.body;
                }
                current = initializer;
            } else {
                return null;
            }
        }
    }

    value(rows: Arena<TypedExpression>, id: ExpressionId): Value {
        const meaning = rows.at(id).meaning;
        if (is<Scalar>(meaning)) {
            return meaning;
        }
        if (is<string>(meaning)) {
            return meaning;
        }
        const value = this.values.at(id);
        return is<IntegerOverflow>(value) ? null : value;
    }

    overflow(id: ExpressionId): IntegerOverflow | null {
        const value = this.values.at(id);
        return is<IntegerOverflow>(value) && this.settled(id) ? value : null;
    }

    constant(rows: Arena<TypedExpression>, id: ExpressionId): Value {
        return this.settled(id) ? this.value(rows, id) : null;
    }

    // An input list must have the same answer before and after evaluation.
    written(rows: Arena<TypedExpression>, id: ExpressionId): Value {
        return this.standings.at(id) === fixed ? this.value(rows, id) : null;
    }

    standing(locals: Locals, local: LocalId): uint32 {
        const initializer = this.locals.get(local);
        if (initializer !== null) {
            return locals.at(local).content.owned() ? this.standings.at(initializer) : varying;
        }
        const outer = this.around(local);
        return outer === null ? varying : outer.standing;
    }

    // It follows all operands. A fault matters only if the selected path reaches it.
    private measure(locals: Locals, meaning: Meaning): uint32 {
        if (is<Scalar>(meaning) || is<string>(meaning) || is<StaticRead>(meaning) || is<OpenNumber>(meaning)) {
            return fixed;
        }
        if (is<ModuleRead | Required>(meaning)) {
            return awaited;
        }
        if (is<Read>(meaning)) {
            return this.standing(locals, meaning.local);
        }
        if (is<Present>(meaning)) {
            return this.standings.at(meaning.source);
        }
        if (is<Tested>(meaning)) {
            return this.standings.at(meaning.subject);
        }
        if (is<Negation>(meaning)) {
            return this.standings.at(meaning.operand);
        }
        if (is<Transfer>(meaning)) {
            return meaning.moving ? varying : this.standings.at(meaning.operand);
        }
        if (is<UnaryCalculation>(meaning)) {
            return this.standings.at(meaning.operand);
        }
        if (is<Conversion>(meaning)) {
            return this.standings.at(meaning.operand);
        }
        if (is<Choice>(meaning)) {
            return joined(this.standings.at(meaning.test), this.both(meaning.yes, meaning.no));
        }
        if (is<Comparison>(meaning)) {
            return this.both(meaning.left, meaning.right);
        }
        if (is<Calculation>(meaning)) {
            return this.both(meaning.left, meaning.right);
        }
        if (is<ShortCircuit>(meaning)) {
            return this.both(meaning.left, meaning.right);
        }
        if (is<OpenCalculation>(meaning)) {
            return meaning.right === null ? this.standings.at(meaning.left) : this.both(meaning.left, meaning.right);
        }
        return varying;
    }

    private both(left: ExpressionId, right: ExpressionId): uint32 {
        return joined(this.standings.at(left), this.standings.at(right));
    }

    // Whether running code has no part in the value.
    settled(id: ExpressionId): boolean {
        return this.standings.at(id) !== varying;
    }

    // Whether only the answer of a request is missing.
    open(rows: Arena<TypedExpression>, id: ExpressionId): boolean {
        return this.standings.at(id) === awaited && this.value(rows, id) === null;
    }

    // The answer of an earlier request.
    learn(this: mut<Known>, id: ExpressionId, value: Scalar): void {
        this.values.exchange(id, value);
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
        if (!is<Read>(read) || !this.settled(id)) {
            return null;
        }
        const source = this.reason(rows, read.local);
        if (source === null) {
            return null;
        }
        return is<ModuleRead | Required>(rows.at(source).meaning) ? source : null;
    }

    record(this: mut<Known>, rows: Arena<TypedExpression>, locals: Locals, meaning: Meaning): void {
        const proof = this.derive(rows, meaning);
        const folded = is<Required>(meaning) && proof !== null && this.standings.at(meaning.operand) === fixed;
        const standing = folded ? fixed : this.measure(locals, meaning);
        this.standings.append(standing);
        this.values.append(proof);
    }

    private derive(rows: Arena<TypedExpression>, meaning: Meaning): Value | IntegerOverflow {
        if (is<Scalar>(meaning) || is<string>(meaning)) {
            return null;
        }
        if (is<ModuleRead>(meaning)) {
            return meaning.value;
        }
        if (is<Required>(meaning)) {
            return this.value(rows, meaning.operand);
        }
        if (is<Read>(meaning)) {
            return this.local(rows, meaning.local);
        }
        if (is<Present>(meaning)) {
            return this.value(rows, meaning.source);
        }
        if (is<Tested>(meaning)) {
            if (meaning.known !== null) {
                return truth(meaning.known);
            }
            const value = meaning.question.retain ? this.value(rows, meaning.subject) : null;
            return value === null ? null : truth(is<string>(value) || !value.kind.same(kindAbsence));
        }
        if (is<Negation>(meaning)) {
            const value = this.test(rows, meaning.operand);
            return value === null ? null : truth(!value);
        }
        if (is<Transfer>(meaning)) {
            return meaning.moving ? null : this.value(rows, meaning.operand);
        }
        if (is<Choice>(meaning)) {
            const value = this.test(rows, meaning.test);
            return value === null ? null : this.value(rows, value ? meaning.yes : meaning.no);
        }
        if (is<ShortCircuit>(meaning)) {
            const value = this.test(rows, meaning.left);
            if (value === null) {
                // A missing constant can be a fault on the left. Only a runtime
                // flag can use the weaker control-flow fact in `flag || true`.
                if (this.settled(meaning.left)) {
                    return null;
                }
                const other = this.test(rows, meaning.right);
                return other !== null && other === meaning.decisive ? truth(other) : null;
            }
            return value === meaning.decisive ? truth(value) : this.value(rows, meaning.right);
        }
        if (is<Comparison>(meaning)) {
            const left = this.value(rows, meaning.left);
            const right = this.value(rows, meaning.right);
            if (left === null || right === null) {
                return null;
            }
            return compared(meaning, left, right);
        }
        if (is<Calculation>(meaning)) {
            const left = this.value(rows, meaning.left);
            const right = this.value(rows, meaning.right);
            if (!is<Scalar>(left) || !is<Scalar>(right)) {
                return null;
            }
            return calculate(meaning.operation, left, right);
        }
        if (is<UnaryCalculation>(meaning)) {
            const operand = this.value(rows, meaning.operand);
            return is<Scalar>(operand) ? calculate(meaning.operation, operand, null) : null;
        }
        if (is<Conversion>(meaning)) {
            const operand = this.value(rows, meaning.operand);
            if (!is<Scalar>(operand)) {
                return null;
            }
            let arithmetic = new Arithmetic();
            const operation = meaning.operation;
            const bits = arithmetic.convert(operand.bits, operation.from, operation.to);
            return bits === null ? null : Scalar.number(operation.to, bits);
        }
        return unknown(meaning);
    }
}
