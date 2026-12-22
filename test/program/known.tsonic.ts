import { Id } from "../../src/base/id.js";
import { domainInt32 } from "../../src/names/standard.js";
import { NumericBits } from "../../src/platform/bits.js";
import { type mut, type uint32 } from "../../src/platform/core.js";
import type { Node } from "../../src/syntax/node.js";
import { opDivide } from "../../src/syntax/operators.js";
import { modeWrapping, NumericOperation, relationLess } from "../../src/types/operators.js";
import type { TypeRow } from "../../src/types/type-rows.js";
import { Scalar, truth } from "../../src/types/value.js";
import { TypedRows } from "../../src/typing/body.js";
import { Calculation, Comparison, type ExpressionId, Negation, Read, ShortCircuit } from "../../src/typing/expressions.js";
import type { Local } from "../../src/typing/locals.js";

function number(rows: mut<TypedRows>, value: uint32): ExpressionId {
    const scalar = Scalar.number(domainInt32, new NumericBits(0, value));
    return rows.expression(new Id<Node>(0), new Id<TypeRow>(0), scalar);
}

export function lessThan(): boolean | null {
    let rows = new TypedRows();
    const left = number(rows, 1);
    const right = number(rows, 2);
    const node = new Id<Node>(1);
    const logical = new Id<TypeRow>(1);
    const compare = rows.expression(node, logical, new Comparison(relationLess, domainInt32, left, right));
    const local = new Id<Local>(0);
    rows.known.bind(local, compare);
    const value = rows.expression(new Id<Node>(2), logical, new Read(local));
    const result = rows.expression(new Id<Node>(3), logical, new Negation(value));
    return rows.known.test(rows.expressions, result);
}

export function either(left: boolean): boolean | null {
    let rows = new TypedRows();
    const logical = new Id<TypeRow>(1);
    const test = rows.expression(new Id<Node>(1), logical, truth(left));
    const input = rows.expression(new Id<Node>(2), logical, new Read(new Id<Local>(0)));
    const output = rows.expression(new Id<Node>(3), logical, new ShortCircuit(true, test, input));
    return rows.known.test(rows.expressions, output);
}

export function canDivideBy(divisor: uint32): boolean {
    let rows = new TypedRows();
    const left = number(rows, 12);
    const right = number(rows, divisor);
    const division = new NumericOperation(opDivide, domainInt32, modeWrapping);
    const result = rows.expression(new Id<Node>(1), new Id<TypeRow>(0), new Calculation(division, left, right, divisor === 0));
    return rows.known.value(rows.expressions, result) !== null;
}
