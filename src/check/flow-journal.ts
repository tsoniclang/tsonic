import { chargeFlow } from "../diagnostics/dimensions.js";
import { type Crossing, type CrossingId, Crossings } from "./continuations.js";
import { Holes } from "./fragments.js";
import { Dependencies, type Feedback, type InputId, repeatRound, stableRound, View } from "./dependencies.js";
import type { Place } from "./places.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { Span } from "../source/span.js";
import { move, Error, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Types } from "../types/formation.js";
import type { Syntax } from "../syntax/tree.js";
import { Fact, empty, partial, ready, uncrossed, sameFact, Cell, Change, Split, either, mergeFact, contribution,
    Arrival, type Incoming, Iteration } from "./flow-facts.js";

export class FlowJournal {
    gaps: Holes;
    private continuation: Uint32Vector | null;
    private history: Crossings | null;
    private scoped: Uint32Vector | null;
    indices: PairIndex;
    cells: List<Cell>;
    private changes: List<Change>;
    private boundary: uint32;
    iterations: List<Iteration>;
    refined: List<Place>;
    private dependencies: Dependencies | null;
    private reach: InputId | null;
    readyFields: uint32;

    constructor() {
        this.gaps = new Holes();
        this.continuation = null;
        this.history = null;
        this.scoped = null;
        this.indices = new PairIndex();
        this.cells = createList<Cell>();
        this.changes = createList<Change>();
        this.boundary = 0;
        this.iterations = createList<Iteration>();
        this.refined = createList<Place>();
        this.dependencies = null;
        this.reach = null;
        this.readyFields = 0;
    }

    establish(this: mut<FlowJournal>, source: NodeId): void {
        const slot = rowCount(this.cells);
        const existing = this.indices.insert(source.position, 5, slot);
        if (existing === null) {
            appendRow(this.cells, Cell.storage(source.position, uncrossed));
            if (this.continuation === null) this.continuation = new Uint32Vector(0xffff_ffff);
            this.continuation.append(slot);
        } else this.transition(existing, uncrossed);
    }

    suspend(this: mut<FlowJournal>, cut: NodeId, site: Span, reports: mut<Reports>): boolean {
        if (this.continuation === null) return true;
        const count = this.continuation.count();
        if (!reports.admitWork(chargeFlow, count, site)) return false;
        if (this.history === null) this.history = new Crossings();
        for (let index: uint32 = 0; index < count; index += 1) {
            if (this.continuation === null || this.history === null) throw new Error("Missing suspension history");
            const slot = this.continuation.at(index);
            const previous = rowAt(this.cells, slot).state.history();
            const next = this.history.extend(cut, previous);
            this.transition(slot, Fact.held(next));
        }
        return true;
    }

    crossing(id: CrossingId): Crossing {
        if (this.history === null) throw new Error("Missing continuation history");
        return this.history.at(id);
    }

    crossings(source: NodeId): CrossingId | null {
        const slot = this.indices.lookup(source.position, 5);
        if (slot === null) return null;
        return rowAt(this.cells, slot).state.history();
    }

    grant(this: mut<FlowJournal>, local: NodeId, ordinal: uint32, lifetime: NodeId, backing: NodeId | null): void {
        const next = rowCount(this.cells);
        const existing = this.indices.insert(local.position, 6 + ordinal, next);
        if (existing === null) {
            appendRow(this.cells, new Cell(lifetime.position, empty, null, true, backing));
            if (backing !== null) {
                if (this.scoped === null) this.scoped = new Uint32Vector(0xffff_ffff);
                this.scoped.append(next);
            }
        }
        this.transition(existing ?? next, ready);
    }

    expire(this: mut<FlowJournal>, local: NodeId, ordinal: uint32): void {
        const slot = this.indices.lookup(local.position, 6 + ordinal);
        if (slot !== null) this.transition(slot, partial);
    }

    retire(this: mut<FlowJournal>, local: NodeId, ordinal: uint32): void {
        const slot = this.indices.lookup(local.position, 6 + ordinal);
        if (slot !== null) this.transition(slot, empty);
    }

