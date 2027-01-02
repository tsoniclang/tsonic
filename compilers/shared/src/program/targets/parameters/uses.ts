import { PairIndex } from "../../../base/identity/pair-index.js";
import {
    AppendRange,
    Call,
    Cast,
    Coalesce,
    Compare,
    Conditional,
    Construct,
    type ConstructionPart,
    Element,
    type ExpressionKind,
    FunctionValue,
    Initializer,
    Interpolate,
    Negate,
    Prefix,
    Projection,
    Scalar,
    ShortCircuit,
    Start,
    TypeTest,
    Wait,
} from "../../../core/bodies/expressions.js";
import {
    Branch,
    Choose,
    Cursor,
    Declare,
    Destructure,
    Evaluate,
    Loop,
    Offer,
    PatternCheck,
    Protected,
    type Protocol,
    ReturnValue,
    Sequence,
    Split,
    type StatementKind,
    Store,
    ThrowValue,
    Traversal,
    Update,
} from "../../../core/bodies/statements.js";
import type { StatementRef } from "../../../core/bodies/structure.js";
import { type borrow, is, type mut, type uint32 } from "../../../platform/core.js";
import { type List, rowAt, rowCount } from "../../../platform/list.js";
import type { Invocation, SelectedBody } from "../control/bodies.js";
import {
    CopyValue,
    type ItemDelivery,
    type Location,
    MoveValue,
    type Suspension,
    type Use,
} from "../control/events.js";

// What `given` says of a value that goes to a new owner.
export const movesValue: uint32 = 1;
export const copiesWhole: uint32 = 2;
export const copiesPart: uint32 = 3;

// What `formed` says of a value whose text follows from its native type: always, or unless it is a text or a number.
export const typedText: uint32 = 1;
export const typedEquality: uint32 = 2;

// How the bodies use the values of their expressions. Every row is known by body and expression.
export class ValueUses {
    given: PairIndex;
    formed: PairIndex;
    returned: PairIndex;

    constructor() {
        this.given = new PairIndex();
        this.formed = new PairIndex();
        this.returned = new PairIndex();
    }

    collect(this: mut<ValueUses>, body: SelectedBody): void {
        statement(body, this, body.root);
    }
}

function statement(body: SelectedBody, uses: mut<ValueUses>, id: StatementRef): void {
    const row = body.statement(id);
    if (!row.reachable) {
        return;
    }
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = row.kind;
    if (is<Loop<Use>>(node)) {
        nested(body, uses, node.initial);
        value(body, uses, node.test);
        statement(body, uses, node.body);
        nested(body, uses, node.step);
    } else if (is<Traversal<Use, Suspension, ItemDelivery>>(node)) {
        const protocol: borrow<Protocol<Use>> = node.protocol;
        value(body, uses, node.source);
        if (is<Cursor<Use>>(protocol)) {
            value(body, uses, protocol.advance);
        }
        statement(body, uses, node.body);
        value(body, uses, node.close);
    } else {
        inputs(body, uses, node);
        children(body, uses, node);
    }
}

function nested(body: SelectedBody, uses: mut<ValueUses>, id: StatementRef | null): void {
    if (id !== null) {
        statement(body, uses, id);
    }
}

function inputs(body: SelectedBody, uses: mut<ValueUses>, node: StatementKind<Use, Suspension, ItemDelivery>): void {
    if (is<Evaluate<Use>>(node)) {
        value(body, uses, node.value);
    } else if (is<Declare<Use>>(node)) {
        value(body, uses, node.initial);
    } else if (is<Destructure<Use>>(node)) {
        value(body, uses, node.source);
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            value(body, uses, rowAt(node.parts, i).selector);
        }
    } else if (is<PatternCheck<Use>>(node)) {
        value(body, uses, node.limit);
    } else if (is<Store<Use>>(node)) {
        // The place of a store is not read.
        uses.given.insert(body.number, node.place.expression.position, movesValue);
        value(body, uses, node.place);
        value(body, uses, node.value);
    } else if (is<Update<Use>>(node)) {
        uses.given.insert(body.number, node.place.expression.position, movesValue);
        value(body, uses, node.place);
        value(body, uses, node.right);
    } else if (is<Split<Use>>(node)) {
        value(body, uses, node.source);
        value(body, uses, node.at);
    } else if (is<Branch<Use>>(node)) {
        value(body, uses, node.test);
    } else if (is<Choose<Use>>(node)) {
        value(body, uses, node.subject);
        for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
            const arm = rowAt(node.arms, i);
            values(body, uses, arm.keys);
            value(body, uses, arm.guard);
        }
    } else if (is<ReturnValue<Use>>(node)) {
        inspect(body, uses, node.value, true);
    } else if (is<ThrowValue<Use>>(node)) {
        value(body, uses, node.error);
    } else if (is<Offer<Use, Suspension>>(node)) {
        value(body, uses, node.value);
    }
}

