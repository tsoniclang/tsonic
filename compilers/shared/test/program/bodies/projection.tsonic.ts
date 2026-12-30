import { zeros } from "../../../src/base/identity/uint32-vector.js";
import type { Body } from "../../../src/core/bodies/body.js";
import { BindingRef, ExpressionRef, StatementRef, type ScopeRef } from "../../../src/core/bodies/structure.js";
import { type borrow, Error, is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import type { SelectedBody } from "../../../src/program/targets/control/bodies.js";
import {
    type Arrive,
    type Cleanup,
    EndValue,
    EnterCleanup,
    type Entry,
    type GeneralRef,
    Guarded,
    Install,
    NoWork,
    Ordered,
    OrderedStart,
    ReleaseStorage,
    type Step,
    StepRef,
    type Work,
} from "../../../src/program/targets/control/cleanup.js";
import {
    type Change,
    type Departure,
    EntryKey,
    type Event,
    Outcomes,
    type Guard,
} from "../../../src/program/targets/control/events.js";

// The denominator contains only lexical regions. Count local stores independently,
// even when the store and an ordered exit are in the same lexical scope.
export class Counts {
    empty: uint32;
    ordered: uint32;
    general: uint32;
    replacements: uint32;
    releases: uint32;
    branching: uint32;
    fallible: uint32;
    branchingAndFallible: uint32;
    straight: uint32;

    constructor() {
        this.empty = 0;
        this.ordered = 0;
        this.general = 0;
        this.replacements = 0;
        this.releases = 0;
        this.branching = 0;
        this.fallible = 0;
        this.branchingAndFallible = 0;
        this.straight = 0;
    }
}

function scope(plan: Cleanup, id: ScopeRef): void {
    if (id.owner.serial !== plan.owner.serial || id.position >= rowCount(plan.regions)) {
        throw new Error("Cleanup refers to a foreign or missing scope");
    }
}

function entry(plan: Cleanup, key: EntryKey): void {
    if (key.owner.serial !== plan.owner.serial || key.position >= rowCount(plan.entries)) {
        throw new Error("Cleanup refers to a foreign or missing entry");
    }
}

function general(plan: Cleanup, id: GeneralRef): void {
    if (id.owner.serial !== plan.owner.serial || id.position >= rowCount(plan.generals)) {
        throw new Error("Cleanup refers to a foreign or missing plan");
    }
}

function step(plan: Cleanup, ref: StepRef | null): void {
    if (ref === null) {
        return;
    }
    general(plan, ref.plan);
    if (ref.position >= rowCount(rowAt(plan.generals, ref.plan.position).steps)) {
        throw new Error("Missing general cleanup step");
    }
}

// A projection must be executable with its own guard inventory alone.
function initialized(plan: Cleanup, guard: Guard): void {
    scope(plan, guard.scope);
    const region = rowAt(plan.regions, guard.scope.position);
    if (region !== null) {
        for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
            const item = rowAt(region.initial, i).guard;
            if (item.position === guard.position && item.scope.position === guard.scope.position) {
                return;
            }
        }
    }
    throw new Error("Projected guard has no initial value");
}

function checkChanges(plan: Cleanup, changes: List<Change>): void {
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const change = rowAt(changes, i);
        initialized(plan, change.guard);
        const unless = change.unless;
        if (unless !== null) {
            initialized(plan, unless);
        }
    }
}

function checkEntry(plan: Cleanup, row: Entry, position: uint32): void {
    entry(plan, row.key);
    checkChanges(plan, row.changes);
    for (let i: uint32 = 0; i < rowCount(row.sample); i += 1) {
        initialized(plan, rowAt(row.sample, i));
    }
    if (row.key.position !== position) {
        throw new Error("Entry stored under the wrong key");
    }
    const local = row.scope;
    if (local !== null) {
        scope(plan, local);
    }
    const next = row.success;
    if (is<EntryKey>(next)) {
        entry(plan, next);
        if (!sameDestination(plan.first(next), next)) {
            throw new Error("Projected successor is not effective");
        }
    }
    const work =
        !is<NoWork>(row.start) || row.install !== null || rowCount(row.sample) !== 0 || rowCount(row.changes) !== 0;
    if (!sameDestination(plan.first(row.key), work ? row.key : next)) {
        throw new Error("Projection skipped required work or kept an empty entry");
    }
    const failure = row.failure;
    if (is<EnterCleanup>(failure)) {
        entry(plan, failure.entry);
        scope(plan, failure.scope);
        const target = rowAt(plan.entries, failure.entry.position).scope;
        if (target === null || target.position !== failure.scope.position) {
            throw new Error("Incoming failure enters a different scope");
        }
    }
    const start = row.start;
    let fails = false;
    if (is<StepRef>(start)) {
        step(plan, start);
    } else if (is<OrderedStart>(start)) {
        if (local === null) {
            throw new Error("Ordered suffix has no scope");
        }
        const region = rowAt(plan.regions, local.position);
        if (region === null) {
            throw new Error("Ordered suffix has no region");
        }
        const form: borrow<Ordered | GeneralRef> = region.form;
        if (!is<Ordered>(form) || start.index >= rowCount(form.ends)) {
            throw new Error("Ordered suffix has no first end");
        }
        for (let i = start.index; i < rowCount(form.ends); i += 1) {
            if (rowAt(form.ends, i).fails) {
                fails = true;
                break;
            }
        }
    }
    const escaped: borrow<Departure | null> = row.onFailure;
    if (fails !== (escaped !== null)) {
        throw new Error("Ordered failure does not agree with the entered suffix");
    }
    if (escaped !== null) {
        entry(plan, escaped.entry);
    }
}

