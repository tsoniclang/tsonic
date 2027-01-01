import type { Spelling } from "../../selection/spelling.js";
import { initialSuffix, valueName } from "../../selection/spelling.js";
import {
    type Cleanup,
    EndValue,
    type GeneralRef,
    Guarded,
    Ordered,
    type Region,
    type Step,
    type StepRef,
    type Work,
    OrderedStart,
} from "@program/targets/control/cleanup";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { kindUnion, kindCallable } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { captureIndex, frameField, needsFrame, directArrow, placeOnly } from "../../selection/frames.js";
import { changedIn, markJumps, type Order } from "../../selection/order.js";
import { scalar } from "../../layout/union.js";
import type { Storage, Binding, SelectedBody } from "@program/targets/control/bodies";
import { createList, editRow, appendRow, replaceRow, rowAt, rowCount, type List } from "@platform/list";
import { is, move, type borrow, type mut, type uint32, Error } from "@platform/core";
import { Loose } from "../../selection/splits.js";
import { fixedLayout } from "../types/fixed.js";
import { declaredContent, keepType, storeType, runtime1 } from "../types/typing.js";
import type { Id } from "@base/identity/id";
import { BindingRef, type Point, type ScopeRef } from "@core/bodies/structure";
import type { Type } from "../../tree/type.js";
import type { Link } from "./link.js";
import type { ClosureId } from "@core/storage/key";
import { captureCount, endsPlanned, environmentType } from "../types/environment.js";
import { runtimeKeep } from "../../runtime/catalog.js";
import {
    FieldPath,
    type Outcome,
    Outcomes,
    Path,
    EntryKey,
    type ItemDelivery,
    Suspension,
    Deref,
    type Location,
    type Support,
    type Use,
} from "@program/targets/control/events";
import { eventAt, outcomesAt } from "./events.js";
import { Sequence } from "@core/bodies/statements";
import type { StatementKind } from "@core/bodies/statements";

import { Home } from "./frame.js";
import { flagField } from "./held.js";
import { TakenNames } from "../../selection/taken.js";

export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    return body.binding(id);
}

export function homes(link: mut<Link>, body: SelectedBody): List<Home> {
    let result = createList<Home>();
    const suspended = needsFrame(body);
    for (let position: uint32 = 0; position < rowCount(body.bindings); position += 1) {
        const id = new BindingRef(body.owner, position);
        const row = binding(body, id);
        const supplier = row.supplier;
        if (supplier !== null) {
            const layout = fixedLayout(link, supplier.layout);
            appendRow(result, new Home(layout, null, false, false, null));
            continue;
        }
        const rights: borrow<Storage> = row.storage;
        const field: string | null =
            suspended && frameField(body, position) ? (row.name ?? valueName(row.names, 0)) : null;
        if (
            (field !== null && placeOnly(link.program, body, position)) ||
            unread(link, body, link.names.records.order(body), position)
        ) {
            appendRow(result, new Home(null, null, false, false, null));
            continue;
        }
        const arrow = directArrow(body, id);
        if (arrow !== null) {
            appendRow(result, arrowHome(link, arrow, field, rights.conditional));
            continue;
        }
        const register =
            field !== null && !rights.sharedCell && !row.mode.mutable() && scalar(link.program.types.kind(row.type));
        const release = row.mode.owned() && link.layout.releasing.has(row.type);
        const capturedLoan = field !== null && !row.mode.owned() && captureIndex(body.signature, position) !== null;
        // An absent arm has nothing to end, and Mojo asks for the end of every value that it follows.
        const absentArm =
            release &&
            (row.name !== null || link.names.records.order(body).saved.at(position) !== 0) &&
            captureIndex(body.signature, position) === null &&
            union(link, row.type);
        // Mojo follows a variable that it ends by itself on every way. It cannot follow a field of a frame.
        const stored =
            field !== null &&
            !capturedLoan &&
            (!row.mode.owned() ? !register : !scalar(link.program.types.kind(row.type)));
        const guarded = stored || (release && (field !== null || rights.conditional || absentArm));
        const form = storageType(link, row, guarded);
        appendRow(result, new Home(form, field, release, guarded, null));
    }
    return move(result);
}

// A place without a name for a function value that no operand is saved in. A direct arrow of the same type has made it, and
// the output names no such type.
function unread(link: Link, body: SelectedBody, order: Order, position: uint32): boolean {
    const row = rowAt(body.bindings, position);
    if (
        row.name !== null ||
        order.saved.at(position) !== 0 ||
        !link.program.types.kind(row.type).same(kindCallable) ||
        row.type.same(body.signature.result.type)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        if (rowAt(body.bindings, i).type.same(row.type) && directArrow(body, new BindingRef(body.owner, i)) !== null) {
            return true;
        }
    }
    return false;
}