function children(body: SelectedBody, uses: mut<ValueUses>, node: StatementKind<Use, Suspension, ItemDelivery>): void {
    if (is<Sequence>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.children); i += 1) {
            statement(body, uses, rowAt(node.children, i));
        }
    } else if (is<Branch<Use>>(node)) {
        statement(body, uses, node.yes);
        nested(body, uses, node.no);
    } else if (is<Choose<Use>>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
            statement(body, uses, rowAt(node.arms, i).body);
        }
        nested(body, uses, node.miss);
    } else if (is<Protected>(node)) {
        statement(body, uses, node.body);
        const handler = node.handler;
        if (handler !== null) {
            statement(body, uses, handler.body);
        }
        nested(body, uses, node.finalizer);
    }
}

function values(body: SelectedBody, uses: mut<ValueUses>, rows: List<Use>): void {
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        value(body, uses, rowAt(rows, i));
    }
}

function typed(body: SelectedBody, uses: mut<ValueUses>, input: Use): void {
    typedValue(body, uses, input, false);
}

function compared(body: SelectedBody, uses: mut<ValueUses>, input: Use): void {
    uses.formed.insert(body.number, input.expression.position, typedEquality);
    value(body, uses, input);
}

function value(body: SelectedBody, uses: mut<ValueUses>, input: Use | null): void {
    inspect(body, uses, input, false);
}

// The selected operand delivers the value of the enclosing expression. A test or a call argument does not.
function typedValue(body: SelectedBody, uses: mut<ValueUses>, input: Use, returned: boolean): void {
    uses.formed.insert(body.number, input.expression.position, typedText);
    inspect(body, uses, input, returned);
}

function inspect(body: SelectedBody, uses: mut<ValueUses>, input: Use | null, returned: boolean): void {
    if (input === null) {
        return;
    }
    const row = body.expression(input.expression);
    if (!row.reachable) {
        return;
    }
    const place: borrow<Location | null> = row.place;
    if (place !== null && is<MoveValue>(input.access)) {
        uses.given.insert(body.number, input.expression.position, movesValue);
    } else if (place !== null && is<CopyValue>(input.access)) {
        const form = rowCount(place.path) === 0 ? copiesWhole : copiesPart;
        uses.given.insert(body.number, input.expression.position, form);
    }
    if (returned) {
        uses.returned.insert(body.number, input.expression.position, 1);
    }
    operands(body, uses, row.kind, returned);
}

function operands(
    body: SelectedBody,
    uses: mut<ValueUses>,
    node: ExpressionKind<Use, Invocation, Suspension>,
    returned: boolean,
): void {
    if (is<Projection<Use>>(node)) {
        value(body, uses, node.base);
        if (is<Element<Use>>(node.part)) {
            value(body, uses, node.part.selector);
        }
    } else if (is<TypeTest<Use>>(node)) {
        typed(body, uses, node.value);
    } else if (is<Cast<Use>>(node)) {
        typed(body, uses, node.value);
    } else if (is<Negate<Use>>(node)) {
        typed(body, uses, node.value);
    } else if (is<Scalar<Use>>(node)) {
        typed(body, uses, node.left);
        if (node.right !== null) {
            typed(body, uses, node.right);
        }
    } else if (is<Compare<Use>>(node)) {
        compared(body, uses, node.left);
        compared(body, uses, node.right);
    } else if (is<Prefix<Use>>(node)) {
        values(body, uses, node.effects);
        inspect(body, uses, node.result, returned);
    } else if (is<Conditional<Use>>(node)) {
        value(body, uses, node.test);
        typedValue(body, uses, node.yes, returned);
        typedValue(body, uses, node.no, returned);
    } else if (is<ShortCircuit<Use>>(node)) {
        inspect(body, uses, node.left, returned);
        inspect(body, uses, node.right, returned);
    } else if (is<Coalesce<Use>>(node)) {
        typedValue(body, uses, node.left, returned);
        typedValue(body, uses, node.fallback, returned);
    } else if (is<Construct<Use>>(node)) {
        construction(body, uses, node);
    } else if (is<Interpolate<Use>>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            typed(body, uses, rowAt(node.parts, i));
        }
    } else if (is<FunctionValue<Use>>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
            typed(body, uses, rowAt(node.captures, i));
        }
    } else if (is<Call<Use, Invocation>>(node)) {
        value(body, uses, node.callee);
        value(body, uses, node.receiver);
        values(body, uses, node.inputs);
    } else if (is<Start<Use>>(node)) {
        value(body, uses, node.task);
    } else if (is<Wait<Use, Suspension>>(node)) {
        value(body, uses, node.task);
    }
}

function construction(body: SelectedBody, uses: mut<ValueUses>, node: Construct<Use>): void {
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part: borrow<ConstructionPart<Use>> = rowAt(node.parts, i);
        if (is<Initializer<Use>>(part)) {
            value(body, uses, part.value);
        } else if (is<AppendRange<Use>>(part)) {
            value(body, uses, part.source);
        } else {
            value(body, uses, part.source);
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                value(body, uses, rowAt(part.fields, j).value);
            }
        }
    }
}
