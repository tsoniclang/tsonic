import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Graph } from "../../base/order/graph.js";
import type { Body, BodyRows } from "../../core/bodies/body.js";
import { Inputs, partSlots, resultOf, type SlotInput } from "../../core/bodies/inputs.js";
import { Call, externalOfTarget, ValueTarget } from "../../core/operations/call.js";
import {
    Advance,
    BreakExit,
    Choose,
    ContinueExit,
    Leave,
    Loop,
    ReturnExit,
    Scope,
} from "../../core/operations/control.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import { Borrow, Write } from "../../core/operations/transfer.js";
import { Block } from "../../core/storage/block.js";
import type { LoopId } from "../../core/storage/marks.js";
import { type Origin, roleAcknowledged } from "../../core/storage/origin.js";
import { FieldStep, stepType } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { issueKERNEL04 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { uniformField } from "../../signatures/inputs/categories.js";
import { compareSpans, type Span } from "../../source/span.js";
import type { Types } from "../../types/formation/formation.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { kindNominal, kindSlice } from "../../types/domains/domains.js";
import { argument } from "../rows/function-source.js";
import type { Visits } from "./storage.js";

// Each visit has an entry, a result and one node per slot. Each operation has
// an entry and room for a decision or loop head. Zero is a varying input.
class Nodes implements ImplicitlyCopyable {
    readonly visit: uint32;
    readonly entry: uint32;
    readonly result: uint32;
    private readonly gates: uint32;

    constructor(visit: uint32, start: uint32, slots: uint32) {
        this.visit = visit;
        this.entry = start;
        this.result = start + 1;
        this.gates = start + 2 + slots;
    }

    slot(id: SlotId): uint32 {
        return this.entry + 2 + id.position;
    }
    gate(id: OperationId): uint32 {
        return this.gates + id.position * 2;
    }
}

// Only the pending suffixes of enclosing blocks are active. A sibling arm
// or the step after a loop body has not begun and cannot be cut short.
class Section implements ImplicitlyCopyable {
    readonly block: Block;
    readonly from: uint32;
    readonly loop: LoopId | null;
    readonly head: uint32;
    readonly active: boolean;

    constructor(block: Block, from: uint32, loop: LoopId | null, head: uint32, active: boolean) {
        this.block = block;
        this.from = from;
        this.loop = loop;
        this.head = head;
        this.active = active;
    }

    tail(gate: uint32): Section {
        return new Section(new Block(this.block.first + 1, this.block.count - 1), gate, this.loop, this.head, true);
    }
}

class Barrier implements ImplicitlyCopyable {
    readonly visit: uint32;
    readonly gate: uint32;
    readonly origin: Origin;

    constructor(visit: uint32, gate: uint32, origin: Origin) {
        this.visit = visit;
        this.gate = gate;
        this.origin = origin;
    }
}

// Reading an index is a separate dependency. A uniform field cancels
// dependence only on the base of this projection.
function independent(visits: Visits, rows: BodyRows, input: SlotInput): boolean {
    const place = input.place;
    if (place === null) {
        return false;
    }
    const steps = rows.places.at(place).steps;
    let type = rows.slots.at(input.slot).type;
    const bindings: borrow<Bindings> = visits.bindings;
    const types: borrow<Types> = visits.program.types;
    for (let i: uint32 = 0; i < steps.count; i += 1) {
        const step = rows.steps.at(rows.pool.at(steps, i));
        if (is<FieldStep>(step) && types.kind(type).same(kindNominal)) {
            const field = bindings.fieldAt(types.nominalOwner(type), step.position);
            if (uniformField(bindings.syntax(), bindings.definition(field))) {
                return true;
            }
        }
        type = stepType(step);
    }
    return false;
}

class Dependencies {
    private readonly visits: borrow<Visits, visits>;
    private readonly nodes: List<Nodes>;
    private graph: Graph;
    private tests: PairIndex;
    private origins: List<Origin>;
    private checks: List<Barrier>;
    private inputs: Inputs;

    constructor(visits: Visits, nodes: owned<List<Nodes>>, count: uint32) {
        this.visits = visits;
        this.nodes = move(nodes);
        this.graph = new Graph(count);
        this.tests = new PairIndex();
        this.origins = createList<Origin>();
        this.checks = createList<Barrier>();
        this.inputs = new Inputs();
        for (let i: uint32 = 0; i < rowCount(visits.callbacks); i += 1) {
            const callback = rowAt(visits.callbacks, i);
            const body = visits.body(callback.caller);
            const code = visits.bodies.code(visits.program, body);
            const origin = code.body.rows.operations.at(callback.id).origin;
            const entry = rowAt(this.nodes, callback.child).entry;
            if (this.tests.insert(entry, 0, rowCount(this.origins)) === null) {
                appendRow(this.origins, origin);
            }
            this.graph.connect(0, entry);
        }
    }

    private at(index: uint32): Nodes {
        return rowAt(this.nodes, index);
    }

    private read(this: mut<Dependencies>, rows: BodyRows, nodes: Nodes, op: Operation, to: uint32): void {
        this.inputs.read(rows, op);
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const input = this.inputs.at(i);
            if (!independent(this.visits, rows, input)) {
                this.graph.connect(nodes.slot(input.slot), to);
            }
        }
    }

    private value(this: mut<Dependencies>, rows: BodyRows, nodes: Nodes, op: Operation, gate: uint32): void {
        const whole: borrow<Operation> = op;
        if (is<Write>(op)) {
            const root = rows.places.at(op.place).root;
            if (!is<Id<Slot>>(root)) {
                return;
            }
            this.graph.connect(gate, nodes.slot(root));
            this.read(rows, nodes, op, nodes.slot(root));
        } else if (is<Parts>(op)) {
            const slots = partSlots(rows, op);
            for (let i: uint32 = 0; i < slots.count(); i += 1) {
                this.read(rows, nodes, op, nodes.slot(slots.at(i)));
            }
        } else {
            const result = resultOf(whole);
            if (result === null) {
                return;
            }
            this.read(rows, nodes, op, nodes.slot(result));
            if (is<Borrow>(op) && op.access.mutable()) {
                const root = rows.places.at(op.place).root;
                if (is<Id<Slot>>(root)) {
                    this.graph.connect(nodes.slot(result), nodes.slot(root));
                }
            }
        }
    }

    private invoke(this: mut<Dependencies>, rows: BodyRows, nodes: Nodes, op: Call, gate: uint32, child: uint32): void {
        const visits: borrow<Visits> = this.visits;
        const callee: borrow<Body> = visits.bodies.code(visits.program, visits.body(child)).body;
        const other = rowAt(this.nodes, child);
        this.graph.connect(gate, other.entry);
        const result = op.result;
        if (result !== null) {
            this.graph.connect(other.result, nodes.slot(result));
        }
        // An added device site is uniform, with no argument in the source call.
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            const value = argument(rows, op, i);
            if (!is<Id<Slot>>(value)) {
                continue;
            }
            const slot = callee.rows.pool.at(callee.inputs, i);
            this.graph.connect(nodes.slot(value), other.slot(slot));
            if (callee.rows.slots.at(slot).content.mutable()) {
                this.graph.connect(other.slot(slot), nodes.slot(value));
            }
        }
        const target = op.target;
        if (!is<ValueTarget>(target)) {
            return;
        }
        const closure = target.callee;
        if (!is<Id<Slot>>(closure)) {
            return;
        }
        for (let i: uint32 = 0; i < callee.captures.count; i += 1) {
            this.graph.connect(nodes.slot(closure), other.slot(callee.rows.pool.at(callee.captures, i)));
        }
    }

    private call(this: mut<Dependencies>, rows: BodyRows, nodes: Nodes, id: OperationId, op: Call): void {
        const child = this.visits.child(nodes.visit, id);
        const gate = nodes.gate(id);
        if (child !== null) {
            this.invoke(rows, nodes, op, gate, child);
        }
        const external = externalOfTarget(op.target);
        if (external === null) {
            if (child === null) {
                this.value(rows, nodes, op, gate);
            }
            return;
        }
        const device = this.visits.program.rows.externals.at(external).rules.effects.device;
        if (device === null) {
            return;
        }
        const role = device.role;
        const origin = rows.operations.at(id).origin;
        if (role !== null && role === "barrier" && !origin.role.same(roleAcknowledged)) {
            appendRow(this.checks, new Barrier(nodes.visit, gate, origin));
        }
        if (child !== null) {
            return;
        }
        const result = op.result;
        if (result !== null) {
            if (role !== null && role === "uniform") {
                this.read(rows, nodes, op, nodes.slot(result));
            } else if (role === null || role !== "has") {
                this.graph.connect(0, nodes.slot(result));
            }
        }
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            const value = argument(rows, op, i);
            if (is<Id<Slot>>(value) && rows.slots.at(value).content.mutable()) {
                this.graph.connect(0, nodes.slot(value));
            }
        }
    }

    // A continue skips the rest of this phase. A break also changes how
    // often the group reaches operations in the loop, including earlier ones.
    private leave(
        this: mut<Dependencies>,
        rows: BodyRows,
        nodes: Nodes,
        op: Leave,
        gate: uint32,
        pending: List<Section>,
    ): void {
        const exit = op.exit;
        if (is<ReturnExit>(exit)) {
            const value = exit.value;
            if (value !== null) {
                this.graph.connect(nodes.slot(value), nodes.result);
                this.graph.connect(gate, nodes.result);
            }
        }
        for (let i = rowCount(pending); i > 0; i -= 1) {
            const block = rowAt(pending, i - 1);
            if (!block.active) {
                continue;
            }
            if (block.block.count > 0) {
                this.graph.connect(gate, nodes.gate(rows.operation(block.block, 0)));
            }
            const loop = block.loop;
            if (loop === null) {
                continue;
            }
            if (is<ContinueExit>(exit) && loop.same(exit.loop)) {
                return;
            }
            this.graph.connect(gate, block.head);
            if (is<BreakExit>(exit) && loop.same(exit.loop)) {
                return;
            }
        }
    }

    private branch(
        this: mut<Dependencies>,
        rows: BodyRows,
        nodes: Nodes,
        id: OperationId,
        op: Choose | Advance,
        pending: mut<List<Section>>,
    ): void {
        const gate = nodes.gate(id);
        if (is<Advance>(op) && !this.visits.program.types.kind(rows.slots.at(op.source).type).same(kindSlice)) {
            // The contents of a fixed array do not determine its extent.
            appendRow(pending, new Section(op.end, gate, null, 0, false));
            return;
        }
        const test = gate + 1;
        this.tests.insert(test, 0, rowCount(this.origins));
        appendRow(this.origins, rows.operations.at(id).origin);
        this.graph.connect(gate, test);
        this.read(rows, nodes, op, test);
        if (is<Advance>(op)) {
            appendRow(pending, new Section(op.end, test, null, 0, false));
            return;
        }
        appendRow(pending, new Section(op.no, test, null, 0, false));
        appendRow(pending, new Section(op.yes, test, null, 0, false));
    }

    visit(this: mut<Dependencies>, visits: Visits, index: uint32, reports: mut<Reports>): boolean {
        const nodes = this.at(index);
        const body: borrow<Body> = visits.bodies.code(visits.program, visits.body(index)).body;
        const rows: borrow<BodyRows> = body.rows;
        if (index === 0) {
            for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
                this.graph.connect(0, nodes.slot(rows.pool.at(body.inputs, i)));
            }
        }
        let pending = createList<Section>();
        appendRow(pending, new Section(body.root, nodes.entry, null, 0, false));
        while (rowCount(pending) !== 0) {
            const current = popRow(pending);
            if (current.block.count === 0) {
                continue;
            }
            const id = rows.operation(current.block, 0);
            const gate = nodes.gate(id);
            this.graph.connect(current.from, gate);
            appendRow(pending, current.tail(gate));
            if (!visits.includes(index, id)) {
                continue;
            }
            const op = rows.operations.at(id).operation;
            if (is<Scope>(op)) {
                appendRow(pending, new Section(op.body, gate, null, 0, false));
            } else if (is<Choose | Advance>(op)) {
                this.branch(rows, nodes, id, op, pending);
            } else if (is<Loop>(op)) {
                const head = gate + 1;
                this.graph.connect(gate, head);
                appendRow(pending, new Section(op.step, head, op.mark, head, false));
                appendRow(pending, new Section(op.body, head, op.mark, head, false));
            } else if (is<Leave>(op)) {
                if (!reports.admitWork(chargePublication, rowCount(pending), visits.site(index))) {
                    return false;
                }
                this.leave(rows, nodes, op, gate, pending);
            } else if (is<Call>(op)) {
                this.call(rows, nodes, id, op);
            } else {
                this.value(rows, nodes, op, gate);
            }
        }
        return true;
    }

    // Record the first varying test on the path to each affected node.
    private causes(): Uint32Vector {
        let reached = zeros(this.graph.count());
        let pending = new Uint32Vector(this.graph.count());
        pending.append(0);
        reached.replace(0, 1);
        while (pending.count() !== 0) {
            const source = pending.pop();
            const reason = reached.at(source);
            for (let edge = this.graph.first(source); edge !== 0; edge = this.graph.next(edge)) {
                const target = this.graph.target(edge);
                if (reached.at(target) !== 0) {
                    continue;
                }
                const test = this.tests.lookup(target, 0);
                reached.replace(target, test === null || reason !== 1 ? reason : test + 2);
                pending.append(target);
            }
        }
        return move(reached);
    }

    check(reports: mut<Reports>): boolean {
        if (rowCount(this.checks) === 0) {
            return true;
        }
        const reached = this.causes();
        const syntax = this.visits.bindings.syntax();
        for (let i: uint32 = 0; i < rowCount(this.checks); i += 1) {
            const barrier = rowAt(this.checks, i);
            const reason = reached.at(barrier.gate);
            if (reason === 0) {
                continue;
            }
            const site = syntax.span(barrier.origin.node);
            const related =
                reason === 1 ? this.visits.site(barrier.visit) : syntax.span(rowAt(this.origins, reason - 2).node);
            let trail = createList<Span>();
            for (let at = barrier.visit; ; at = this.visits.at(at).parent) {
                // A native callback with no varying branch has its first call as the cause.
                const call = this.visits.site(at);
                if (compareSpans(related, call) !== 0) {
                    appendRow(trail, call);
                }
                if (at === 0) {
                    break;
                }
            }
            reports.report(Finding.traced(issueKERNEL04, site, related, move(trail)));
            return false;
        }
        return true;
    }
}

export function uniform(visits: Visits, reports: mut<Reports>): boolean {
    let nodes = createList<Nodes>();
    let count: uint32 = 1;
    for (let i: uint32 = 0; i < visits.count(); i += 1) {
        const rows: borrow<BodyRows> = visits.bodies.code(visits.program, visits.body(i)).body.rows;
        appendRow(nodes, new Nodes(i, count, rows.slots.count()));
        const size: uint32 = 2 + rows.slots.count() + 2 * rows.operations.count();
        if (!reports.admitWork(chargePublication, size, visits.site(i))) {
            return false;
        }
        count += size;
    }
    let edges = new Dependencies(visits, move(nodes), count);
    for (let i: uint32 = 0; i < visits.count(); i += 1) {
        if (!edges.visit(visits, i, reports)) {
            return false;
        }
    }
    return edges.check(reports);
}
