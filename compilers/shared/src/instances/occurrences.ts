import type { OpenScalar, OpenQuotation } from "../core/bodies/links.js";
import type { ExpressionKind } from "../core/bodies/expressions.js";
import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import { type Body, type BodyRows, PhaseOrigin, PhaseShift, type TemplateTypes } from "../core/bodies/body.js";
import { Child, Link, Pause, Site, type Structure } from "../core/bodies/links.js";
import {
    Acquire,
    BindingRef,
    type BodyStamp,
    Complete,
    Convert,
    ExpressionRef,
    Handoff,
    Leave,
    Install,
    Invoke,
    Observe,
    type Occurrence,
    type Phase,
    Point,
    ProofOnly,
    ScopeRef,
    SelectPlace,
    StatementRef,
    Test,
} from "../core/bodies/structure.js";
import { Call as Invocation } from "../core/operations/call.js";
import { Call, Coalesce, Compare, Negate } from "../core/bodies/expressions.js";
import type { Target } from "../core/operations/call.js";
import { OpenCompute, Test as ArmTest } from "../core/operations/compute.js";
import { Copy, Write } from "../core/operations/transfer.js";
import type { OperationId, OperationRow } from "../core/operations/operation.js";
import { Error, is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Relocation } from "./relocate.js";
import { Renumbering } from "./retention/renumber.js";
import { checked, type Retained } from "./retention/retained.js";
import type { SharedFields } from "./shared-fields.js";

export class Specialization {
    readonly fields: borrow<SharedFields, fields>;
    readonly map: borrow<Relocation, map>;

    constructor(fields: SharedFields, map: Relocation) {
        this.fields = fields;
        this.map = map;
    }
}

function number(table: Uint32Vector, index: uint32): uint32 {
    const position = table.at(index);
    if (position === 0) {
        throw new Error("Reference to an erased occurrence or phase");
    }
    return position - 1;
}

function assign(out: mut<Uint32Vector>, next: uint32, keep: boolean): uint32 {
    const after = keep ? next + 1 : next;
    out.append(keep ? after : 0);
    return after;
}

class Families {
    readonly statements: Uint32Vector;
    readonly expressions: Uint32Vector;
    readonly bindings: Uint32Vector;
    readonly scopes: Uint32Vector;
    readonly offsets: Uint32Vector;

    constructor(source: Structure, kept: Retained | null) {
        let statements = new Uint32Vector(rowCount(source.statements));
        let expressions = new Uint32Vector(rowCount(source.expressions));
        let bindings = new Uint32Vector(rowCount(source.bindings));
        let scopes = new Uint32Vector(rowCount(source.scopes));
        let offsets = new Uint32Vector(rowCount(source.statements) + rowCount(source.expressions) + 1);
        let next: uint32 = 0;
        let phase: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(source.statements); i += 1) {
            next = assign(statements, next, kept === null || kept.statement(new StatementRef(source.owner, i)));
            offsets.append(phase);
            phase += rowCount(rowAt(source.statements, i).site.phases);
        }
        next = 0;
        for (let i: uint32 = 0; i < rowCount(source.expressions); i += 1) {
            next = assign(expressions, next, kept === null || kept.expression(new ExpressionRef(source.owner, i)));
            offsets.append(phase);
            phase += rowCount(rowAt(source.expressions, i).site.phases);
        }
        offsets.append(phase);
        next = 0;
        for (let i: uint32 = 0; i < rowCount(source.bindings); i += 1) {
            next = assign(bindings, next, kept === null || kept.binding(new BindingRef(source.owner, i)));
        }
        next = 0;
        for (let i: uint32 = 0; i < rowCount(source.scopes); i += 1) {
            next = assign(scopes, next, kept === null || kept.scope(new ScopeRef(source.owner, i)));
        }
        this.statements = move(statements);
        this.expressions = move(expressions);
        this.bindings = move(bindings);
        this.scopes = move(scopes);
        this.offsets = move(offsets);
    }

    index(owner: BodyStamp, id: Occurrence): uint32 {
        return is<StatementRef>(id)
            ? checked(owner, id, this.statements.count())
            : this.statements.count() + checked(owner, id, this.expressions.count());
    }

    slot(owner: BodyStamp, point: Point): uint32 {
        const index = this.index(owner, point.node);
        const start = this.offsets.at(index);
        if (point.phase >= this.offsets.at(index + 1) - start) {
            throw new Error("Missing phase of a structural occurrence");
        }
        return start + point.phase;
    }
}

