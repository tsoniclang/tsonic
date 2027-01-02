import { Declare, type Sequence, type StatementKind } from "@core/bodies/statements";
import { Enter, samePoint, type ScopeRef, StatementRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import {
    Action,
    type Arrive,
    GeneralRef,
    Ordered,
    OrderedStart,
    type Region,
    ReleaseStorage,
    StepRef,
} from "@program/targets/control/cleanup";
import {
    type Departure,
    EntryKey,
    FinalizeAt,
    type ItemDelivery,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldRun, ownStruct } from "../../layout/class.js";
import { Scopes, Written } from "../../layout/scopes.js";
import { armType } from "../../layout/typing.js";
import { Reference, Syntax } from "../../tree/expression.js";
import { Direct } from "../../tree/routine.js";
import { Assign, Declare as NativeDeclare, If, Try } from "../../tree/statement.js";
import { type Frame, mark } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { fieldSlot } from "../types/declared.js";
import { applyChanges, flag, writeEnd } from "./ends.js";

export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32, limit: uint32): void {
    const origin = frame.line;
    const blockAtEntry = frame.routine.current;
    let remaining: uint32 = 0;
    for (let i: uint32 = first; i < limit; i += 1) {
        const item = rowAt(region.ends, i);
        const more = item.fails && i + 1 < limit;
        if (more) {
            const block = frame.routine.child();
            const next = frame.routine.child();
            frame.emit(new Try(block, null, null, next));
            frame.routine.enter(block);
            remaining = next;
        }
        frame.line = mark(source, item.site);
        const guard = item.condition;
        if (guard !== null) {
            const yes = frame.routine.child();
            const test = flag(frame, guard, true);
            frame.emit(new If(test, yes, null));
            frame.routine.enter(yes);
        }
        applyChanges(frame, source, item.before);
        writeEnd(frame, source, item.work);
        if (guard !== null) {
            frame.routine.leave();
        }
        if (more) {
            frame.routine.leave();
            frame.routine.enter(remaining);
        }
    }
    frame.routine.enter(blockAtEntry);
    frame.line = origin;
}

export function selectNative(frame: mut<Frame>, departure: Departure, write: boolean): boolean {
    if (frame.waiting.len() === 0) {
        return false;
    }
    let found = false;
    for (let i: uint32 = 0; i <= rowCount(departure.continuation); i += 1) {
        const destination = i === 0 ? departure.arrival : rowAt(departure.continuation, i - 1);
        if (is<FinalizeAt>(destination)) {
            const selector: uint32 | null = frame.waiting.get(destination.body.position);
            if (selector !== null) {
                if (!write) {
                    return true;
                }
                found = true;
                const home = frame.add(new Reference(selector));
                const index = frame.add(new Syntax([`${destination.context}U`], []));
                frame.emit(new Assign(home, index, "="));
            }
        }
    }
    return found;
}

export function protectedStep(frame: Frame, source: Source, scope: ScopeRef | null, step: StepRef): boolean {
    if (scope === null || !frame.protectedScopes.containsKey(scope.position)) {
        return false;
    }
    const region = rowAt(source.cleanup.regions, scope.position);
    return (
        region !== null &&
        is<GeneralRef>(region.form) &&
        region.form.owner.serial === step.plan.owner.serial &&
        region.form.position === step.plan.position
    );
}

// A lexical finally runs after the departure code. No entry written in
// that code can follow a deferred end on the same path.
function explicitTail(frame: Frame, source: Source, scope: ScopeRef, start: EntryKey | Arrive): boolean {
    let next = start;
    while (is<EntryKey>(next)) {
        const step = rowAt(source.cleanup.entries, next.position);
        const owner = step.scope;
        const work = step.start;
        const first = owner === null ? null : frame.protectedScopes.get(owner.position);
        if (
            rowCount(step.sample) !== 0 ||
            rowCount(step.changes) !== 0 ||
            (is<StepRef>(work) && !protectedStep(frame, source, owner, work)) ||
            (is<OrderedStart>(work) &&
                owner !== null &&
                owner.position !== scope.position &&
                (first === null || work.index < first))
        ) {
            return true;
        }
        next = step.success;
    }
    return false;
}

export function explicitEnds(frame: mut<Frame>, source: Source, scope: ScopeRef): boolean {
    for (let i: uint32 = 0; i < rowCount(source.cleanup.entries); i += 1) {
        const entry = rowAt(source.cleanup.entries, i);
        if (
            entry.scope === null ||
            entry.scope.position !== scope.position ||
            !is<OrderedStart | StepRef>(entry.start)
        ) {
            continue;
        }
        if (explicitTail(frame, source, scope, entry.success)) {
            return true;
        }
        const failure: borrow<Departure | null> = entry.onFailure;
        if (
            failure !== null &&
            (selectNative(frame, failure, false) ||
                explicitTail(frame, source, scope, source.cleanup.first(failure.entry)))
        ) {
            return true;
        }
    }
    return false;
}

