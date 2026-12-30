import type { WrappingOperator } from "../../names/declarations/core.js";
import type { Primitive } from "../../names/declarations/standard.js";
import type { Apply } from "../calls/application.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import type { Subscript } from "../collections/arrays.js";
import type { TypedRows } from "../rows/body.js";
import { type Fork, forked } from "../context/narrowing.js";
import { move, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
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
        this.request = request;
        this.unary = unary;
    }
}

// A bare number has no effects and can wait until the other operand supplies its domain.
export class Pair implements ImplicitlyCopyable {
    readonly request: Request;
    readonly data: Binary;
    readonly rightFirst: boolean;
    readonly second: Expectation;

    constructor(request: Request, data: Binary, rightFirst: boolean, second: Expectation) {
        this.request = request;
        this.data = data;
        this.rightFirst = rightFirst;
        this.second = second;
    }
}

export class Joined implements ImplicitlyCopyable {
    readonly pair: Pair;
    readonly first: ExpressionId;

    constructor(pair: Pair, first: ExpressionId) {
        this.pair = pair;
        this.first = first;
    }
}

// The parts of a template.
export class Weave implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly count: uint32;

    constructor(node: NodeId, count: uint32) {
        this.node = node;
        this.count = count;
    }
}

export class Alternatives implements ImplicitlyCopyable {
    readonly request: Request;
    readonly rightFirst: boolean;

    constructor(request: Request, rightFirst: boolean) {
        this.request = request;
        this.rightFirst = rightFirst;
    }
}

// An array with its elements in brackets.
export class Listed implements ImplicitlyCopyable {
    readonly request: Request;
    readonly data: ArrayLiteral;

    constructor(request: Request, data: ArrayLiteral) {
        this.request = request;
        this.data = data;
    }
}

// The first element that is more than a number. Its type is the type of all elements.
export class FirstElement implements ImplicitlyCopyable {
    readonly array: Listed;
    readonly position: uint32;

    constructor(array: Listed, position: uint32) {
        this.array = array;
        this.position = position;
    }
}

// The elements of an array literal that waits for its place. `last` is the one whose value has just come.
export class Elements implements ImplicitlyCopyable {
    readonly request: Request;
    readonly last: uint32 | null;

    constructor(request: Request, last: uint32 | null) {
        this.request = request;
        this.last = last;
    }
}

// The end of a call that had to be found. Its array literals are made.
export class Settle implements ImplicitlyCopyable {
    constructor() {}
}

// `callee` is the whole member expression.
export class Method implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly callee: NodeId;
    readonly name: NodeId;

    readonly preview: NodeId | null;

    constructor(invocation: Invocation, callee: NodeId, name: NodeId, preview: NodeId | null) {
        this.preview = preview;
        this.invocation = invocation;
        this.callee = callee;
        this.name = name;
    }
}

// Overloads may have different receiver modes. Keep only the mode of the winner.
export class ReceiverChoice implements ImplicitlyCopyable {
    readonly method: Method;
    readonly receiver: NodeId;
    readonly extension: boolean;

    constructor(method: Method, receiver: NodeId, extension: boolean) {
        this.method = method;
        this.receiver = receiver;
        this.extension = extension;
    }
}

// The callee is a value.
export class Through implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly callee: NodeId;

    constructor(invocation: Invocation, callee: NodeId) {
        this.invocation = invocation;
        this.callee = callee;
    }
}

// Infer the element from the first input. A null primitive denotes whole-place replacement.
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
        this.invocation = invocation;
        this.declaration = declaration;
        this.type = type;
        this.rightFirst = rightFirst;
        this.first = first;
    }
}

export class FirstInput implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly type: TypeId | null;
    readonly primitive: Primitive | null;

    constructor(invocation: Invocation, type: TypeId | null, primitive: Primitive | null) {
        this.invocation = invocation;
        this.type = type;
        this.primitive = primitive;
    }
}

// Check the typed arm first when the other arm is written only in literals.
export class Otherwise implements ImplicitlyCopyable {
    readonly request: Request;
    readonly yes: boolean;
    readonly peer: boolean;

    constructor(request: Request, yes: boolean, peer: boolean) {
        this.request = request;
        this.yes = yes;
        this.peer = peer;
    }
}

export class Then implements ImplicitlyCopyable {
    readonly first: Request;
    readonly second: Otherwise;

    constructor(first: Request, second: Otherwise) {
        this.first = first;
        this.second = second;
    }
}

