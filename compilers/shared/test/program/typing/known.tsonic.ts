import { Id } from "../../../src/base/identity/id.js";
import { domainInt32 } from "../../../src/names/declarations/standard.js";
import { NumericBits } from "../../../src/platform/bits.js";
import { type mut, type uint32 } from "../../../src/platform/core.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { opDivide } from "../../../src/syntax/tokens/operators.js";
import { modeWrapping, NumericOperation, relationLess } from "../../../src/types/domains/operators.js";
import { ownedPassing, readPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { Scalar, truth } from "../../../src/types/domains/value.js";
import { TypedRows } from "../../../src/typing/rows/body.js";
import {
    Calculation,
    Choice,
    Comparison,
    type ExpressionId,
    Negation,
    Read,
    ShortCircuit,
} from "../../../src/typing/rows/expressions.js";
import { Local } from "../../../src/typing/rows/locals.js";

function number(rows: mut<TypedRows>, value: uint32): ExpressionId {
    const scalar = Scalar.number(domainInt32, new NumericBits(0, 0, 0, value));
    return rows.expression(new Id<Node>(0), new Id<TypeRow>(0), scalar);
}

export function lessThan(): boolean | null {
    let rows = new TypedRows();
    const left = number(rows, 1);
    const right = number(rows, 2);
    const node = new Id<Node>(1);
    const logical = new Id<TypeRow>(1);
    const compare = rows.expression(node, logical, new Comparison(relationLess, domainInt32, left, right));
    const local = rows.locals.declare(node, new Local(node, "ok", logical, ownedPassing, false));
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
    const result = rows.expression(
        new Id<Node>(1),
        new Id<TypeRow>(0),
        new Calculation(division, left, right, divisor === 0),
    );
    return rows.known.value(rows.expressions, result) !== null;
}

export function staticChoice(runtime: boolean, loan: boolean): boolean {
    let rows = new TypedRows();
    const node = new Id<Node>(0);
    const type = new Id<TypeRow>(0);
    const param = rows.locals.input(new Local(node, "input", type, ownedPassing, false));
    const test = rows.expression(node, new Id<TypeRow>(1), truth(true));
    const first = number(rows, 12);
    const zero = number(rows, 0);
    const division = new NumericOperation(opDivide, domainInt32, modeWrapping);
    const other = runtime
        ? rows.expression(node, type, new Read(param))
        : rows.expression(node, type, new Calculation(division, first, zero, true));
    const choice = rows.expression(node, type, new Choice(test, first, other));
    const local = rows.locals.declare(node, new Local(node, "count", type, loan ? readPassing : ownedPassing, false));
    rows.known.bind(local, choice);
    const read = rows.expression(node, type, new Read(local));
    return rows.known.constant(rows.expressions, read) !== null;
}
