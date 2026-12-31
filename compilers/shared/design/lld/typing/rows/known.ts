/** [lld]
 * Owns: Closed scalar facts for tests, shifts and immutable locals
 * Excludes: Executing a user function
 * Fold only a known scalar with its checked operation. Text may be a closed argument but has no
 * NumericBits. A pending term is not a zero or a reason to skip checking an operand.
 * Classify the constructor operand by the ordinary scalar rule before
 * optimization. A static parameter waiting for substitution is pending.
 * An ordinary input, field or call remains dynamic even when inlined.
 * A closed float operand retains its domain and exact bits, including
 * signed zero. This does not extend the domains of static parameters.
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import type { NumericBits } from "../../platform/bits.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { IntegerOverflow } from "../../types/domains/arithmetic.js";
import { Scalar } from "../../types/domains/value.js";
import { type KnownBody, type ExpressionId, type Meaning, type TypedExpression } from "./expressions.js";
import type { LocalId, Locals } from "./locals.js";

export type Value = Scalar | string | null;

export class Known {
    constructor() {
        design();
    }

    mark(): uint32 {
        design();
    }

    rewind(this: mut<Known>, expressions: uint32, mark: uint32): void {
        design();
    }

    initializer(local: LocalId): ExpressionId | null {
        design();
    }

    bind(this: mut<Known>, local: LocalId, value: ExpressionId): void {
        design();
    }

    enclose(this: mut<Known>, local: LocalId, value: Value, body: KnownBody | null, standing: uint32): void {
        design();
    }

    local(rows: Arena<TypedExpression>, local: LocalId): Value {
        design();
    }

    reason(rows: Arena<TypedExpression>, local: LocalId): ExpressionId | null {
        design();
    }

    localBody(rows: Arena<TypedExpression>, local: LocalId): KnownBody | null {
        design();
    }

    body(rows: Arena<TypedExpression>, id: ExpressionId): KnownBody | null {
        design();
    }

    value(rows: Arena<TypedExpression>, id: ExpressionId): Value {
        design();
    }

    /** [lld]
     * Read the outcome recorded for this expression itself. On constant operands record
     * Calculation.calculate once with the full operation. Keep an IntegerOverflow instead
     * of a scalar, even if the expression is in an untaken arm. It cannot supply bits to
     * its parent. An unknown operand or a normal fault supplies no overflow. Respect
     * speculative marks and rewinds. Never use flow narrowing to invent a constant.
     */
    overflow(id: ExpressionId): IntegerOverflow | null {
        design();
    }

    constant(rows: Arena<TypedExpression>, id: ExpressionId): Value {
        design();
    }

    written(rows: Arena<TypedExpression>, id: ExpressionId): Value {
        design();
    }

    standing(locals: Locals, local: LocalId): uint32 {
        design();
    }

    settled(id: ExpressionId): boolean {
        design();
    }

    open(rows: Arena<TypedExpression>, id: ExpressionId): boolean {
        design();
    }

    learn(this: mut<Known>, id: ExpressionId, value: Scalar | string): void {
        design();
    }

    bits(rows: Arena<TypedExpression>, id: ExpressionId): NumericBits | null {
        design();
    }

    test(rows: Arena<TypedExpression>, id: ExpressionId): boolean | null {
        design();
    }

    deferred(rows: Arena<TypedExpression>, id: ExpressionId): ExpressionId | null {
        design();
    }

    record(this: mut<Known>, rows: Arena<TypedExpression>, locals: Locals, meaning: Meaning): void {
        design();
    }
}