export function protectedStarts(source: Source, region: Ordered): (Enter | StatementRef | null)[] {
    let result: (Enter | StatementRef | null)[] = [];
    let residual = false;
    let fails = false;
    for (let i: uint32 = 0; i < rowCount(region.ends); i += 1) {
        const end = rowAt(region.ends, i);
        const active = end.activeFrom;
        fails = fails || end.fails;
        let start: Enter | StatementRef | null = null;
        if (active !== null && end.condition === null) {
            if (is<Enter>(active)) {
                start = active;
            } else if (is<StatementRef>(active.node)) {
                const statement = source.body.statement(active.node);
                if (is<Declare<Use>>(statement.kind) && samePoint(statement.kind.complete, active)) {
                    start = active.node;
                }
            }
        }
        residual = residual || start === null;
        result.push(start);
    }
    if (residual && fails) {
        return [];
    }
    return move(result);
}

export class Intervals {
    starts: (Enter | StatementRef | null)[];
    before: Map<uint32, uint32>;
    actions: uint32[];
    constructor() {
        this.starts = [];
        this.actions = [];
        this.before = new Map<uint32, uint32>();
    }
}

// Inspect only the storage End actually visits. A cleared list has no
// elements, a cleared union no active arm and a separate record no data.
function inert(source: Source, root: TypeId): boolean {
    let todo: TypeId[] = [root];
    let seen = new Set<uint32>();
    let scopes = new Scopes(null);
    for (let i: uint32 = 0; i < todo.len(); i += 1) {
        const id = todo[i];
        if (!seen.insert(id.position)) {
            continue;
        }
        if (
            source.program.types.open(id) ||
            source.layout.shapes.selected.facts.hasDuty(id) ||
            source.program.types.carrier(id) !== null
        ) {
            return false;
        }
        const type = armType(source.layout.shapes, id);
        const written = new Written(id, 0);
        if (!type.storage() || type.indirect || type.foreign()) {
            return false;
        }
        if (type.union || (type.block && source.program.types.kind(id).same(kindList))) {
            continue;
        }
        if (!ownStruct(source.program, id)) {
            return false;
        }
        if (type.separate) {
            continue;
        }
        const fields = fieldRun(source.program, id);
        for (let f: uint32 = 0; f < fields.count; f += 1) {
            const field = fieldSlot(source.layout.shapes, scopes, written, f);
            if (field.storage() && !field.cell) {
                todo.push(fieldAt(source.program, id, f).type);
            }
        }
    }
    return true;
}

function declared(frame: Frame, source: Source, node: Sequence): Map<uint32, uint32> {
    let declarations = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < rowCount(node.children); i += 1) {
        const ref = rowAt(node.children, i);
        const statement = source.body.statement(ref);
        const item: borrow<StatementKind<Use, Suspension, ItemDelivery>> = statement.kind;
        if (!is<Declare<Use>>(item) || item.initial === null) {
            continue;
        }
        const binding = source.body.binding(item.binding);
        if (
            !binding.mode.owned() ||
            binding.lendInitial ||
            binding.storage.partial ||
            binding.storage.sharedCell ||
            binding.storage.requiresBacking ||
            binding.storage.captured ||
            binding.storage.escapes
        ) {
            continue;
        }
        const slot = frame.homes.local(item.binding);
        const local = frame.routine.variables[slot];
        if (
            !local.mode.isEmpty() ||
            local.captured ||
            local.conditional ||
            !local.backing.isEmpty() ||
            !local.type.storage()
        ) {
            continue;
        }
        declarations.set(item.binding.position, i);
    }
    return move(declarations);
}

// A general region can have a different last end on two exits. It
// still has one native stack if the omitted homes are inert after Take.
function physical(frame: Frame, source: Source, node: Sequence, ref: GeneralRef): Intervals {
    const steps = rowAt(source.cleanup.generals, ref.position);
    const positions = declared(frame, source, node);
    let chosen = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < rowCount(steps.steps); i += 1) {
        const step = rowAt(steps.steps, i);
        if (
            !is<Action>(step) ||
            step.failure !== null ||
            rowCount(step.before) !== 0 ||
            !is<ReleaseStorage>(step.work)
        ) {
            return new Intervals();
        }
        const binding = step.work.binding;
        const at = positions.get(binding.position);
        if (at === null) {
            return new Intervals();
        }
        const next = step.success;
        if (next !== null) {
            if (next.plan.position !== ref.position) {
                return new Intervals();
            }
            const following = rowAt(steps.steps, next.position);
            if (!is<Action>(following) || !is<ReleaseStorage>(following.work)) {
                return new Intervals();
            }
            const prior = positions.get(following.work.binding.position);
            if (prior === null || prior >= at) {
                return new Intervals();
            }
        }
        if (!chosen.containsKey(at)) {
            if (!inert(source, source.body.binding(binding).type)) {
                return new Intervals();
            }
            chosen.set(at, i);
        }
    }
    for (let i: uint32 = 0; i < rowCount(source.cleanup.entries); i += 1) {
        const entry = rowAt(source.cleanup.entries, i);
        const here = entry.scope !== null && entry.scope.position === node.scope.position;
        if (is<StepRef>(entry.start) && (entry.start.plan.position === ref.position) !== here) {
            return new Intervals();
        }
        if (!here) {
            continue;
        }
        if (
            entry.install !== null ||
            entry.onFailure !== null ||
            rowCount(entry.sample) !== 0 ||
            rowCount(entry.changes) !== 0 ||
            is<OrderedStart>(entry.start)
        ) {
            return new Intervals();
        }
    }
    let result = new Intervals();
    let i = rowCount(node.children);
    while (i !== 0) {
        i -= 1;
        const step = chosen.get(i);
        if (step !== null) {
            result.starts.push(rowAt(node.children, i));
            result.actions.push(step);
        }
    }
    return move(result);
}

