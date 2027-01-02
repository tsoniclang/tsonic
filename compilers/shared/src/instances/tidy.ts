import { Call } from "../core/operations/call.js";
import type { DirectRows, Run } from "../core/storage/run.js";
import { type Constant, type ConstantId, ScalarConstant } from "../core/storage/constant.js";
import { BindingRef, type BodyStamps, ExpressionRef, type Point, StatementRef } from "../core/bodies/structure.js";
import { type Specialization, Occurrences } from "./occurrences.js";
import { sealStructure } from "./structure.js";
import type { Arena } from "../base/identity/arena.js";
import { appendRow, createList, rowAt, rowCount } from "../platform/list.js";
import { IdList } from "../base/identity/list.js";
import type { TypeRow } from "../types/rows/type-rows.js";
import type { InstanceKey, OverloadKey, RequirementKey } from "../core/storage/key.js";
import { Id } from "../base/identity/id.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import {
    Body,
    BodyRows,
    Branch,
    TemplatePositions,
    TemplateTypes,
    TypeIdentity,
    CalculationSite,
} from "../core/bodies/body.js";
import { type Capture, Widen } from "../core/operations/build.js";
import { LoopMark, ScopeMark } from "../core/storage/marks.js";
import { type Operation, type OperationId, OperationRow } from "../core/operations/operation.js";
import type { NamedElement } from "../core/operations/parts.js";
import type { MemberField, Place, Step, Taken } from "../core/storage/place.js";
import { Borrow, Copy, Move } from "../core/operations/transfer.js";
import { Origin, roleWritten } from "../core/storage/origin.js";
import { isLocal, Slot, temporarySlot } from "../core/storage/slot.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../platform/core.js";
import { allOf, type Kept } from "./retention/kept.js";
import { Renumbering } from "./retention/renumber.js";
import { complete, Uses } from "./retention/uses.js";

function filled<Row extends ImplicitlyCopyable>(marks: Uint32Vector, count: mut<Arena<Row>>, row: Row): void {
    for (let i: uint32 = 0; i < marks.count(); i += 1) {
        if (marks.at(i) !== 0) {
            count.add(row);
        }
    }
}

// Apply exactly the same storage read and Widen as for a multi-arm
// narrowing known before instantiation. Keep the original destination.
function converted(rows: mut<BodyRows>, origin: Origin, op: Operation, ids: Occurrences, id: OperationId): void {
    if (is<Call>(op)) {
        const change: borrow<Specialization | Renumbering> = ids.change;
        const storage = is<Renumbering>(change) ? change.kept.result(id) : null;
        const output = op.result;
        if (storage === null || output === null) {
            throw new Error("Expected a projected call result");
        }
        const target: Slot = rows.slots.at(output);
        const input = rows.slots.add(new Slot(temporarySlot, storage, target.content, null, target.scope));
        const invocation = new Call(input, op.target, op.inputs);
        rows.record(new OperationRow(origin, move(invocation)), ids.link(id, 0));
        const result = new Widen(output, storage, target.type, input);
        rows.record(new OperationRow(new Origin(origin.node, roleWritten), move(result)), ids.link(id, 1));
        return;
    }
    const place = is<Borrow>(op) ? op.place : is<Copy>(op) ? op.place : is<Move>(op) ? op.place : null;
    const output = is<Borrow>(op) ? op.result : is<Copy>(op) ? op.result : is<Move>(op) ? op.result : null;
    if (output === null || place === null) {
        throw new Error("Expected a closed union read");
    }
    const target: Slot = rows.slots.at(output);
    const storage = rows.places.at(place).type;
    const input = rows.slots.add(new Slot(temporarySlot, storage, target.content, null, target.scope));
    const read: Operation = is<Borrow>(op)
        ? new Borrow(input, place, op.access, op.view)
        : is<Copy>(op)
          ? new Copy(input, place)
          : new Move(input, place);
    rows.record(new OperationRow(origin, move(read)), ids.link(id, 0));
    const result = new Widen(output, storage, target.type, input);
    rows.record(new OperationRow(new Origin(origin.node, roleWritten), move(result)), ids.link(id, 1));
}