function siteOf(source: Structure, id: Occurrence): borrow<Site, source> {
    return is<StatementRef>(id)
        ? rowAt(source.statements, id.position).site
        : rowAt(source.expressions, id.position).site;
}

class Planned implements ImplicitlyCopyable {
    readonly phase: Phase;
    readonly operation: OperationId | null;
    readonly input: uint32;
    readonly conversion: boolean;
    constructor(phase: Phase, operation: OperationId | null, input: uint32, conversion: boolean) {
        this.input = input;
        this.conversion = conversion;
        this.phase = phase;
        this.operation = operation;
    }
}

class Phases {
    values: List<Planned>;
    constructor() {
        this.values = createList<Planned>();
    }
    append(this: mut<Phases>, phase: Phase, operation: OperationId | null, slot: uint32, conversion: boolean): void {
        appendRow(this.values, new Planned(phase, operation, slot, conversion));
    }
}

function width(change: Specialization | Renumbering, id: OperationId): uint32 {
    return is<Renumbering>(change) ? change.kept.width(id) : 1;
}

function output(change: Specialization | Renumbering, id: OperationId): OperationId {
    return is<Renumbering>(change) ? change.first(id) : id;
}

function redirected(change: Specialization | Renumbering, id: Occurrence): Occurrence {
    return is<Renumbering>(change) ? change.retained().forward(id) : id;
}

// Dense offsets index a phase, never a range of proof instructions.
class Plan {
    layout: List<Phases>;
    input: PairIndex;
    counts: Uint32Vector;
    numbered: Uint32Vector;
    ordinals: Uint32Vector;
    phases: Uint32Vector;
    computations: Uint32Vector;

    constructor(body: Body, columns: Families, change: Specialization | Renumbering) {
        const source = body.structure();
        const size = rowCount(source.links);
        if (size !== body.rows.operations.count()) {
            throw new Error("Inconsistent template operation and link counts");
        }
        const total = columns.offsets.at(columns.offsets.count() - 1);
        this.layout = createList<Phases>();
        this.input = new PairIndex();
        this.counts = zeros(total);
        this.numbered = zeros(total);
        this.ordinals = zeros(size);
        this.phases = zeros(size);
        this.computations = zeros(rowCount(source.expressions));
        for (let i: uint32 = 0; i + 1 < columns.offsets.count(); i += 1) {
            appendRow(this.layout, new Phases());
        }
        this.index(body, columns, change);
        // Formation reserves a parent on entry. Close nested deliveries inside out,
        // after the survivor's own observations. Only explicit forwarding combines sites.
        for (let left = rowCount(this.layout); left > 0; left -= 1) {
            const i = left - 1;
            const id: Occurrence =
                i < columns.statements.count()
                    ? new StatementRef(source.owner, i)
                    : new ExpressionRef(source.owner, i - columns.statements.count());
            this.reserve(source, columns, change, id, redirected(change, id));
        }
    }

    private index(this: mut<Plan>, body: Body, columns: Families, change: Specialization | Renumbering): void {
        const source = body.structure();
        for (let i: uint32 = 0; i < rowCount(source.links); i += 1) {
            const id = new Id<OperationRow>(i);
            const link = source.link(id);
            const slot = columns.slot(source.owner, link.point);
            if (this.input.insert(slot, link.position, i) !== null) {
                throw new Error("Duplicate ordinal in a structural phase");
            }
            const count = this.counts.at(slot);
            this.counts.replace(slot, count + 1);
            const node = link.point.node;
            const op = body.rows.operations.at(id).operation;
            if (is<ExpressionRef>(node) && is<OpenCompute | ArmTest>(op) && width(change, id) !== 0) {
                if (this.computations.at(node.position) !== 0) {
                    throw new Error("Ambiguous typed computation");
                }
                this.computations.replace(node.position, output(change, id).position + 1);
            }
        }
    }

    old(slot: uint32, position: uint32): OperationId {
        const original = this.input.lookup(slot, position);
        if (original === null) {
            throw new Error("Missing operation at a structural ordinal");
        }
        return new Id<OperationRow>(original);
    }

