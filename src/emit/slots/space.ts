import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import type { Place, PlaceId } from "@core/storage/place";
import { Detached, type Expression } from "../../tree/expression.js";
import { passage } from "../control/finalizer.js";
import { IdList } from "@base/identity/list";
import type { Outline } from "@program/rows/outline";
import type { Program } from "@program/rows/program";
import type { Operation, OperationId } from "@core/operations/operation";
import { Begin, Complete } from "@core/operations/build";
import { Write } from "@core/operations/transfer";
import { FieldStep } from "@core/storage/place";
import type { ScopeExit } from "@core/bodies/release";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { failure } from "@program/targets/exits";
import { ByFlag, type Continuation, type ReleaseList, Release, type ReleaseStep } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Releasing } from "@program/targets/releasing";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

// Rust's initialization analysis cannot relate a conditional move to a separate boolean.
export function manualSlots(code: Verified, releasing: Releasing, outline: Outline, program: Program): Uint32Vector {
    let manual = zeros(code.body.rows.slots.count());
    for (let i: uint32 = 0; i < code.facts.releases.count(); i += 1) {
        const id = new Id<ReleaseStep>(i);
        const step = code.facts.releases.at(id);
        if (!is<Release>(step) || !is<ByFlag>(step.when) || step.plain || !releasing.has(step.type)) continue;
        const root = code.body.rows.places.at(step.place).root;
        if (is<Id<Slot>>(root)) manual.replace(root.position, 1);
    }
    // A result waiting across a finalizer is live on its own route only.
    for (let i: uint32 = 0; i < code.facts.continuations.count(); i += 1) {
        const row = code.facts.continuations.at(new Id<Continuation>(i));
        const slot = row.value;
        if (slot !== null && !failure(code, row.edge)) manual.replace(slot.position, 1);
    }
    // Do not fold field writes across a release, a scope exit or any
    // intervening operation. Keep the verified places live in Space.
    let delayed = new IdList<ReleaseList>();
    let barriers = zeros(code.body.rows.operations.count());
    for (let i: uint32 = 0; i < code.facts.exits.count(); i += 1) {
        const exit = code.facts.exits.at(new Id<ScopeExit>(i));
        const list = exit.releases;
        if (list === null) continue;
        barriers.replace(exit.edge.operation.position, 1);
        if (code.facts.continuations.count() === 0) continue;
        const first = passage(outline, code, exit.edge, null);
        if (!first.includes(outline, exit.scope)) delayed.append(list);
    }
    delayedOwners(code, delayed, manual);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (!is<Begin>(op)) continue;
        const fields = program.rows.fieldsOf(op.type);
        if (fields === null || fields.count === 0) continue;
        if (!contiguous(code, outline, id, fields.count, barriers)) manual.replace(op.result.position, 2);
    }
    return move(manual);
}

// Rust cannot see individual initialized fields behind a raw storage pointer.
// Keep even releases without a user hook for those roots.
export function keptStorage(code: Verified, frame: Frame, tree: Tree): Uint32Vector {
    let kept = zeros(code.facts.releases.count());
    for (let i: uint32 = 0; i < code.facts.releases.count(); i += 1) {
        const step = code.facts.releases.at(new Id<ReleaseStep>(i));
        if (!is<Release>(step)) continue;
        const root = code.body.rows.places.at(step.place).root;
        if (is<Id<Slot>>(root) && frame.building(root) && frame.fields !== 0) continue;
        if (is<Id<Slot>>(root) && (frame.building(root) || tree.bindings.at(frame.name(root)).manual)) kept.replace(i, 1);
    }
    return move(kept);
}

function contiguous(code: Verified, outline: Outline, start: OperationId, count: uint32, barriers: Uint32Vector): boolean {
    const begin: borrow<Operation> = code.body.rows.operations.at(start).operation;
    if (!is<Begin>(begin)) return false;
    let current = start;
    for (let i: uint32 = 0; i <= count; i += 1) {
        if (barriers.at(current.position) !== 0 || code.facts.operations.at(current).previous !== null) return false;
        const next = outline.following(code.body.rows, current);
        if (next === null || !code.reached(next)) return false;
        const op: borrow<Operation> = code.body.rows.operations.at(next).operation;
        if (i === count) return is<Complete>(op) && op.object.same(begin.result);
        if (!is<Write>(op)) return false;
        const path: borrow<Place> = code.body.rows.places.at(op.place);
        const root = path.root;
        if (path.steps.count !== 1 || !is<Id<Slot>>(root) || !root.same(begin.result)) return false;
        if (!is<FieldStep>(code.body.rows.steps.at(code.body.rows.pool.at(path.steps, 0)))) return false;
        current = next;
    }
    return false;
}

// Rust cannot correlate the saved route number with an earlier move.
// Only storage released after crossing a finalizer needs this treatment.
function delayedOwners(code: Verified, work: mut<IdList<ReleaseList>>, manual: mut<Uint32Vector>): void {
    if (work.count() === 0) return;
    let seen = zeros(code.facts.lists.count());
    for (let i: uint32 = 0; i < work.count(); i += 1) {
        const id = work.at(i);
        if (seen.at(id.position) !== 0) continue;
        seen.replace(id.position, 1);
        const list = code.facts.lists.at(id);
        const rest = list.rest;
        if (rest !== null) work.append(rest);
        const step = code.facts.releases.at(list.step);
        if (is<Release>(step)) {
            const root = code.body.rows.places.at(step.place).root;
            if (is<Id<Slot>>(root)) manual.replace(root.position, 1);
        } else {
            const first = step.first;
            const second = step.second;
            if (first !== null) work.append(first);
            if (second !== null) work.append(second);
        }
    }
}

export function guardedFields(program: Program, layout: Layout, type: TypeId): uint32 {
    const fields = program.rows.fieldsOf(type);
    if (fields === null) return 0;
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.rows.fields.at(program.rows.pool.at(fields, i));
        if (field.content.owned() && !layout.bitwise(field.type) && !layout.releasing.has(field.type)) return fields.count;
    }
    return 0;
}

export function detached(tree: mut<Tree>, frame: Frame, code: Verified, place: PlaceId, value: Id<Expression>): Id<Expression> {
    const path: borrow<Place> = code.body.rows.places.at(place);
    const root = path.root;
    if (!is<Id<Slot>>(root)) return value;
    const binding = frame.name(root);
    if (tree.bindings.at(binding).guarded === 0) return value;
    if (path.steps.count === 0) return tree.expressions.add(new Detached(binding, null, value));
    if (path.steps.count !== 1) return value;
    const step = code.body.rows.steps.at(code.body.rows.pool.at(path.steps, 0));
    if (!is<FieldStep>(step)) return value;
    return tree.expressions.add(new Detached(binding, step.position, value));
}