// An arrow without captures needs no place. The captures of another one stand in the struct itself, without a heap object.
function arrowHome(link: mut<Link>, arrow: ClosureId, field: string | null, conditional: boolean): Home {
    if (captureCount(link, arrow) === 0) {
        return new Home(null, null, false, false, arrow);
    }
    const release = endsPlanned(link, arrow);
    const guarded = field !== null || (release && conditional);
    const type = environmentKeep(link, arrow, guarded);
    return new Home(type, field, release, guarded, arrow);
}

function union(link: Link, type: TypeId): boolean {
    return link.layout.releasing.requiresPlan(type) && link.program.types.kind(type).same(kindUnion);
}

// The values that a flag decides about. Mojo has no flag of its own for them.
function flagged(cleanup: Cleanup, count: uint32, loose: mut<Loose>): Uint32Vector {
    let marks = zeros(count);
    for (let i: uint32 = 0; i < rowCount(cleanup.regions); i += 1) {
        const region: borrow<Region | null> = rowAt(cleanup.regions, i);
        if (region === null) {
            continue;
        }
        const form: borrow<Ordered | GeneralRef> = region.form;
        if (!is<Ordered>(form)) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(form.ends); j += 1) {
            const end = rowAt(form.ends, j);
            if (end.condition !== null) {
                markEnd(end.work, marks, loose);
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(cleanup.generals); i += 1) {
        const steps: borrow<List<Step>> = rowAt(cleanup.generals, i).steps;
        for (let j: uint32 = 0; j < rowCount(steps); j += 1) {
            const step = rowAt(steps, j);
            if (is<Guarded>(step)) {
                markArm(steps, step.yes, step.join, marks, loose);
                markArm(steps, step.no, step.join, marks, loose);
            }
        }
    }
    return move(marks);
}

function markArm(
    steps: List<Step>,
    first: StepRef | null,
    join: StepRef | null,
    marks: mut<Uint32Vector>,
    loose: mut<Loose>,
): void {
    let current = first;
    while (current !== null && (join === null || current.position !== join.position)) {
        const step = rowAt(steps, current.position);
        if (is<Guarded>(step)) {
            current = step.join;
        } else {
            markEnd(step.work, marks, loose);
            current = step.success;
        }
    }
}

function markEnd(work: Work, marks: mut<Uint32Vector>, loose: mut<Loose>): void {
    if (!is<EndValue>(work)) {
        return;
    }
    const root = work.value.root;
    if (!is<BindingRef>(root)) {
        return;
    }
    if (rowCount(work.value.path) === 0) {
        marks.replace(root.position, 1);
        loose.record(root);
    } else if (rowCount(work.value.path) === 1) {
        const step = rowAt(work.value.path, 0);
        if (is<FieldPath>(step)) {
            loose.field(root, step.index);
        }
    }
}

// The test of a loop leaves the scope of its operands on two ways. An absent operand has nothing to end on its way, and Mojo
// asks for the end of every value that it follows.
export function guardTest(link: mut<Link>, body: SelectedBody, decision: Point, storage: mut<List<Home>>): void {
    const event = eventAt(body, decision);
    if (!event.reachable) {
        return;
    }
    const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    let marks = zeros(rowCount(body.bindings));
    for (let i: uint32 = 0; i < count; i += 1) {
        const row = outcomesAt(event, i);
        markCrossed(link, body, row.completed, marks);
        markCrossed(link, body, row.yes, marks);
        markCrossed(link, body, row.no, marks);
    }
    guard(link, body, marks, storage);
}

function markCrossed(link: mut<Link>, body: SelectedBody, way: Outcome | null, marks: mut<Uint32Vector>): void {
    if (way === null || !is<Path>(way)) {
        return;
    }
    const crossed: borrow<List<ScopeRef>> = way.transfer.crossed;
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = body.binding(new BindingRef(body.owner, i));
        for (let j: uint32 = 0; j < rowCount(crossed); j += 1) {
            if (row.name === null && row.scope.position === rowAt(crossed, j).position && union(link, row.type)) {
                marks.replace(i, 1);
            }
        }
    }
}

export function guardFlagged(
    link: mut<Link>,
    body: SelectedBody,
    cleanup: Cleanup,
    storage: mut<List<Home>>,
    loose: mut<Loose>,
): void {
    const marks = flagged(cleanup, rowCount(body.bindings), loose);
    guard(link, body, marks, storage);
}

// The owners that a jump across loops leaves. Mojo does not connect the test behind such a loop with what the loop did.
export function guardJumps(link: mut<Link>, body: SelectedBody, storage: mut<List<Home>>): void {
    const order = link.names.records.order(body);
    if (order.jumps.count() === 0) {
        return;
    }
    let release = zeros(rowCount(storage));
    for (let i: uint32 = 0; i < rowCount(storage); i += 1) {
        release.replace(i, rowAt(storage, i).explicitEnd ? 1 : 0);
    }
    let marks = zeros(rowCount(storage));
    markJumps(body, order, release, marks);
    keepMarked(link, body, marks, storage);
}