// Each arm sees its own incoming facts. An enclosing condition can still tell the two answers apart.
export class Arms {
    private readonly incoming: Fork;
    private answers: Fork;
    private readonly site: Span;
    private reached: boolean;
    // Whether control reached the test and went on after it.
    private readonly entered: boolean;
    // Whether an arm leads to what follows.
    private continues: boolean;

    constructor(context: mut<Context>, rows: TypedRows, test: ExpressionId, reports: mut<Reports>) {
        const site = context.bindings.syntax().span(rows.expressions.at(test).node);
        const incoming = context.flow.split(rows, test, context.headers.editTypes(), site, reports);
        this.site = site;
        this.reached = false;
        this.entered = context.exits.active;
        this.continues = false;
        this.answers = forked(incoming.yes.mark);
        this.incoming = move(incoming);
    }

    enter(this: mut<Arms>, context: mut<Context>, yes: boolean): void {
        this.reached = this.incoming.enter(context.flow.facts, yes);
        context.exits.active = this.reached && this.entered;
    }

    private take(this: mut<Arms>, context: mut<Context>, answer: boolean, reports: mut<Reports>): void {
        if (answer) {
            context.flow.collect(this.answers.yes, context.headers.editTypes(), this.site, reports);
        } else {
            context.flow.collect(this.answers.no, context.headers.editTypes(), this.site, reports);
        }
    }

    short(this: mut<Arms>, context: mut<Context>, decisive: boolean, reports: mut<Reports>): void {
        if (this.incoming.enter(context.flow.facts, decisive)) {
            this.continues = true;
            this.take(context, decisive, reports);
        }
        this.enter(context, !decisive);
    }

    capture(this: mut<Arms>, context: mut<Context>, rows: TypedRows, id: ExpressionId, reports: mut<Reports>): void {
        // An arm that never returns leaves nothing behind.
        if (!this.reached || (this.entered && !context.exits.active)) {
            return;
        }
        this.continues = true;
        const arm = context.flow.split(rows, id, context.headers.editTypes(), this.site, reports);
        if (arm.enter(context.flow.facts, true)) {
            this.take(context, true, reports);
        }
        if (arm.enter(context.flow.facts, false)) {
            this.take(context, false, reports);
        }
    }

    finish(this: owned<Arms>, context: mut<Context>, id: ExpressionId, reports: mut<Reports>): void {
        context.exits.active = this.entered && this.continues;
        const empty = forked(0);
        const answers = move(this.answers);
        this.answers = move(empty);
        context.flow.remember(id, move(answers), context.headers.editTypes(), this.site, reports);
    }
}

// `code<F>(…)`: the function type, and the type of the argument.
export class MadeForm implements ImplicitlyCopyable {
    readonly form: TypeId;
    readonly argument: TypeId;

    constructor(form: TypeId, argument: TypeId) {
        this.form = form;
        this.argument = argument;
    }
}

export class Require implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly first: uint32;
    // Null for `comptime(…)`.
    readonly made: MadeForm | null;

    constructor(node: NodeId, first: uint32, made: MadeForm | null) {
        this.node = node;
        this.first = first;
        this.made = made;
    }
}

// An operand that has its value already.
export class Ready implements ImplicitlyCopyable {
    readonly id: ExpressionId;

    constructor(id: ExpressionId) {
        this.id = id;
    }
}

// What stands in brackets after a value.
export class Selector implements ImplicitlyCopyable {
    readonly request: Request;
    readonly index: NodeId;

    readonly trusted: boolean;

    constructor(request: Request, index: NodeId, trusted: boolean) {
        this.trusted = trusted;
        this.request = request;
        this.index = index;
    }
}

// A record literal: which record it is, or which member of a union.
export class Contest implements ImplicitlyCopyable {
    readonly request: Request;
    readonly data: RecordLiteral;

    constructor(request: Request, data: RecordLiteral) {
        this.request = request;
        this.data = data;
    }
}

// The sources of a record literal, which are typed for their names before a member of the union is chosen.
export class Sources implements ImplicitlyCopyable {
    readonly literal: Contest;

    constructor(literal: Contest) {
        this.literal = literal;
    }
}

// The values of a record literal. Without a type they say which one it is.
export class Gathered implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly data: RecordLiteral;
    readonly record: TypeId | null;

    constructor(node: NodeId, data: RecordLiteral, record: TypeId | null) {
        this.node = node;
        this.data = data;
        this.record = record;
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
