import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Target } from "../operations/call.js";
import {
    type ArmValue,
    type ExpressionKind,
    type Field,
    type SharedField,
    type ThroughLoan,
    AppendRange,
    Call,
    Cast,
    Coalesce,
    Compare,
    Conditional,
    Construct,
    Element,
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
} from "./expressions.js";
import {
    type Child,
    type ExpressionRow,
    type OpenQuotation,
    OpenScalar,
    type Pause,
    type StatementRow,
} from "./links.js";
import {
    type StatementKind,
    type Protocol,
    Branch,
    Choose,
    Cursor,
    Declare,
    Destructure,
    Evaluate,
    Loop,
    Offer,
    PatternCheck,
    ReturnValue,
    Split,
    Store,
    ThrowValue,
    Traversal,
    Update,
} from "./statements.js";
import type { Point } from "./structure.js";

function optional(out: mut<List<Child>>, value: Child | null): void {
    if (value !== null) {
        appendRow(out, value);
    }
}

function group(out: mut<List<Child>>, values: List<Child>): void {
    for (let i: uint32 = 0; i < rowCount(values); i += 1) {
        appendRow(out, rowAt(values, i));
    }
}

function construction(out: mut<List<Child>>, value: Construct<Child>): void {
    for (let i: uint32 = 0; i < rowCount(value.parts); i += 1) {
        const part = rowAt(value.parts, i);
        if (is<Initializer<Child>>(part)) {
            appendRow(out, part.value);
        } else if (is<AppendRange<Child>>(part)) {
            appendRow(out, part.source);
        } else {
            appendRow(out, part.source);
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                appendRow(out, rowAt(part.fields, j).value);
            }
        }
    }
}

export function expressionInputs(row: ExpressionRow): List<Child> {
    let out = createList<Child>();
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
    if (is<Projection<Child>>(kind)) {
        appendRow(out, kind.base);
        const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = kind.part;
        if (is<Element<Child>>(part)) {
            appendRow(out, part.selector);
        }
    } else if (is<TypeTest<Child>>(kind)) {
        appendRow(out, kind.value);
    } else if (is<Cast<Child>>(kind)) {
        appendRow(out, kind.value);
    } else if (is<Scalar<Child>>(kind)) {
        appendRow(out, kind.left);
        optional(out, kind.right);
    } else if (is<OpenScalar>(kind)) {
        appendRow(out, kind.left);
        optional(out, kind.right);
    } else if (is<Negate<Child>>(kind)) {
        appendRow(out, kind.value);
    } else if (is<Compare<Child>>(kind)) {
        appendRow(out, kind.left);
        appendRow(out, kind.right);
    } else if (is<Prefix<Child>>(kind)) {
        group(out, kind.effects);
        appendRow(out, kind.result);
    } else if (is<Conditional<Child>>(kind)) {
        appendRow(out, kind.test);
        appendRow(out, kind.yes);
        appendRow(out, kind.no);
    } else if (is<ShortCircuit<Child>>(kind)) {
        appendRow(out, kind.left);
        appendRow(out, kind.right);
    } else if (is<Coalesce<Child>>(kind)) {
        appendRow(out, kind.left);
        appendRow(out, kind.fallback);
    } else if (is<Construct<Child>>(kind)) {
        construction(out, kind);
    } else if (is<Interpolate<Child>>(kind)) {
        group(out, kind.parts);
    } else if (is<FunctionValue<Child>>(kind)) {
        group(out, kind.captures);
    } else if (is<Call<Child, Target>>(kind)) {
        optional(out, kind.callee);
        optional(out, kind.receiver);
        group(out, kind.inputs);
    } else if (is<Start<Child>>(kind)) {
        appendRow(out, kind.task);
    } else if (is<Wait<Child, Pause>>(kind)) {
        appendRow(out, kind.task);
    }
    return move(out);
}

export function statementInputs(row: StatementRow): List<Child> {
    let out = createList<Child>();
    const kind: borrow<StatementKind<Child, Pause, Point>> = row.kind;
    if (is<Evaluate<Child>>(kind)) {
        appendRow(out, kind.value);
    } else if (is<Declare<Child>>(kind)) {
        optional(out, kind.initial);
    } else if (is<Destructure<Child>>(kind)) {
        appendRow(out, kind.source);
        for (let i: uint32 = 0; i < rowCount(kind.parts); i += 1) {
            optional(out, rowAt(kind.parts, i).selector);
        }
    } else if (is<PatternCheck<Child>>(kind)) {
        appendRow(out, kind.limit);
    } else if (is<Store<Child>>(kind)) {
        appendRow(out, kind.place);
        appendRow(out, kind.value);
    } else if (is<Update<Child>>(kind)) {
        appendRow(out, kind.place);
        appendRow(out, kind.right);
    } else if (is<Split<Child>>(kind)) {
        appendRow(out, kind.source);
        appendRow(out, kind.at);
    } else if (is<Branch<Child>>(kind)) {
        appendRow(out, kind.test);
    } else if (is<Choose<Child>>(kind)) {
        appendRow(out, kind.subject);
        for (let i: uint32 = 0; i < rowCount(kind.arms); i += 1) {
            const arm = rowAt(kind.arms, i);
            group(out, arm.keys);
            optional(out, arm.guard);
        }
    } else if (is<Loop<Child>>(kind)) {
        optional(out, kind.test);
    } else if (is<Traversal<Child, Pause, Point>>(kind)) {
        appendRow(out, kind.source);
        const protocol: borrow<Protocol<Child>> = kind.protocol;
        if (is<Cursor<Child>>(protocol)) {
            appendRow(out, protocol.advance);
        }
        optional(out, kind.close);
    } else if (is<ReturnValue<Child>>(kind)) {
        optional(out, kind.value);
    } else if (is<ThrowValue<Child>>(kind)) {
        appendRow(out, kind.error);
    } else if (is<Offer<Child, Pause>>(kind)) {
        appendRow(out, kind.value);
    }
    return move(out);
}