function release(body: SelectedBody, plan: Cleanup, work: Work, retained: boolean): uint32 {
    if (is<Install>(work)) {
        entry(plan, work.entry);
        if (rowAt(plan.entries, work.entry.position).install === null) {
            throw new Error("Install has no local replacement");
        }
    }
    if (is<EndValue>(work) && work.storageOnly) {
        const root = work.value.root;
        if (!retained || !is<BindingRef>(root) || rowCount(work.value.path) === 0 || work.hook !== null) {
            throw new Error("Invalid physical end of a retained part");
        }
        scope(plan, body.binding(root).scope);
        return 1;
    }
    if (!is<ReleaseStorage>(work)) {
        return 0;
    }
    if (!retained) {
        throw new Error("Storage release survived an empty retained set");
    }
    scope(plan, body.binding(work.binding).scope);
    return 1;
}

function count(body: SelectedBody, plan: Cleanup, retained: boolean): Counts {
    let counts = new Counts();
    for (let i: uint32 = 0; i < rowCount(plan.entries); i += 1) {
        const row = rowAt(plan.entries, i);
        checkEntry(plan, row, i);
        if (row.install !== null) {
            counts.replacements += 1;
        }
    }
    for (let i: uint32 = 0; i < rowCount(plan.generals); i += 1) {
        const steps: borrow<List<Step>> = rowAt(plan.generals, i).steps;
        for (let j: uint32 = 0; j < rowCount(steps); j += 1) {
            const action = rowAt(steps, j);
            if (is<Guarded>(action)) {
                initialized(plan, action.sample);
                step(plan, action.yes);
                step(plan, action.no);
                step(plan, action.join);
            } else {
                checkChanges(plan, action.before);
                step(plan, action.success);
                const failed: borrow<Departure | null> = action.failure;
                if (failed !== null) {
                    entry(plan, failed.entry);
                }
                counts.releases += release(body, plan, action.work, retained);
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(plan.regions); i += 1) {
        const region = rowAt(plan.regions, i);
        if (region === null) {
            counts.empty += 1;
            continue;
        }
        scope(plan, region.scope);
        if (region.scope.position !== i) {
            throw new Error("Region indexed by the wrong scope");
        }
        const form: borrow<Ordered | GeneralRef> = region.form;
        if (is<Ordered>(form)) {
            counts.ordered += 1;
            for (let j: uint32 = 0; j < rowCount(form.ends); j += 1) {
                const end = rowAt(form.ends, j);
                const condition = end.condition;
                if (condition !== null) {
                    initialized(plan, condition);
                }
                checkChanges(plan, end.before);
                counts.releases += release(body, plan, end.work, retained);
            }
        } else {
            general(plan, form);
            counts.general += 1;
            // Report the evidence present in the plan. A guard alone does not prove
            // that a single order was impossible. Keep straight plans visible too.
            const steps: borrow<List<Step>> = rowAt(plan.generals, form.position).steps;
            let branch = false;
            let failure = false;
            for (let j: uint32 = 0; j < rowCount(steps); j += 1) {
                const action = rowAt(steps, j);
                if (is<Guarded>(action)) {
                    branch = true;
                } else if (action.failure !== null) {
                    failure = true;
                }
            }
            if (branch && failure) {
                counts.branchingAndFallible += 1;
            } else if (branch) {
                counts.branching += 1;
            } else if (failure) {
                counts.fallible += 1;
            } else {
                counts.straight += 1;
            }
        }
    }
    return move(counts);
}

function sameDestination(first: EntryKey | Arrive, second: EntryKey | Arrive): boolean {
    if (is<EntryKey>(first)) {
        return is<EntryKey>(second) && first.owner.serial === second.owner.serial && first.position === second.position;
    }
    return !is<EntryKey>(second);
}

// Every edge of the full chain must project to the corresponding edge in
// the reduced chain. Arrive delivers the original transfer unchanged.
function sameSuccess(empty: Cleanup, a: Entry, b: Entry): boolean {
    const full = b.success;
    const expected = is<EntryKey>(full) ? empty.first(full) : full;
    return sameDestination(a.success, expected);
}

function reachesArrival(plan: Cleanup): void {
    const count = rowCount(plan.entries);
    for (let i: uint32 = 0; i < count; i += 1) {
        let next = rowAt(plan.entries, i).success;
        let left = count;
        while (is<EntryKey>(next)) {
            if (left === 0) {
                throw new Error("Cleanup success does not arrive at its transfer");
            }
            left -= 1;
            next = rowAt(plan.entries, next.position).success;
        }
    }
}

function sameScope(a: ScopeRef | null, b: ScopeRef | null): boolean {
    return a === null ? b === null : b !== null && a.position === b.position;
}

function partition(plan: Cleanup, events: List<Event>): void {
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
        const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
        let seen = zeros(count);
        let total: uint32 = 0;
        const groups = plan.nativeGroups(event);
        for (let j: uint32 = 0; j < rowCount(groups); j += 1) {
            const group = rowAt(groups, j);
            if (
                rowCount(group.indices) === 0 ||
                rowAt(group.indices, 0) !== group.representative ||
                (j > 0 && rowAt(groups, j - 1).representative >= group.representative)
            ) {
                throw new Error("Invalid native group representative");
            }
            for (let k: uint32 = 0; k < rowCount(group.indices); k += 1) {
                const index = rowAt(group.indices, k);
                if (index >= count || seen.at(index) !== 0 || (k > 0 && rowAt(group.indices, k - 1) >= index)) {
                    throw new Error("Invalid native group member");
                }
                seen.replace(index, 1);
                total += 1;
            }
        }
        if (total !== count) {
            throw new Error("Native projection lost an event row");
        }
    }
}

function partitions(body: SelectedBody, code: Body, cleanup: Cleanup): void {
    const tree = code.structure();
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        partition(cleanup, body.statement(new StatementRef(body.owner, i)).events);
    }
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        partition(cleanup, body.expression(new ExpressionRef(body.owner, i)).events);
    }
}