    private reserve(
        this: mut<Plan>,
        source: Structure,
        columns: Families,
        change: Specialization | Renumbering,
        id: Occurrence,
        target: Occurrence,
    ): void {
        const kept = is<StatementRef>(target)
            ? columns.statements.at(target.position) !== 0
            : columns.expressions.at(target.position) !== 0;
        const index = columns.index(source.owner, id);
        const site = siteOf(source, id);
        const destination = columns.index(source.owner, target);
        for (let i: uint32 = 0; i < rowCount(site.phases); i += 1) {
            const slot = columns.offsets.at(index) + i;
            if (!kept) {
                for (let j: uint32 = 0; j < this.counts.at(slot); j += 1) {
                    if (width(change, this.old(slot, j)) !== 0) {
                        throw new Error("A kept operation lost its typed owner");
                    }
                }
                continue;
            }
            const phase: Phase = rowAt(site.phases, i);
            if (
                this.reservePhase(slot, phase, change, destination) ||
                (index !== destination && is<StatementRef>(id))
            ) {
                continue;
            }
            // The lexical exit or payload take survives a nonreturning
            // operation even when no transfer can leave that point.
            const transfer = is<StatementRef>(id) && is<Leave>(phase);
            // A retained predicate still accepts its children when the
            // branch and the comparison it consumed have folded away.
            let predicate = false;
            if (is<ExpressionRef>(id) && is<Observe>(phase) && this.counts.at(slot) !== 0) {
                const row = rowAt(source.expressions, id.position);
                const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
                predicate = is<Compare<Child>>(kind)
                    ? kind.left.take.phase === i
                    : is<Negate<Child>>(kind) && kind.value.take.phase === i;
            }
            if (this.counts.at(slot) === 0 || is<Test>(phase) || transfer || predicate) {
                const folded =
                    is<Test>(phase) && is<Renumbering>(change) && change.retained().choice(new Point(id, i)) !== null;
                let planned = editRow(this.layout, destination);
                planned.append(folded ? new Complete() : phase, null, slot, false);
                this.numbered.replace(slot, rowCount(planned.values));
            }
        }
    }

    private reservePhase(
        this: mut<Plan>,
        slot: uint32,
        phase: Phase,
        change: Specialization | Renumbering,
        destination: uint32,
    ): boolean {
        const count = this.counts.at(slot);
        let ordinal: uint32 = 0;
        let wrote = false;
        for (let j: uint32 = 0; j < count; j += 1) {
            const old = this.old(slot, j);
            const size = width(change, old);
            if (size === 0) {
                continue;
            }
            const first = output(change, old);
            let planned = editRow(this.layout, destination);
            if (ordinal === 0) {
                planned.append(phase, first, slot, false);
            }
            const position = rowCount(planned.values);
            if (!wrote) {
                this.numbered.replace(slot, position);
                wrote = true;
            }
            this.phases.replace(old.position, position);
            this.ordinals.replace(old.position, ordinal);
            ordinal += 1;
            if (size === 2) {
                planned.append(new Convert(), new Id<OperationRow>(first.position + 1), slot, true);
                // Keep the original access or invocation before its result conversion.
                if (!is<Acquire | Invoke>(phase)) {
                    this.numbered.replace(slot, position + 1);
                }
                ordinal = 0;
            }
        }
        return wrote;
    }
}

export class Occurrences {
    readonly source: borrow<Structure, source>;
    readonly change: borrow<Specialization | Renumbering, change>;
    readonly owner: BodyStamp;
    private readonly columns: Families;
    private readonly plan: Plan;

    constructor(source: Body, rows: BodyRows, change: Specialization | Renumbering) {
        this.source = source.structure();
        this.change = change;
        this.owner = rows.owner;
        if (this.source.owner.serial === rows.owner.serial || rows.operations.count() !== 0) {
            throw new Error("A relocation must start with fresh rows");
        }
        this.columns = new Families(this.source, is<Renumbering>(change) ? change.retained() : null);
        this.plan = new Plan(source, this.columns, change);
    }