function predicateLiteral(
    constants: Arena<Constant>,
    range: Run<Constant, DirectRows>,
    marks: mut<Uint32Vector>,
    answer: boolean,
): Id<Constant> {
    for (let i: uint32 = 0; i < range.count; i += 1) {
        const id = new Id<Constant>(range.first + i);
        const literal = constants.at(id);
        const flag = is<ScalarConstant>(literal) ? literal.value.booleanValue() : null;
        if (flag !== null && flag === answer) {
            marks.replace(i, 1);
            return id;
        }
    }
    throw new Error("Missing boolean constant for a retained predicate");
}

export class PredicateLiterals {
    private yes: ConstantId | null;
    private no: ConstantId | null;

    constructor() {
        this.yes = null;
        this.no = null;
    }

    require(
        this: mut<PredicateLiterals>,
        uses: Uses,
        constants: Arena<Constant>,
        range: Run<Constant, DirectRows>,
        marks: mut<Uint32Vector>,
    ): void {
        if (this.yes === null && uses.retained().needsLiteral(true)) {
            this.yes = predicateLiteral(constants, range, marks, true);
        }
        if (this.no === null && uses.retained().needsLiteral(false)) {
            this.no = predicateLiteral(constants, range, marks, false);
        }
    }

    at(answer: boolean): ConstantId | null {
        return answer ? this.yes : this.no;
    }
}

function declaredPrefix(types: IdList<TypeRow>, marks: Uint32Vector): IdList<TypeRow> {
    let selected = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        if (marks.at(i) !== 0) {
            selected.append(types.at(i));
        }
    }
    return move(selected);
}

// Store nothing for a surviving prefix whose numbering did not change. The first gap
// materializes that prefix once, then every surviving row has an explicit source.
class Column {
    private kept: uint32;
    private values: Uint32Vector | null;

    constructor() {
        this.kept = 0;
        this.values = null;
    }

    keep(this: mut<Column>, source: uint32): void {
        if (this.values === null && source !== this.kept) {
            let prefix = new Uint32Vector(0xffff_ffff);
            for (let i: uint32 = 0; i < this.kept; i += 1) {
                prefix.append(i);
            }
            this.values = move(prefix);
        }
        let values: mut<Uint32Vector | null> = this.values;
        if (values !== null) {
            values.append(source);
        }
        this.kept += 1;
    }

    count(): uint32 {
        return this.kept;
    }

    take(this: owned<Column>): Uint32Vector | null {
        const result = move(this.values);
        this.values = null;
        return move(result);
    }
}

export function positions(body: Body, uses: Uses, ids: Occurrences): TemplatePositions {
    const prior: borrow<TemplateTypes | null> = body.rows.template;
    const declared = prior === null ? body.rows.slots.count() : prior.slots.count();
    let slots = new Column();
    for (let i: uint32 = 0; i < declared; i += 1) {
        if (uses.slots.at(i) !== 0) {
            slots.keep(prior === null ? i : prior.sourceSlot(i));
        }
    }
    const owner = body.rows.owner;
    const count = prior === null ? rowCount(body.structure().expressions) : prior.expressions.count();
    let expressions = new Column();
    for (let i: uint32 = 0; i < count; i += 1) {
        if (uses.retained().expression(new ExpressionRef(owner, i))) {
            expressions.keep(prior === null ? i : prior.sourceExpression(i));
        }
    }
    const allStatements = rowCount(body.structure().statements);
    const statementLimit = prior === null ? allStatements : prior.statementCount;
    let statements = new Column();
    for (let i: uint32 = 0; i < statementLimit; i += 1) {
        if (uses.retained().statement(new StatementRef(owner, i))) {
            statements.keep(prior === null ? i : prior.sourceStatement(i));
        }
    }
    const allBindings = rowCount(body.structure().bindings);
    const bindingLimit = prior === null ? allBindings : prior.bindingCount;
    let bindings = new Column();
    for (let i: uint32 = 0; i < bindingLimit; i += 1) {
        if (uses.retained().binding(new BindingRef(owner, i))) {
            bindings.keep(prior === null ? i : prior.sourceBinding(i));
        }
    }
    const statementCount = statements.count();
    const bindingCount = bindings.count();
    const keptSlots = move(slots).take();
    const keptExpressions = move(expressions).take();
    const keptStatements = move(statements).take();
    const keptBindings = move(bindings).take();
    let omitted = createList<Point>();
    const phases = ids.shifts(body, omitted);
    let result = new TemplatePositions(
        prior === null ? owner : prior.owner,
        move(phases),
        move(keptSlots),
        move(keptExpressions),
        move(keptStatements),
        move(keptBindings),
        statementCount,
        bindingCount,
    );
    result.omitted = move(omitted);
    if (prior !== null) {
        const tests = prior.wholeTests();
        for (let i: uint32 = 0; i < rowCount(tests); i += 1) {
            appendRow(result.tests, rowAt(tests, i));
        }
    }
    return move(result);
}