// An owner that moves while an object with a loan of it is still in scope. Beside an erased origin Mojo counts that object
// as used, so that the owner leaves its Keep and the variable stays.
export function guardLent(link: mut<Link>, body: SelectedBody, storage: mut<List<Home>>): void {
    let erased = false;
    for (let i: uint32 = 0; i < rowCount(body.bindings) && !erased; i += 1) {
        const type = rowAt(body.bindings, i).type;
        // A Keep is declared before its value, so its type cannot name the owners of the loans in it.
        erased = link.layout.erasesChanges(type) || (rowAt(storage, i).guarded && link.layout.changes(type));
    }
    if (!erased) {
        return;
    }
    const order = link.names.records.order(body);
    let marks = zeros(rowCount(storage));
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const holder = rowAt(body.bindings, i);
        if (!holder.mode.owned()) {
            continue;
        }
        const support: borrow<List<Support>> = holder.storage.support;
        for (let j: uint32 = 0; j < rowCount(support); j += 1) {
            const backing: borrow<Location> = rowAt(support, j).backing;
            const owner = backing.root;
            if (
                is<BindingRef>(owner) &&
                owner.position !== i &&
                owns(body, owner, backing) &&
                changedIn(order, owner.position, order.declared.at(i), order.order)
            ) {
                marks.replace(owner.position, 1);
            }
        }
    }
    keepMarked(link, body, marks, storage);
}

// Whether the local itself owns the place, and not an object that it only borrows. Mojo follows an owner by its fields if
// they leave it one by one.
function owns(body: SelectedBody, owner: BindingRef, place: Location): boolean {
    const row = body.binding(owner);
    if (!row.mode.owned() || row.storage.partial) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        if (is<Deref>(rowAt(place.path, i))) {
            return false;
        }
    }
    return true;
}

function keepMarked(link: mut<Link>, body: SelectedBody, marks: Uint32Vector, storage: mut<List<Home>>): void {
    for (let i: uint32 = 0; i < marks.count(); i += 1) {
        const home = rowAt(storage, i);
        const type = rowAt(body.bindings, i).type;
        if (marks.at(i) !== 0 && !home.explicitEnd && !home.guarded && !scalar(link.program.types.kind(type))) {
            const field = home.field;
            const arrow = home.arrow;
            const form = keptType(link, rowAt(body.bindings, i), arrow);
            replaceRow(storage, i, new Home(form, field, false, true, arrow));
        }
    }
    guard(link, body, marks, storage);
}

export function guardFinalizers(link: mut<Link>, body: SelectedBody, cleanup: Cleanup, storage: mut<List<Home>>): void {
    if (body.canSuspend) {
        return;
    }
    let guarded = zeros(rowCount(storage));
    const order = link.names.records.order(body);
    for (let i: uint32 = 0; i < rowCount(order.finalizers); i += 1) {
        const suite: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(
            rowAt(order.finalizers, i),
        ).kind;
        if (!is<Sequence>(suite)) {
            throw new Error("Expected a lexical finalizer sequence");
        }
        const event = eventAt(body, suite.fallthrough);
        if (!event.reachable) {
            continue;
        }
        const groups = cleanup.nativeGroups(event);
        const count = rowCount(groups);
        let ended = zeros(rowCount(storage));
        for (let j: uint32 = 0; j < count; j += 1) {
            const row = event.at(rowAt(groups, j).representative);
            const way: borrow<Outcome | null> = row.left === null ? row.completed : row.left;
            if (way === null || !is<Path>(way)) {
                continue;
            }
            let marks = zeros(rowCount(storage));
            markEntries(cleanup, way.transfer.entry, marks);
            for (let k: uint32 = 0; k < marks.count(); k += 1) {
                const sum = ended.at(k) + marks.at(k);
                ended.replace(k, sum);
            }
        }
        for (let k: uint32 = 0; k < ended.count(); k += 1) {
            if (ended.at(k) !== 0 && ended.at(k) !== count) {
                guarded.replace(k, 1);
            }
        }
    }
    guard(link, body, guarded, storage);
}