export class Projections {
    readonly none: Counts;
    readonly all: Counts;

    constructor(body: SelectedBody, code: Body) {
        const slots = code.slotCount();
        const scopes = code.scopeCount();
        const empty = body.cleanup(createList<BindingRef>(), null);
        if (rowCount(body.bindings) !== slots + rowCount(body.signature.implicit)) {
            throw new Error("Selected binding inventory disagrees with verified and implicit homes");
        }
        const full = body.cleanup(allBindings(body), null);
        partitions(body, code, empty);
        partitions(body, code, full);
        if (empty.owner.serial !== body.owner.serial || full.owner.serial !== body.owner.serial) {
            throw new Error("Projection has a foreign owner");
        }
        if (rowCount(empty.regions) !== scopes || rowCount(full.regions) !== scopes) {
            throw new Error("Projection lost a scope");
        }
        if (rowCount(empty.entries) !== rowCount(full.entries)) {
            throw new Error("Projection changed the entry set");
        }
        for (let i: uint32 = 0; i < rowCount(empty.entries); i += 1) {
            const a = rowAt(empty.entries, i);
            const b = rowAt(full.entries, i);
            if (
                !sameScope(a.scope, b.scope) ||
                !sameSuccess(empty, a, b) ||
                (a.install === null) !== (b.install === null)
            ) {
                throw new Error("Projection changed entry identity, destination or replacement");
            }
        }
        this.none = count(body, empty, false);
        this.all = count(body, full, true);
        reachesArrival(empty);
        reachesArrival(full);
    }
}

// Use the same ordered table that a writer uses to choose native homes.
export function allBindings(body: SelectedBody): List<BindingRef> {
    const count = rowCount(body.bindings);
    let retained = createList<BindingRef>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = new BindingRef(body.owner, i);
        const item = body.binding(id);
        const listed = rowAt(body.bindings, i);
        if (
            item.scope.owner.serial !== body.owner.serial ||
            item.scope.position !== listed.scope.position ||
            !item.type.same(listed.type)
        ) {
            throw new Error("Binding read disagrees with the ordered table");
        }
        appendRow(retained, id);
    }
    return move(retained);
}