    // Visit the actual output layout. A consumption point can already have moved to
    // the conversion, while the original operation still belongs to the access.
    shifts(body: Body, omitted: mut<List<Point>>): List<PhaseShift> {
        if (body.rows.owner.serial !== this.source.owner.serial || !is<Renumbering>(this.change)) {
            throw new Error("Expected the compaction plan of this body");
        }
        const open: borrow<TemplateTypes | null> = body.rows.template;
        if (open !== null) {
            const previous = open.omittedPhases();
            for (let i: uint32 = 0; i < rowCount(previous); i += 1) {
                appendRow(omitted, rowAt(previous, i));
            }
        }
        const count = this.columns.statements.count();
        const offsets: borrow<Uint32Vector> = this.columns.offsets;
        let result = createList<PhaseShift>();
        for (let i: uint32 = 0; i < rowCount(this.plan.layout); i += 1) {
            const values: borrow<List<Planned>> = rowAt(this.plan.layout, i).values;
            const statement = i < count;
            const index = statement ? i : i - count;
            const retained = (statement ? this.columns.statements.at(index) : this.columns.expressions.at(index)) !== 0;
            if (open !== null && index >= (statement ? open.statementCount : open.expressions.count())) {
                continue;
            }
            const survivor =
                open === null ? index : statement ? open.sourceStatement(index) : open.sourceExpression(index);
            const first = offsets.at(i);
            const length = offsets.at(i + 1) - first;
            // A folded occurrence can deliver a phase to a surviving neighbour and
            // discard another. Only the reservation plan knows which phases remain.
            const inputNode: Occurrence = statement
                ? new StatementRef(this.source.owner, index)
                : new ExpressionRef(this.source.owner, index);
            const target = redirected(this.change, inputNode);
            const forwarded = is<ExpressionRef>(target) ? target.position !== index : target.position !== index;
            if (!retained && !forwarded) {
                continue;
            }
            for (let j: uint32 = 0; j < length; j += 1) {
                if (this.plan.numbered.at(first + j) !== 0) {
                    continue;
                }
                const prior = open === null ? null : open.shift(statement, index, j);
                if (prior !== null) {
                    if (!prior.conversion) {
                        appendRow(omitted, prior.point);
                    }
                } else {
                    const stamp = open === null ? this.source.owner : open.owner;
                    const node: Occurrence = statement
                        ? new StatementRef(stamp, survivor)
                        : new ExpressionRef(stamp, survivor);
                    appendRow(omitted, new Point(node, j));
                }
            }
            if (!retained) {
                continue;
            }
            const position = statement
                ? number(this.columns.statements, index)
                : number(this.columns.expressions, index);
            for (let phase: uint32 = 0; phase < rowCount(values); phase += 1) {
                const planned: Planned = rowAt(values, phase);
                const own = planned.input >= first && planned.input - first < length;
                const input = own ? i : offsets.last(planned.input);
                if (input < count !== statement) {
                    throw new Error("A folded phase changed occurrence family");
                }
                const original = statement ? input : input - count;
                const step = planned.input - offsets.at(input);
                const prior = open === null ? null : open.shift(statement, original, step);
                if (prior === null && own && phase === step && !planned.conversion) {
                    continue;
                }
                const owner = open === null ? this.source.owner : open.owner;
                const source: Occurrence = statement
                    ? new StatementRef(owner, open === null ? original : open.sourceStatement(original))
                    : new ExpressionRef(owner, open === null ? original : open.sourceExpression(original));
                const point = prior === null ? new Point(source, step) : prior.point;
                const conversion = planned.conversion || (prior !== null && prior.conversion);
                const node = point.node;
                const from = is<StatementRef>(node) ? node.position : node.position;
                if (conversion || from !== survivor || point.phase !== phase) {
                    appendRow(result, new PhaseShift(position, phase, new PhaseOrigin(point, conversion)));
                }
            }
        }
        return move(result);
    }

    statement(id: StatementRef): StatementRef {
        const target = redirected(this.change, id);
        const table: borrow<Uint32Vector> = this.columns.statements;
        return new StatementRef(this.owner, number(table, checked(this.source.owner, target, table.count())));
    }

    expression(id: ExpressionRef): ExpressionRef {
        const target = redirected(this.change, id);
        const table: borrow<Uint32Vector> = this.columns.expressions;
        return new ExpressionRef(this.owner, number(table, checked(this.source.owner, target, table.count())));
    }

    binding(id: BindingRef): BindingRef {
        const table: borrow<Uint32Vector> = this.columns.bindings;
        return new BindingRef(this.owner, number(table, checked(this.source.owner, id, table.count())));
    }

    scope(id: ScopeRef): ScopeRef {
        const table: borrow<Uint32Vector> = this.columns.scopes;
        return new ScopeRef(this.owner, number(table, checked(this.source.owner, id, table.count())));
    }

    private node(id: Occurrence): Occurrence {
        return is<StatementRef>(id) ? this.statement(id) : this.expression(id);
    }

    point(value: Point): Point {
        const slot = this.columns.slot(this.source.owner, value);
        return new Point(this.node(value.node), number(this.plan.numbered, slot));
    }