    holds(local: NodeId, ordinal: uint32): boolean {
        const slot = this.indices.lookup(local.position, 6 + ordinal);
        return slot !== null && !rowAt(this.cells, slot).state.readiness().empty();
    }

    granted(local: NodeId, ordinal: uint32): boolean {
        const slot = this.indices.lookup(local.position, 6 + ordinal);
        return slot !== null && rowAt(this.cells, slot).state.readiness().ready();
    }

    refinedSlot(position: uint32): uint32 {
        const slot = this.indices.lookup(rowAt(this.refined, position).id.index(), 2);
        if (slot === null) throw new Error("Lost refined place");
        return slot;
    }

    deferChoice(this: mut<FlowJournal>, node: NodeId, site: Span, inputs: owned<List<View>>): InputId {
        if (this.dependencies === null) throw new Error("Missing loop dependencies");
        return this.dependencies.defer(node, site, move(inputs));
    }

    diagnoseChoices(this: mut<FlowJournal>, reports: mut<Reports>): boolean {
        if (this.dependencies === null) throw new Error("Missing loop dependencies");
        return this.dependencies.diagnose(reports);
    }

    openChoice(node: NodeId): boolean {
        return this.dependencies !== null && this.dependencies.open(node);
    }

    hasIteration(): boolean { return rowCount(this.iterations) !== 0; }

    iterationRead(node: NodeId): View | null {
        return this.iteration().read(node);
    }

    restoreType(this: mut<FlowJournal>, place: Place, effect: InputId | null): void {
        const slot = this.indices.lookup(place.id.index(), 2);
        if (slot === null) return;
        if (effect === null) {
            this.restoreInitial(slot);
            return;
        }
        const view = rowAt(this.cells, slot).state.view;
        if (view === null || this.dependencies === null) throw new Error("Unknown conditional write");
        if (view.type.position === place.storage.position) return;
        const inputs = this.dependencies.join(view.inputs, effect);
        this.transition(slot, Fact.refined(view.type, view.test, inputs));
    }

    leaveScope(this: mut<FlowJournal>, syntax: Syntax, block: NodeId, reports: mut<Reports>): boolean {
        if (this.scoped !== null) {
            const count = this.scoped.count();
            if (!reports.admitWork(chargeFlow, count, syntax.span(block))) return false;
            for (let index: uint32 = 0; index < count; index += 1) {
                if (this.scoped === null) throw new Error("Missing scoped storage");
                const slot = this.scoped.at(index);
                const cell = rowAt(this.cells, slot);
                if (cell.state.readiness().ready() && cell.backing !== null && cell.backing.position >= block.position
                    && cell.local !== null && cell.local < block.position) this.transition(slot, partial);
            }
        }
        if (this.gaps.count() === 0) return true;
        const end = syntax.span(block);
        const site = new Span(end.key(), end.end() - 1, end.end());
        if (this.gaps.complete(block, site, reports)) return true;
        if (reports.stopped() || !reports.admitWork(chargeFlow, this.gaps.count(), site)) return false;
        for (let index = this.gaps.count(); index > 0; index -= 1) {
            const place = this.gaps.leaving(index - 1, block);
            if (place === null) continue;
            const slot = this.indices.lookup(place.index(), 4);
            if (slot === null) throw new Error("Missing expired field");
            this.restoreInitial(slot);
        }
        return false;
    }

    private restoreInitial(this: mut<FlowJournal>, slot: uint32): void {
        const initial = rowAt(this.cells, slot).initial;
        this.transition(slot, initial);
    }

    transition(this: mut<FlowJournal>, slot: uint32, after: Fact): void {
        let cell = editRow(this.cells, slot);
        if (sameFact(cell.state, after, false)) return;
        if (rowCount(this.iterations) !== 0 || (this.boundary !== 0 && (cell.fragment !== null || cell.local === null || cell.local < this.boundary))) {
            appendRow(this.changes, new Change(slot, cell.state, after));
        }
        if (cell.fragment !== null) this.gaps.set(cell.fragment, after.readiness().ready());
        if (cell.local === null && after.readiness().ready()) this.readyFields += 1;
        cell.state = after;
    }