function markEntries(cleanup: Cleanup, first: EntryKey, marks: mut<Uint32Vector>): void {
    let at = first.position;
    let unused = new Loose();
    while (true) {
        const entry = rowAt(cleanup.entries, at);
        const start = entry.start;
        const scope = entry.scope;
        if (is<StepRef>(start)) {
            const steps: borrow<List<Step>> = rowAt(cleanup.generals, start.plan.position).steps;
            markArm(steps, start, null, marks, unused);
        } else if (is<OrderedStart>(start) && scope !== null) {
            const region: borrow<Region | null> = rowAt(cleanup.regions, scope.position);
            if (region !== null) {
                const form: borrow<Ordered | GeneralRef> = region.form;
                if (is<Ordered>(form)) {
                    for (let i = start.index; i < rowCount(form.ends); i += 1) {
                        markEnd(rowAt(form.ends, i).work, marks, unused);
                    }
                }
            }
        }
        const next = entry.success;
        if (!is<EntryKey>(next)) {
            return;
        }
        at = next.position;
    }
}

function guard(link: mut<Link>, body: SelectedBody, marks: Uint32Vector, storage: mut<List<Home>>): void {
    for (let position: uint32 = 0; position < marks.count(); position += 1) {
        const field = rowAt(storage, position).field;
        const open = rowAt(storage, position).explicitEnd && !rowAt(storage, position).guarded;
        const id = new BindingRef(body.owner, position);
        const row = binding(body, id);
        if (marks.at(position) === 0 || !open || captureIndex(body.signature, position) !== null) {
            continue;
        }
        const arrow = rowAt(storage, position).arrow;
        const form = keptType(link, row, arrow);
        replaceRow(storage, position, new Home(form, field, true, true, arrow));
    }
}

export function retained(body: SelectedBody, storage: List<Home>): List<BindingRef> {
    let ids = createList<BindingRef>();
    for (let i: uint32 = 0; i < rowCount(storage); i += 1) {
        if (rowAt(storage, i).explicitEnd) {
            appendRow(ids, new BindingRef(body.owner, i));
        }
    }
    return move(ids);
}

export function fieldForm(link: mut<Link>, row: Binding, home: Home): Id<Type> {
    const arrow = home.arrow;
    if (arrow === null) {
        return storageType(link, row, home.guarded);
    }
    return environmentKeep(link, arrow, home.guarded);
}

function environmentKeep(link: mut<Link>, arrow: ClosureId, guarded: boolean): Id<Type> {
    const inside = environmentType(link, arrow);
    return guarded ? runtime1(link, runtimeKeep, inside) : inside;
}

// The operand that takes over a direct arrow holds its captures too.
export function adoptArrow(link: mut<Link>, arrow: ClosureId, storage: mut<List<Home>>, position: uint32): void {
    const home = rowAt(storage, position);
    const form = environmentKeep(link, arrow, home.guarded);
    const field = home.field;
    const release = home.explicitEnd;
    const guarded = home.guarded;
    replaceRow(storage, position, new Home(form, field, release, guarded, arrow));
}

export function keptType(link: mut<Link>, row: Binding, arrow: ClosureId | null): Id<Type> {
    return arrow === null ? storageType(link, row, true) : environmentKeep(link, arrow, true);
}

export function storageType(link: mut<Link>, row: Binding, guarded: boolean): Id<Type> {
    const form = declaredContent(link, row.declared, row.type, row.mode);
    if (!guarded) {
        return form;
    }
    return row.mode.owned() ? keepType(link, row.type, form) : storeType(link, form, true);
}

// Frame fields have one scope across all its steps. All paths use the spelling selected here.
export function nameFields(body: SelectedBody, cleanup: Cleanup, storage: mut<List<Home>>, spelling: Spelling): void {
    let names = new TakenNames();
    names.take(0, "base");
    names.take(0, "step");
    names.take(0, "drop");
    names.take(0, "close");
    names.take(0, "captured");
    names.take(0, "StepInput");
    names.take(0, "Executor");
    for (let i: uint32 = 0; i < rowCount(cleanup.regions); i += 1) {
        const region = rowAt(cleanup.regions, i);
        if (region === null) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(region.initial); j += 1) {
            const key = rowAt(region.initial, j).guard;
            names.take(0, flagField(key.scope.position, key.position));
        }
    }
    for (let i: uint32 = 0; i < rowCount(storage); i += 1) {
        const field = rowAt(storage, i).field;
        if (field === null) {
            continue;
        }
        if (rowAt(body.bindings, i).name !== null) {
            const chosen = names.suggested(0, spelling.value(field), 2, false);
            let home = editRow(storage, i);
            home.field = chosen;
        }
    }
    for (let i: uint32 = 0; i < rowCount(storage); i += 1) {
        const field = rowAt(storage, i).field;
        if (field !== null && rowAt(body.bindings, i).name === null) {
            const choices = rowAt(body.bindings, i).names;
            let chosen = spelling.value(field);
            for (let j: uint32 = 1; j < choices.count() && names.has(0, chosen); j += 1) {
                chosen = spelling.value(valueName(choices, j));
            }
            chosen = names.suggested(0, chosen, initialSuffix(choices), false);
            let home = editRow(storage, i);
            home.field = chosen;
        }
    }
}