function projectTemplate(body: Body, rows: mut<BodyRows>, uses: Uses, kept: Kept, ids: Occurrences): void {
    const open: borrow<TemplateTypes | null> = body.rows.template;
    if (open === null) {
        return;
    }
    let choices = createList<Branch>();
    let before: uint32 = 0;
    let after: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(open.choices); i += 1) {
        const branch = rowAt(open.choices, i);
        while (before < branch.destination) {
            after += kept.width(new Id<OperationRow>(before));
            before += 1;
        }
        appendRow(choices, new Branch(branch.source, after, branch.yes, branch.subject, branch.point));
    }
    let expressions = new IdList<TypeRow>();
    let identities = createList<TypeIdentity>();
    let calculations = createList<CalculationSite>();
    let next: uint32 = 0;
    let at: uint32 = 0;
    let calls = createList<InstanceKey | RequirementKey | OverloadKey | null>();
    const owner = body.rows.owner;
    for (let i: uint32 = 0; i < open.expressions.count(); i += 1) {
        const keep = uses.retained().expression(new ExpressionRef(owner, i));
        if (at < rowCount(open.identities) && rowAt(open.identities, at).expression === i) {
            if (keep) {
                appendRow(identities, new TypeIdentity(expressions.count(), rowAt(open.identities, at).subject));
            }
            at += 1;
        }
        if (next < rowCount(open.calculations) && rowAt(open.calculations, next).expression === i) {
            const item = rowAt(open.calculations, next);
            if (keep) {
                appendRow(
                    calculations,
                    new CalculationSite(expressions.count(), item.subject, item.operation, item.right),
                );
            }
            next += 1;
        }
        if (keep) {
            expressions.append(open.expressions.at(i));
            appendRow<InstanceKey | RequirementKey | OverloadKey | null>(calls, rowAt(open.calls, i));
        }
    }
    let result = new TemplateTypes(
        body,
        open.path,
        move(choices),
        declaredPrefix(open.steps, uses.steps),
        declaredPrefix(open.slots, uses.slots),
        move(expressions),
        positions(body, uses, ids),
    );
    result.identities = move(identities);
    result.calculations = move(calculations);
    result.calls = move(calls);
    rows.template = move(result);
}

// Writes the rows that are used, in their old order and without gaps. The numbers of constants, types, arrows and called
// functions do not change.
export function tidy(
    body: Body,
    kept: Kept,
    uses: Uses,
    stamps: mut<BodyStamps>,
    literals: PredicateLiterals | null,
): Body {
    const numbers = new Renumbering(body.rows, uses, kept);
    const result = new BodyRows(stamps.next());
    const ids = new Occurrences(body, result, numbers);
    return write(body, uses, literals, move(result), ids);
}