    conditional(this: mut<FlowJournal>, decision: InputId): void {
        if (this.dependencies === null) throw new Error("No pending continuation");
        this.reach = this.dependencies.join(this.reach, decision);
    }

    split(this: mut<FlowJournal>, statement: NodeId): Split {
        const split = new Split(rowCount(this.changes), this.boundary, this.reach);
        this.boundary = statement.position;
        return move(split);
    }

    private undo(this: mut<FlowJournal>, change: Change): void {
        let cell = editRow(this.cells, change.slot);
        if (cell.fragment !== null) this.gaps.set(cell.fragment, change.before.readiness().ready());
        if (cell.local === null && change.after.readiness().ready()) this.readyFields -= 1;
        cell.state = change.before;
    }

    private restore(this: mut<FlowJournal>, mark: uint32, saved: mut<List<Change>>, normal: boolean,
        site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.changes) - mark, site)) return false;
        while (rowCount(this.changes) > mark) {
            const change = popRow(this.changes);
            this.undo(change);
            if (normal) appendRow(saved, move(change));
        }
        return true;
    }

    alternate(this: mut<FlowJournal>, split: mut<Split>, normal: boolean, site: Span, reports: mut<Reports>): boolean {
        split.firstPath = this.reach;
        this.reach = split.entry;
        return this.restore(split.mark, split.first, normal, site, reports);
    }

    private project(this: mut<FlowJournal>, changes: List<Change>, first: boolean): void {
        for (let index = rowCount(changes); index !== 0; index -= 1) {
            const change = rowAt(changes, index - 1);
            let cell = editRow(this.cells, change.slot);
            if (first) cell.first = change.after;
            else cell.second = change.after;
        }
    }

    private combine(this: mut<FlowJournal>, changes: List<Change>, left: boolean, right: boolean, firstPath: InputId | null,
        types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(changes); index += 1) {
            const slot = rowAt(changes, index).slot;
            let cell = editRow(this.cells, slot);
            if (cell.first === null && cell.second === null) continue;
            const first = left && right && cell.first !== null
                ? contribution(this.dependencies, cell.initial.view, cell.state, cell.first, firstPath, types, site, reports) : cell.first ?? cell.state;
            if (first === null) return false;
            const second = left && right && cell.second !== null
                ? contribution(this.dependencies, cell.initial.view, cell.state, cell.second, this.reach, types, site, reports) : cell.second ?? cell.state;
            if (second === null) return false;
            const result = left && right ? mergeFact(this.dependencies, this.history, cell, first, second, types, site, reports) : left ? first : second;
            if (result === null) return false;
            cell.first = null;
            cell.second = null;
            this.transition(slot, result);
        }
        return true;
    }

    join(this: mut<FlowJournal>, split: mut<Split>, left: boolean, right: boolean, types: mut<Types>,
        site: Span, reports: mut<Reports>): boolean {
        if (!this.restore(split.mark, split.second, right, site, reports)) return false;
        this.boundary = split.outer;
        this.project(split.first, true);
        this.project(split.second, false);
        if (!this.combine(split.first, left, right, split.firstPath, types, site, reports)
            || !this.combine(split.second, left, right, split.firstPath, types, site, reports)) return false;
        if (left) this.reach = right ? either(this.dependencies, split.firstPath, this.reach) : split.firstPath;
        return true;
    }

    beginIteration(this: mut<FlowJournal>, body: NodeId, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.refined), site)) return false;
        if (this.dependencies === null) this.dependencies = new Dependencies();
        const loop = new Iteration(rowCount(this.changes), body.position, this.boundary, this.dependencies, this.reach);
        appendRow(this.iterations, move(loop));
        this.boundary = body.position;
        for (let index: uint32 = 0; index < rowCount(this.refined); index += 1) {
            const slot = this.refinedSlot(index);
            const cell = rowAt(this.cells, slot);
            const value = cell.state.view;
            if (value === null || value.test === null) continue;
            const inputs = this.loopDependencies().header(value.inputs);
            this.transition(slot, Fact.refined(value.type, value.test, inputs));
        }
        const mark = this.mark();
        editLast(this.iterations).mark = mark;
        return true;
    }

    private loopDependencies(this: mut<FlowJournal>): mut<Dependencies> {
        if (this.dependencies === null) throw new Error("Missing loop dependencies");
        return this.dependencies;
    }

    private iteration(): borrow<Iteration> {
        const count = rowCount(this.iterations);
        if (count === 0) throw new Error("Missing iteration");
        return rowAt(this.iterations, count - 1);
    }

    rewindIteration(this: mut<FlowJournal>, site: Span, reports: mut<Reports>): boolean {
        const mark = this.iteration().mark;
        return this.rewind(mark, site, reports);
    }

    arrive(this: mut<FlowJournal>, incoming: mut<Incoming>, types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        const mark = this.iteration().mark;
        const boundary = this.iteration().boundary;
        return this.collect(mark, boundary, incoming, types, site, reports);
    }

    restoreBoundary(this: mut<FlowJournal>, split: Split): void {
        this.boundary = split.outer;
        this.reach = split.entry;
    }

    collect(this: mut<FlowJournal>, mark: uint32, boundary: uint32, incoming: mut<Incoming>,
        types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.changes) - mark, site)) return false;
        incoming.reach = incoming.paths === 0 ? this.reach : either(this.dependencies, incoming.reach, this.reach);
        incoming.paths += 1;
        for (let index = mark; index < rowCount(this.changes); index += 1) {
            const change = rowAt(this.changes, index);
            const cell = rowAt(this.cells, change.slot);
            if (cell.local !== null && cell.local >= boundary) continue;
            const prior = incoming.positions.insert(change.slot, 0, rowCount(incoming.rows));
            if (prior !== null && rowAt(incoming.rows, prior).latest === incoming.paths) continue;
            const crossing = cell.backing !== null && cell.backing.position >= boundary && cell.state.readiness().ready();
            const value = crossing ? partial : contribution(this.dependencies, cell.initial.view, change.before, cell.state, this.reach, types, site, reports);
            if (value === null) return false;
            if (prior === null) appendRow(incoming.rows, new Arrival(change.slot, change.before, incoming.paths, value));
            else if (!this.merge(incoming.paths, editRow(incoming.rows, prior), value, types, site, reports)) return false;
        }
        return true;
    }

    collectSupports(mark: uint32, boundary: NodeId, incoming: mut<Incoming>, site: Span, reports: mut<Reports>): boolean {
        if (incoming.paths !== 1) throw new Error("Expected a single operand exit");
        if (!reports.admitWork(chargeFlow, rowCount(this.changes) - mark, site)) return false;
        for (let index = mark; index < rowCount(this.changes); index += 1) {
            const change = rowAt(this.changes, index);
            const cell = rowAt(this.cells, change.slot);
            if (!cell.support || cell.local === null || cell.local >= boundary.position) continue;
            const prior = incoming.positions.insert(change.slot, 0, rowCount(incoming.rows));
            if (prior === null) appendRow(incoming.rows, new Arrival(change.slot, change.before, 1, cell.state));
            else editRow(incoming.rows, prior).value = cell.state;
        }
        return true;
    }

    include(this: mut<FlowJournal>, incoming: mut<Incoming>, path: Incoming, types: mut<Types>, site: Span,
        reports: mut<Reports>): boolean {
        if (path.paths !== 1) throw new Error("Expected one handler continuation");
        if (!reports.admitWork(chargeFlow, rowCount(path.rows), site)) return false;
        incoming.reach = incoming.paths === 0 ? path.reach : either(this.dependencies, incoming.reach, path.reach);
        incoming.paths += 1;
        for (let index: uint32 = 0; index < rowCount(path.rows); index += 1) {
            const row = rowAt(path.rows, index);
            const prior = incoming.positions.insert(row.slot, 0, rowCount(incoming.rows));
            if (prior === null) appendRow(incoming.rows, new Arrival(row.slot, row.before, incoming.paths, row.value));
            else if (!this.merge(incoming.paths, editRow(incoming.rows, prior), row.value, types, site, reports)) return false;
        }
        return true;
    }

    private merge(this: mut<FlowJournal>, path: uint32, row: mut<Arrival>, value: Fact,
        types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        const merged = mergeFact(this.dependencies, this.history, rowAt(this.cells, row.slot), row.value, value, types, site, reports);
        if (merged === null) return false;
        row.value = merged;
        row.latest = path;
        row.count += 1;
        return true;
    }

    mark(): uint32 { return rowCount(this.changes); }

    rewind(this: mut<FlowJournal>, mark: uint32, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.changes) - mark, site)) return false;
        while (rowCount(this.changes) > mark) {
            const change = popRow(this.changes);
            this.undo(change);
        }
        return true;
    }

    resume(this: mut<FlowJournal>, incoming: Incoming, types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(incoming.rows), site)) return false;
        this.reach = incoming.reach;
        for (let index: uint32 = 0; index < rowCount(incoming.rows); index += 1) {
            const row = rowAt(incoming.rows, index);
            const cell = rowAt(this.cells, row.slot);
            const value = row.count === incoming.paths ? row.value : mergeFact(this.dependencies, this.history, cell, row.before, row.value, types, site, reports);
            if (value === null) return false;
            this.transition(row.slot, value);
        }
        return true;
    }

    feedback(this: mut<FlowJournal>, back: Incoming, types: mut<Types>, site: Span,
        reports: mut<Reports>): Feedback | null {
        if (!reports.admitWork(chargeFlow, rowCount(back.rows), site)) return null;
        let widened = createList<Change>();
        for (let index: uint32 = 0; index < rowCount(back.rows); index += 1) {
            const row = rowAt(back.rows, index);
            const cell = rowAt(this.cells, row.slot);
            const entry = cell.state;
            if (this.dependencies === null) throw new Error("Missing loop dependencies");
            const merged = mergeFact(this.dependencies, this.history, cell, entry, row.value, types, site, reports);
            if (merged === null) return null;
            if (entry.view === null || merged.view === null) {
                if (!sameFact(entry, merged, false)) appendRow(widened, new Change(row.slot, entry, merged));
            } else if (entry.view.type.position !== merged.view.type.position) {
                appendRow(widened, new Change(row.slot, entry, merged));
            } else if (entry.view.inputs !== null && row.value.view !== null) {
                this.loopDependencies().link(entry.view.inputs, row.value.view.inputs);
            }
        }
        const result = rowCount(widened) !== 0 ? repeatRound : rowCount(this.iterations) === 1 ? this.loopDependencies().solve(reports) : stableRound;
        if (result === null || !result.repeat()) return result;
        const base = this.iteration().base;
        if (!this.rewind(base, site, reports)) return null;
        const loop = this.iteration();
        const entry = loop.entry;
        const choices = loop.choices;
        const size = loop.size;
        this.reach = entry;
        this.loopDependencies().rewind(choices, size);
        for (let index: uint32 = 0; index < rowCount(widened); index += 1) {
            const change = rowAt(widened, index);
            const previous = rowAt(this.cells, change.slot).state.view;
            const next = change.after.view;
            if (next === null || next.test === null) this.transition(change.slot, change.after);
            else {
                if (previous === null) throw new Error("Invalid refinement input");
                this.transition(change.slot, Fact.refined(next.type, previous.test, previous.inputs));
            }
        }
        return result;
    }

    endIteration(this: mut<FlowJournal>, body: NodeId, repeat: boolean, site: Span, reports: mut<Reports>): boolean {
        const loop = popRow(this.iterations);
        if (this.boundary !== loop.boundary || loop.boundary !== body.position) throw new Error("Unclosed iteration");
        if (!repeat && rowCount(this.iterations) === 0) {
            if (!reports.admitWork(chargeFlow, rowCount(this.refined), site)) return false;
            for (let index: uint32 = 0; index < rowCount(this.refined); index += 1) {
                const slot = this.refinedSlot(index);
                const state = rowAt(this.cells, slot).state.view;
                if (state !== null && state.inputs !== null) this.transition(slot, Fact.refined(state.type, state.test, null));
            }
            this.dependencies = null;
            this.reach = null;
        }
        this.boundary = loop.parent;
        if (this.boundary === 0) {
            while (rowCount(this.changes) > loop.base) popRow(this.changes);
        }
        return true;
    }
}
