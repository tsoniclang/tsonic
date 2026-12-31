import { Id } from "../../src/base/identity/id.js";
import { BindingRef, ExpressionRef, StatementRef, type Point } from "../../src/core/bodies/structure.js";
import {
    Call,
    Compare,
    Conditional,
    Construct,
    Projection,
    Read,
    Scalar,
    Wait,
    Negate,
    Literal,
    ShortCircuit,
    TypeTest,
} from "../../src/core/bodies/expressions.js";
import {
    Branch,
    Choose,
    Declare,
    Destructure,
    Loop,
    PatternCheck,
    Protected,
    ReturnValue,
    Sequence,
    Store,
    Traversal,
    Update,
} from "../../src/core/bodies/statements.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../src/platform/list.js";
import type { Assembly } from "../../src/program/rows/program.js";
import {
    Host,
    type Binding,
    type Expression,
    type Invocation,
    type SelectedBody,
    type Statement,
} from "../../src/program/targets/control/bodies.js";
import type { Cleanup } from "../../src/program/targets/control/cleanup.js";
import {
    type Event,
    type ItemDelivery,
    Outcomes,
    Path,
    type Suspension,
    type Use,
} from "../../src/program/targets/control/events.js";
import {
    ById,
    type Choice,
    type Entry,
    select,
    type Selection,
    SelectionIssue,
} from "../../src/program/targets/control/select.js";

// Only the counts come from the input. Read every row through the selected
// body with its own stamp, including references carried by its children.
export class Sample {
    readonly selection: Selection;
    readonly number: uint32;
    readonly statements: uint32;
    readonly expressions: uint32;

    constructor(selection: owned<Selection>, number: uint32, statements: uint32, expressions: uint32) {
        this.selection = move(selection);
        this.number = number;
        this.statements = statements;
        this.expressions = expressions;
    }

    body(): borrow<SelectedBody, this> {
        return this.selection.body(this.number, new Host());
    }
}

export function sample(assembly: mut<Assembly>, name: string): Sample {
    for (let i: uint32 = 0; i < assembly.program.entries(); i += 1) {
        const entry = assembly.program.entry(i);
        if (entry.name !== name) {
            continue;
        }
        const id = entry.instance;
        let choices = createList<Choice>();
        appendRow<Choice>(choices, new ById(new Id<Entry>(i)));
        const selected = select(assembly, choices);
        if (is<SelectionIssue>(selected)) {
            throw new Error(selected.reason);
        }
        const tree = assembly.program.instance(id).code.body.structure();
        return new Sample(move(selected), id.position, rowCount(tree.statements), rowCount(tree.expressions));
    }
    throw new Error("Missing test entry");
}

export function statementAt(rows: Sample, at: uint32): borrow<Statement, rows> {
    const body = rows.body();
    return body.statement(new StatementRef(body.owner, at));
}

export function expressionAt(rows: Sample, at: uint32): borrow<Expression, rows> {
    const body = rows.body();
    return body.expression(new ExpressionRef(body.owner, at));
}

export function bindingAt(rows: Sample, ref: BindingRef): borrow<Binding, rows> {
    return rows.body().binding(ref);
}

export function observed(rows: Sample, use: Use): borrow<Expression, rows> {
    return rows.body().expression(use.expression);
}

export function cleanupOf(rows: Sample, all: boolean): Cleanup {
    const body = rows.body();
    let retain = createList<BindingRef>();
    if (all) {
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            appendRow(retain, new BindingRef(body.owner, i));
        }
    }
    return body.cleanup(retain, null);
}

export function statementKind(row: Statement): string {
    if (is<Sequence>(row.kind)) {
        return "sequence";
    }
    if (is<Loop<Use>>(row.kind)) {
        return "loop";
    }
    if (is<Traversal<Use, Suspension, ItemDelivery>>(row.kind)) {
        return "traversal";
    }
    if (is<Branch<Use>>(row.kind)) {
        return "branch";
    }
    if (is<Choose<Use>>(row.kind)) {
        return "switch";
    }
    if (is<Declare<Use>>(row.kind)) {
        return "declare";
    }
    if (is<Destructure<Use>>(row.kind)) {
        return "destructure";
    }
    if (is<PatternCheck<Use>>(row.kind)) {
        return "bound";
    }
    if (is<Protected>(row.kind)) {
        return "protected";
    }
    if (is<Store<Use>>(row.kind)) {
        return "store";
    }
    if (is<Update<Use>>(row.kind)) {
        return "update";
    }
    return is<ReturnValue<Use>>(row.kind) ? "return" : "other";
}

export function expressionKind(row: Expression): string {
    if (is<Call<Use, Invocation>>(row.kind)) {
        return "call";
    }
    if (is<Wait<Use, Suspension>>(row.kind)) {
        return "wait";
    }
    if (is<Construct<Use>>(row.kind)) {
        return "construct";
    }
    if (is<Projection<Use>>(row.kind)) {
        return "projection";
    }
    if (is<Compare<Use>>(row.kind)) {
        return "compare";
    }
    if (is<TypeTest<Use>>(row.kind)) {
        return "type";
    }
    if (is<Scalar<Use>>(row.kind)) {
        return "scalar";
    }
    if (is<Conditional<Use>>(row.kind)) {
        return "conditional";
    }
    if (is<ShortCircuit<Use>>(row.kind)) {
        return "short";
    }
    if (is<Negate<Use>>(row.kind)) {
        return "negate";
    }
    if (is<Literal>(row.kind)) {
        return "literal";
    }
    return is<Read>(row.kind) ? "read" : "other";
}

export function hasFailure(event: Event): boolean {
    return is<Outcomes>(event.outcomes) && is<Path>(event.outcomes.failed);
}

export function decided(event: Event): boolean {
    return is<Outcomes>(event.outcomes) && event.outcomes.yes !== null && event.outcomes.no !== null;
}

export function isExpression(point: Point): boolean {
    return is<ExpressionRef>(point.node);
}

export function candidateNames(row: Expression): List<string> {
    let parts = createList<string>();
    for (let i: uint32 = 0; i < row.names.count(); i += 1) {
        const exact = row.names.authored(i);
        if (exact !== null) {
            appendRow(parts, "=");
            appendRow(parts, exact);
        } else {
            appendRow(parts, "+");
            const words = row.names.words(i);
            for (let j: uint32 = 0; j < rowCount(words); j += 1) {
                appendRow(parts, rowAt(words, j));
            }
        }
    }
    return move(parts);
}
