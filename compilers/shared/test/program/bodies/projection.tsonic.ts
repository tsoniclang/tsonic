import { BindingRef, type ScopeRef } from "../../../src/core/bodies/structure.js";
import { type borrow, Error, is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import type { SelectedBody } from "../../../src/program/targets/control/bodies.js";
import {
    type Cleanup,
    EnterCleanup,
    type Entry,
    type GeneralRef,
    Guarded,
    Install,
    Ordered,
    OrderedStart,
    ReleaseStorage,
    type Step,
    StepRef,
    type Work,
} from "../../../src/program/targets/control/cleanup.js";
import { type Departure, EntryKey } from "../../../src/program/targets/control/events.js";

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

function checkEntry(plan: Cleanup, row: Entry, position: uint32): void {
    entry(plan, row.key);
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
                scope(plan, action.sample.scope);
                step(plan, action.yes);
                step(plan, action.no);
            } else {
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
                counts.releases += release(body, plan, rowAt(form.ends, j).work, retained);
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

function sameSuccess(a: Entry, b: Entry): boolean {
    const first = a.success;
    const second = b.success;
    if (is<EntryKey>(first)) {
        return is<EntryKey>(second) && first.position === second.position;
    }
    return !is<EntryKey>(second);
}

function sameScope(a: ScopeRef | null, b: ScopeRef | null): boolean {
    return a === null ? b === null : b !== null && a.position === b.position;
}

export class Projections {
    readonly none: Counts;
    readonly all: Counts;

    constructor(body: SelectedBody, slots: uint32, scopes: uint32) {
        const empty = body.cleanup(createList<BindingRef>());
        const full = body.cleanup(allBindings(body, slots));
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
            if (!sameScope(a.scope, b.scope) || !sameSuccess(a, b) || (a.install === null) !== (b.install === null)) {
                throw new Error("Projection changed entry identity, destination or replacement");
            }
        }
        this.none = count(body, empty, false);
        this.all = count(body, full, true);
    }
}

// Use the same ordered table that a writer uses to choose native homes.
function allBindings(body: SelectedBody, slots: uint32): List<BindingRef> {
    const count = rowCount(body.bindings);
    if (count !== slots + rowCount(body.signature.implicit)) {
        throw new Error("Selected binding inventory disagrees with verified and implicit homes");
    }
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