    labelPoint(value: Point): Point | null {
        const slot = this.columns.slot(this.source.owner, value);
        const index = this.plan.numbered.at(slot);
        return index === 0 ? null : new Point(this.node(value.node), index - 1);
    }

    child(value: Child): Child {
        const change: borrow<Specialization | Renumbering> = this.change;
        const test = value.decision;
        const folded = test !== null && is<Renumbering>(change) && change.retained().choice(test) !== null;
        let take = value.take;
        if (
            test !== null &&
            is<Renumbering>(change) &&
            this.plan.numbered.at(this.columns.slot(this.source.owner, take)) === 0 &&
            is<Install>(rowAt(siteOf(this.source, take.node).phases, take.phase))
        ) {
            // A decided loop or label can still have an observable predicate.
            // Its original choice was resolved even when Test must remain.
            const slot = this.columns.slot(this.source.owner, test);
            if (this.plan.counts.at(slot) === 1 && change.kept.chosen(this.plan.old(slot, 0)) !== null) {
                take = test;
            }
        }
        return new Child(
            this.expression(value.expression),
            value.mode,
            this.point(take),
            test === null || folded ? null : this.point(test),
            value.convert === null ? null : this.labelPoint(value.convert),
        );
    }

    pause(value: Pause): Pause {
        return new Pause(this.point(value.suspend), this.point(value.resume), this.point(value.close));
    }

    private selection(id: Occurrence): OperationId | null {
        const change: borrow<Specialization | Renumbering> = this.change;
        if (!is<ExpressionRef>(id)) {
            return null;
        }
        const row = rowAt(this.source.expressions, id.position);
        if (!is<Coalesce<Child>>(row.kind)) {
            return null;
        }
        const test = row.kind.left.decision;
        const answer = test !== null && is<Renumbering>(change) ? change.retained().choice(test) : null;
        return answer !== null && answer ? this.computation(id) : null;
    }

    site(id: Occurrence, rows: BodyRows): Site {
        const index = this.columns.index(this.source.owner, id);
        const original = siteOf(this.source, id);
        const selection = this.selection(id);
        const entries: borrow<List<Planned>> = rowAt(this.plan.layout, index).values;
        let phases = createList<Phase>();
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const entry: Planned = rowAt(entries, i);
            const phase = entry.phase;
            const operation = entry.operation;
            if (selection !== null && operation !== null && operation.same(selection)) {
                appendRow<Phase>(phases, new SelectPlace());
            } else if (
                is<Invoke>(phase) &&
                operation !== null &&
                !is<Invocation>(rows.operations.at(operation).operation)
            ) {
                const replacement = rows.operations.at(operation).operation;
                appendRow<Phase>(
                    phases,
                    is<Write>(replacement) ? new Install() : is<Copy>(replacement) ? new Observe() : new Complete(),
                );
            } else if (is<Convert>(phase) && operation !== null && is<Write>(rows.operations.at(operation).operation)) {
                appendRow<Phase>(phases, new Install());
            } else if (is<Handoff>(phase) && is<ExpressionRef>(id) && is<Specialization>(this.change)) {
                const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
                    this.source.expressions,
                    id.position,
                ).kind;
                if (
                    is<Call<Child, Target>>(op) &&
                    !is<Invocation>(rows.operations.at(this.operation(op.invoke, 0)).operation)
                ) {
                    appendRow<Phase>(phases, operation === null ? new Complete() : new ProofOnly());
                } else {
                    appendRow<Phase>(phases, phase);
                }
            } else {
                appendRow<Phase>(phases, phase);
            }
        }
        return new Site(original.origin, move(phases));
    }

    operation(point: Point, position: uint32): OperationId {
        const slot = this.columns.slot(this.source.owner, point);
        return output(this.change, this.plan.old(slot, position));
    }

    computation(id: ExpressionRef): OperationId | null {
        const index = checked(this.source.owner, id, this.plan.computations.count());
        const value = this.plan.computations.at(index);
        return value === 0 ? null : new Id<OperationRow>(value - 1);
    }

    link(id: OperationId, offset: uint32): Link {
        if (offset >= width(this.change, id)) {
            throw new Error("No such output for this proof operation");
        }
        const before = this.source.link(id);
        const phase = number(this.plan.phases, id.position) + offset;
        return new Link(
            new Point(this.node(before.point.node), phase),
            offset === 0 ? this.plan.ordinals.at(id.position) : 0,
        );
    }
}