export function write(
    body: Body,
    uses: Uses,
    literals: PredicateLiterals | null,
    result: owned<BodyRows>,
    ids: Occurrences,
): Body {
    const rows: borrow<BodyRows> = body.rows;
    const numbers: borrow<Specialization | Renumbering> = ids.change;
    if (
        !is<Renumbering>(numbers) ||
        rows.owner.serial !== ids.source.owner.serial ||
        result.owner.serial !== ids.owner.serial
    ) {
        throw new Error("Wrong occurrence plan for compaction");
    }
    const kept: borrow<Kept> = numbers.kept;
    for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
        if (uses.slots.at(i) === 0) {
            continue;
        }
        const slot = rows.slots.at(new Id<Slot>(i));
        result.slots.add(new Slot(slot.role, slot.type, slot.content, slot.name, numbers.scope(slot.scope)));
    }
    for (let i: uint32 = 0; i < rows.members.count(); i += 1) {
        if (uses.members.at(i) !== 0) {
            result.members.add(rows.members.at(new Id<MemberField>(i)));
        }
    }
    for (let i: uint32 = 0; i < rows.steps.count(); i += 1) {
        if (uses.steps.at(i) !== 0) {
            result.steps.add(numbers.step(result.pool, rows.steps.at(new Id<Step>(i))));
        }
    }
    for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
        if (uses.places.at(i) !== 0) {
            result.places.add(numbers.placed(result.pool, rows.places.at(new Id<Place>(i))));
        }
    }
    for (let i: uint32 = 0; i < rows.taken.count(); i += 1) {
        if (uses.taken.at(i) !== 0) {
            const input = new Id<Taken>(i);
            const next = result.taken.add(numbers.input(rows.taken.at(input)));
            const binder = rows.binder(input);
            if (binder !== null) {
                result.supply(next, binder, kept.supplied(i) ?? rows.live(input));
            }
        }
    }
    for (let i: uint32 = 0; i < rows.captures.count(); i += 1) {
        if (uses.captures.at(i) !== 0) {
            result.captures.add(numbers.captured(rows.captures.at(new Id<Capture>(i))));
        }
    }
    for (let i: uint32 = 0; i < rows.elements.count(); i += 1) {
        if (uses.elements.at(i) !== 0) {
            result.elements.add(numbers.element(rows.elements.at(new Id<NamedElement>(i))));
        }
    }
    filled(uses.scopes, result.scopes, new ScopeMark());
    filled(uses.loops, result.loops, new LoopMark());
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (!kept.has(id)) {
            continue;
        }
        const row = rows.operations.at(id);
        const answer = kept.chosen(id);
        const literal = answer === null || literals === null ? null : literals.at(answer);
        if (answer !== null && literal === null) {
            throw new Error("Missing selected choice operand");
        }
        const operation = numbers.operation(result, id, row.operation, literal);
        if (numbers.first(id).position !== result.operations.count()) {
            throw new Error("Inconsistent operation position in compaction");
        }
        if (kept.width(id) === 2) {
            converted(result, row.origin, operation, ids, id);
        } else {
            result.record(new OperationRow(row.origin, move(operation)), ids.link(id, 0));
        }
    }
    const root = numbers.list(result, 0);
    const inputs = numbers.slotsOf(result.pool, body.inputs);
    const captures = numbers.slotsOf(result.pool, body.captures);
    projectTemplate(body, result, uses, kept, ids);
    sealStructure(ids, result);
    return new Body(move(result), inputs, captures, body.result, root);
}

// Whether a place has each declared name. Who uses a name in another way costs only the search for idle rows.
function placed(rows: BodyRows): boolean {
    let used = zeros(rows.slots.count());
    for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
        const root = rows.places.at(new Id<Place>(i)).root;
        if (is<Id<Slot>>(root)) {
            used.replace(root.position, 1);
        }
    }
    for (let i: uint32 = 0; i < used.count(); i += 1) {
        if (used.at(i) === 0 && isLocal(rows.slots.at(new Id<Slot>(i)))) {
            return false;
        }
    }
    return true;
}

// For a body that was just written. Only a declared name can be idle there, with the rows for it. It reserves nothing.
export function withoutIdleNames(body: owned<Body>, stamps: mut<BodyStamps>): Body {
    if (placed(body.rows)) {
        return move(body);
    }
    const all = allOf(body);
    return withoutIdleRows(move(body), all, stamps);
}

// Closing a body can leave rows idle, including transfers of a result that has become void.
export function withoutIdleRows(body: owned<Body>, kept: Kept, stamps: mut<BodyStamps>): Body {
    const uses = new Uses(body, kept);
    const same = !kept.expanded && kept.count === body.rows.operations.count();
    if (same && complete(uses)) {
        return move(body);
    }
    return tidy(body, kept, uses, stamps, null);
}

export function chosenForm(body: Body, stamps: mut<BodyStamps>): Body {
    const all = allOf(body);
    const uses = new Uses(body, all);
    if (!complete(uses)) {
        throw new Error("A chosen form must preserve its original numbering");
    }
    return tidy(body, all, uses, stamps, null);
}
