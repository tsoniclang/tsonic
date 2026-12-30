/** [lld]
 * Owns: Pending requests, forks and continuing edges on the shared expression stack
 * Excludes: Selection rules
 */

import { design } from "../../design.js";
import type { WrappingOperator } from "../../names/declarations/core.js";
import type { Primitive } from "../../names/declarations/standard.js";
import type { Apply } from "../calls/application.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Subscript } from "../collections/arrays.js";
import type { TypedRows } from "../rows/body.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { ArrayLiteral, Binary, RecordLiteral, Unary } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Invocation } from "../calls/calls.js";
import type { LiteralInput } from "../values/literals.js";
import type { Context, Expectation } from "../context/context.js";
import type { ExpressionId } from "../rows/expressions.js";
import type { SelectField } from "../collections/members.js";
import type { Request } from "../choices/operands.js";

export class Prefix implements ImplicitlyCopyable {
    readonly request: Request;
    readonly unary: Unary;

    constructor(request: Request, unary: Unary) {
        design();
    }
}

export class Pair implements ImplicitlyCopyable {
    readonly request: Request;
    readonly data: Binary;
    readonly rightFirst: boolean;
    readonly second: Expectation;

    constructor(request: Request, data: Binary, rightFirst: boolean, second: Expectation) {
        design();
    }
}

export class Joined implements ImplicitlyCopyable {
    readonly pair: Pair;
    readonly first: ExpressionId;

    constructor(pair: Pair, first: ExpressionId) {
        design();
    }
}

export class Weave implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly count: uint32;

    constructor(node: NodeId, count: uint32) {
        design();
    }
}

export class Alternatives implements ImplicitlyCopyable {
    readonly request: Request;
    readonly rightFirst: boolean;

    constructor(request: Request, rightFirst: boolean) {
        design();
    }
}

export class Listed implements ImplicitlyCopyable {
    readonly request: Request;
    readonly data: ArrayLiteral;

    constructor(request: Request, data: ArrayLiteral) {
        design();
    }
}

export class FirstElement implements ImplicitlyCopyable {
    readonly array: Listed;
    readonly position: uint32;

    constructor(array: Listed, position: uint32) {
        design();
    }
}

export class Elements implements ImplicitlyCopyable {
    readonly request: Request;
    readonly last: uint32 | null;

    constructor(request: Request, last: uint32 | null) {
        design();
    }
}

export class Settle implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class Method implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly callee: NodeId;
    readonly name: NodeId;

    readonly preview: NodeId | null;

    constructor(invocation: Invocation, callee: NodeId, name: NodeId, preview: NodeId | null) {
        design();
    }
}

export class ReceiverChoice implements ImplicitlyCopyable {
    readonly method: Method;
    readonly receiver: NodeId;
    readonly extension: boolean;

    constructor(method: Method, receiver: NodeId, extension: boolean) {
        design();
    }
}

export class Through implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly callee: NodeId;

    constructor(invocation: Invocation, callee: NodeId) {
        design();
    }
}

/** [lld] Infer a bare operand from its peer. Retain the written order of both inputs for lowering. */
export class WrappingInput implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly declaration: WrappingOperator;
    readonly type: TypeId | null;
    readonly rightFirst: boolean;
    readonly first: ExpressionId | null;

    constructor(
        invocation: Invocation,
        declaration: WrappingOperator,
        type: TypeId | null,
        rightFirst: boolean,
        first: ExpressionId | null,
    ) {
        design();
    }
}

export class FirstInput implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly type: TypeId | null;
    readonly primitive: Primitive | null;

    constructor(invocation: Invocation, type: TypeId | null, primitive: Primitive | null) {
        design();
    }
}

export class Otherwise implements ImplicitlyCopyable {
    readonly request: Request;
    readonly yes: boolean;
    readonly peer: boolean;

    constructor(request: Request, yes: boolean, peer: boolean) {
        design();
    }
}

export class Then implements ImplicitlyCopyable {
    readonly first: Request;
    readonly second: Otherwise;

    constructor(first: Request, second: Otherwise) {
        design();
    }
}

export class Arms {
    constructor(context: mut<Context>, rows: TypedRows, test: ExpressionId, reports: mut<Reports>) {
        design();
    }

    enter(this: mut<Arms>, context: mut<Context>, yes: boolean): void {
        design();
    }

    short(this: mut<Arms>, context: mut<Context>, decisive: boolean, reports: mut<Reports>): void {
        design();
    }

    capture(this: mut<Arms>, context: mut<Context>, rows: TypedRows, id: ExpressionId, reports: mut<Reports>): void {
        design();
    }

    finish(this: owned<Arms>, context: mut<Context>, id: ExpressionId, reports: mut<Reports>): void {
        design();
    }
}

export class MadeForm implements ImplicitlyCopyable {
    readonly form: TypeId;
    readonly argument: TypeId;

    constructor(form: TypeId, argument: TypeId) {
        design();
    }
}

export class Require implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly first: uint32;
    readonly made: MadeForm | null;

    constructor(node: NodeId, first: uint32, made: MadeForm | null) {
        design();
    }
}

export class Ready implements ImplicitlyCopyable {
    readonly id: ExpressionId;

    constructor(id: ExpressionId) {
        design();
    }
}

export class Selector implements ImplicitlyCopyable {
    readonly request: Request;
    readonly index: NodeId;

    readonly trusted: boolean;

    constructor(request: Request, index: NodeId, trusted: boolean) {
        design();
    }
}

export class Contest implements ImplicitlyCopyable {
    readonly request: Request;
    readonly data: RecordLiteral;

    constructor(request: Request, data: RecordLiteral) {
        design();
    }
}

export class Sources implements ImplicitlyCopyable {
    readonly literal: Contest;

    constructor(literal: Contest) {
        design();
    }
}

export class Gathered implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly data: RecordLiteral;
    readonly record: TypeId | null;

    constructor(node: NodeId, data: RecordLiteral, record: TypeId | null) {
        design();
    }
}

export type Task =
    | Ready
    | Contest
    | Sources
    | Gathered
    | Selector
    | FirstElement
    | Elements
    | Settle
    | Require
    | Subscript
    | Then
    | Otherwise
    | WrappingInput
    | FirstInput
    | ReceiverChoice
    | Method
    | Through
    | Request
    | LiteralInput
    | SelectField
    | Prefix
    | Pair
    | Joined
    | Weave
    | Alternatives
    | Apply;