// The first owner remains a normal initialized declaration. Later owners
// need an inert zero home, since an earlier expression may skip acquisition.
function groupPhysical(frame: Frame, source: Source, node: Sequence, region: Region, plan: mut<Intervals>): void {
    if (plan.starts.len() < 2) {
        return;
    }
    const positions = declared(frame, source, node);
    let earlier: uint32 | null = null;
    let index = plan.starts.len();
    while (index !== 0) {
        index -= 1;
        const start = plan.starts[index];
        const previous = earlier;
        earlier = null;
        if (!is<StatementRef>(start)) {
            continue;
        }
        const declaration = source.body.statement(start);
        const item: borrow<StatementKind<Use, Suspension, ItemDelivery>> = declaration.kind;
        if (!is<Declare<Use>>(item)) {
            continue;
        }
        const at = positions.get(item.binding.position);
        if (at === null || !inert(source, source.body.binding(item.binding).type)) {
            continue;
        }
        if (is<Ordered>(region.form)) {
            const end = rowAt(region.form.ends, index);
            if (
                !is<ReleaseStorage>(end.work) ||
                end.work.binding.position !== item.binding.position ||
                end.fails ||
                end.condition !== null ||
                rowCount(end.before) !== 0
            ) {
                continue;
            }
        }
        earlier = at;
        if (previous !== null && previous < at) {
            plan.before.set(index, frame.homes.local(item.binding));
            plan.starts[index] = plan.starts[index + 1];
        }
    }
}

export function openInterval(frame: mut<Frame>, plan: Intervals, first: uint32, stop: uint32): void {
    let i = stop;
    while (i > first) {
        i -= 1;
        const home = plan.before.get(i);
        if (home !== null) {
            const blank = frame.add(new Syntax(["default"], []));
            frame.emit(new NativeDeclare(home, blank, false));
            frame.predeclared.insert(home);
        }
    }
}

export function intervals(frame: mut<Frame>, source: Source, node: Sequence, region: Region | null): Intervals {
    let result = new Intervals();
    if (region === null || explicitEnds(frame, source, node.scope)) {
        return move(result);
    }
    if (is<Ordered>(region.form)) {
        result.starts = protectedStarts(source, region.form);
        if (is<Direct>(frame.routine.execution) && result.starts.len() !== 0) {
            const positions = declared(frame, source, node);
            for (let i: uint32 = 0; i < result.starts.len(); i += 1) {
                const end = rowAt(region.form.ends, i);
                if (
                    result.starts[i] !== null ||
                    end.fails ||
                    end.condition !== null ||
                    end.activeFrom !== null ||
                    rowCount(end.before) !== 0 ||
                    !is<ReleaseStorage>(end.work)
                ) {
                    continue;
                }
                const binding = end.work.binding;
                const at = positions.get(binding.position);
                if (at !== null && inert(source, source.body.binding(binding).type)) {
                    result.starts[i] = rowAt(node.children, at);
                }
            }
            groupPhysical(frame, source, node, region, result);
        }
        return move(result);
    }
    if (!is<Direct>(frame.routine.execution) || rowCount(region.initial) !== 0) {
        return move(result);
    }
    let plan = physical(frame, source, node, region.form);
    groupPhysical(frame, source, node, region, plan);
    return move(plan);
}

export function closePhysical(frame: mut<Frame>, source: Source, region: Region, index: uint32): void {
    if (is<Ordered>(region.form)) {
        throw new Error("Expected a physical step");
    }
    const step = rowAt(rowAt(source.cleanup.generals, region.form.position).steps, index);
    if (!is<Action>(step) || !is<ReleaseStorage>(step.work)) {
        throw new Error("Expected a physical release");
    }
    const prior = frame.line;
    frame.line = mark(source, step.site);
    writeEnd(frame, source, step.work);
    frame.line = prior;
}
