import {
    type Suggestion,
    fieldNames,
    elementNames,
    armNames,
    valueRole,
    resultRole,
    argumentRole,
    receiverRole,
    captureRole,
    environmentRole,
    callbackRole,
    groupRole,
    sequenceRole,
    conditionRole,
    fieldRole,
    errorRole,
    liveRole,
    savedReceiverRole,
    capturedReceiverRole,
    previousRole,
    nextRole,
    indexRole,
    branchRole,
} from "../../src/program/targets/selection/suggestions.js";
import { Id } from "../../src/base/identity/id.js";
import { BindingRef, ExpressionRef, StatementRef, type Point } from "../../src/core/bodies/structure.js";
import {
    Call,
    Compare,
    Conditional,
    Construct,
    Projection,
    Field,
    ArmValue,
    Element,
    type SharedField,
    type ThroughLoan,
    type ExpressionKind,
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
    type FieldExtraction,
    type UnionSupply,
    type Selection,
    SelectionIssue,
} from "../../src/program/targets/publication/select.js";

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

export function associatedNames(row: Expression): List<string> {
    let names = createList<string>();
    appendRow(names, savedReceiverRole.names(row.names).stem);
    appendRow(names, capturedReceiverRole.names(row.names).stem);
    appendRow(names, previousRole.names(row.names).stem);
    appendRow(names, nextRole.names(row.names).stem);
    appendRow(names, indexRole.names(row.names).stem);
    appendRow(names, branchRole.names(null).stem);
    appendRow(names, valueRole.names(row.names).stem);
    appendRow(names, resultRole.names(row.names).stem);
    appendRow(names, argumentRole.names(row.names).stem);
    appendRow(names, receiverRole.names(row.names).stem);
    appendRow(names, captureRole.names(row.names).stem);
    appendRow(names, environmentRole.names(row.names).stem);
    appendRow(names, callbackRole.names(row.names).stem);
    appendRow(names, groupRole.names(row.names).stem);
    appendRow(names, sequenceRole.names(row.names).stem);
    appendRow(names, conditionRole.names(row.names).stem);
    appendRow(names, fieldRole.names(row.names).stem);
    appendRow(names, errorRole.names(row.names).stem);
    appendRow(names, liveRole.names(row.names).stem);
    return move(names);
}

// A writer synthesizing a local for a projection should obtain the same
// candidates as the selected value without reaching through to the producer.
export function armWords(assembly: Assembly, rows: Sample, value: Expression): List<string> {
    const type = value.type;
    let words = createList<string>();
    for (let i: uint32 = 0; i < assembly.program.types.alternativeCount(type); i += 1) {
        const arm = assembly.program.types.alternative(type, i);
        appendRow(words, armNames(assembly.program, rows.selection.facts.names, type, arm, null).stem);
    }
    return move(words);
}

export function projectedNames(assembly: Assembly, rows: Sample, value: Expression): List<string> {
    const op: borrow<ExpressionKind<Use, Invocation, Suspension>> = value.kind;
    if (!is<Projection<Use>>(op)) {
        throw new Error("Expected a projection");
    }
    const owner = observed(rows, op.base);
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = op.part;
    if (is<Field>(part)) {
        return alternatives(fieldNames(assembly.program, owner.type, part.position, owner.names));
    }
    if (is<Element<Use>>(part)) {
        return alternatives(elementNames(assembly.program, value.type, owner.names, null));
    }
    if (is<ArmValue>(part)) {
        return alternatives(armNames(assembly.program, rows.selection.facts.names, owner.type, part.type, owner.names));
    }
    throw new Error("Expected an element, field or arm");
}

export function candidateNames(row: Expression): List<string> {
    return alternatives(row.names);
}

function alternatives(names: Suggestion): List<string> {
    let parts = createList<string>();
    for (let i: uint32 = 0; i < names.count(); i += 1) {
        const exact = names.authored(i);
        if (exact !== null) {
            appendRow(parts, "=");
            appendRow(parts, exact);
        } else {
            appendRow(parts, "+");
            const words = names.words(i);
            for (let j: uint32 = 0; j < rowCount(words); j += 1) {
                appendRow(parts, rowAt(words, j));
            }
        }
    }
    return move(parts);
}

export function unionInput(selection: Selection, body: SelectedBody, position: uint32): UnionSupply | null {
    return selection.unions.input(body.number, position);
}

export function sourceUnions(selection: Selection, body: SelectedBody, position: uint32): List<uint32> {
    const types = selection.unions.narrowerSources(body.number, position);
    let result = createList<uint32>();
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        appendRow(result, types.at(i).position);
    }
    return move(result);
}

export function unionResult(selection: Selection, body: SelectedBody): UnionSupply | null {
    return selection.unions.result(body.number);
}

export function fieldExtraction(selection: Selection, binding: Binding, position: uint32): FieldExtraction {
    return selection.fieldExtraction(binding.type, position);
}

export function fieldNeedsPlace(selection: Selection, owner: Binding, position: uint32): boolean {
    return selection.fieldNeedsPlace(owner.type, position);
}

export function armNeedsPlace(selection: Selection, union: Binding, member: Binding): boolean {
    return selection.armNeedsPlace(union.type, member.type);
}
