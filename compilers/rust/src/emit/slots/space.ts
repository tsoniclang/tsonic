import type { Uses } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import {
    type Action,
    type ActionId,
    ByFlag,
    Possible,
    type Release,
    RunEnd,
    Select,
    type Waiting,
} from "@core/bodies/release";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import type { PlaceId } from "@core/storage/place";
import { Detached, Load, Method, type Expression } from "../../tree/expression.js";
import type { Program } from "@program/rows/program";
import { Begin } from "@core/operations/build";
import { FieldStep } from "@core/storage/place";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Returning, Value } from "@core/bodies/ways";
import type { Verified } from "@core/bodies/verified";
import type { Slot } from "@core/storage/slot";
import { is, move, type mut, type uint32 } from "@platform/core";
import { createList, type List, appendRow } from "@platform/list";
import type { Retained } from "@program/targets/control/releases";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

// This is an occupant proof, independent of the other values of its type.
function emptyEnvironment(code: Verified, place: PlaceId): boolean {
    const supplier = code.end(place);
    return supplier !== null && supplier.closure === null;
}

// A match on the saved continuation cannot prove which earlier move ran.
// Walk only the supplied cleanup suffixes, once per action. The selected
// arm still owns the end. The other arms need no initialized Rust value.
function resumed(code: Verified, layout: Layout, manual: mut<Uint32Vector>): void {
    if (code.waitingCount() === 0) {
        return;
    }
    let actions = new IdList<Action>();
    let seen = zeros(code.actionCount());
    for (let i: uint32 = 0; i < code.waitingCount(); i += 1) {
        enqueue(actions, seen, code.route(code.waiting(new Id<Waiting>(i)).resume).first);
    }
    for (let i: uint32 = 0; i < actions.count(); i += 1) {
        const action = code.action(actions.at(i));
        enqueue(actions, seen, action.then);
        const failure = action.failure;
        if (is<Possible>(failure)) {
            enqueue(actions, seen, code.route(failure.route).first);
        }
        const work = action.work;
        if (is<Select>(work)) {
            enqueue(actions, seen, work.yes);
            enqueue(actions, seen, work.no);
        } else if (is<RunEnd>(work)) {
            const release = code.release(work.step);
            const root = code.body.place(release.place).root;
            if (is<Id<Slot>>(root) && layout.releasing.has(release.type) && !emptyEnvironment(code, release.place)) {
                manual.replace(root.position, 1);
            }
        }
    }
}

function enqueue(actions: mut<IdList<Action>>, seen: mut<Uint32Vector>, id: ActionId | null): void {
    if (id === null || seen.at(id.position) !== 0) {
        return;
    }
    seen.replace(id.position, 1);
    actions.append(id);
}

// Rust tracks native destruction through a conditional move. An explicit
// end still needs separate storage because Rust cannot relate it to a flag.
export function manualSlots(code: Verified, layout: Layout, uses: Uses): Uint32Vector {
    let manual = zeros(code.body.slotCount());
    resumed(code, layout, manual);
    for (let i: uint32 = 0; i < code.releaseCount(); i += 1) {
        const step = code.release(new Id<Release>(i));
        if (!is<ByFlag>(step.when) || emptyEnvironment(code, step.place)) {
            continue;
        }
        const path = code.body.place(step.place);
        const root = path.root;
        if (!is<Id<Slot>>(root)) {
            continue;
        }
        const slot = code.body.slot(root);
        if (
            step.plain &&
            path.steps.count === 0 &&
            slot.content.owned() &&
            slot.type.same(step.type) &&
            !layout.releasing.has(step.type) &&
            !layout.selection.contents.finish(step.type)
        ) {
            continue;
        }
        manual.replace(root.position, 1);
    }
    for (let i: uint32 = 0; i < code.waitingCount(); i += 1) {
        const reason = code.waiting(new Id<Waiting>(i)).reason;
        if (!is<Returning>(reason)) {
            continue;
        }
        const result = reason.result;
        if (is<Value>(result)) {
            manual.replace(result.slot.position, 1);
        }
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (is<Begin>(op) && uses.fieldsAt(id) === null) {
            manual.replace(op.result.position, 2);
        }
    }
    return move(manual);
}

export function keptStorage(code: Verified, frame: Frame, tree: Tree): List<Retained> {
    let kept = createList<Retained>();
    for (let i: uint32 = 0; i < code.releaseCount(); i += 1) {
        const step = code.release(new Id<Release>(i));
        const root = code.body.place(step.place).root;
        if (!is<Id<Slot>>(root)) {
            continue;
        }
        const explicit = frame.layout.releasing.has(step.type) && !emptyEnvironment(code, step.place);
        const storage = frame.building(root) ? !frame.assembled : tree.bindings.at(frame.name(root)).manual;
        if (storage || explicit) {
            appendRow<Retained>(kept, step.place);
        }
    }
    return move(kept);
}

export function guardedFields(program: Program, layout: Layout, type: TypeId): uint32 {
    const fields = program.fieldsOf(type);
    if (fields === null) {
        return 0;
    }
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        if (field.content.owned() && !layout.bitwise(field.type) && !layout.releasing.has(field.type)) {
            return fields.count;
        }
    }
    return 0;
}

export function detached(
    tree: mut<Tree>,
    frame: Frame,
    code: Verified,
    place: PlaceId,
    value: Id<Expression>,
): Id<Expression> {
    const path = code.body.place(place);
    const root = path.root;
    if (!is<Id<Slot>>(root)) {
        return value;
    }
    const binding = frame.name(root);
    if (tree.bindings.at(binding).guarded === 0) {
        return value;
    }
    if (path.steps.count === 0) {
        return tree.expressions.add(new Detached(binding, null, value));
    }
    if (path.steps.count !== 1) {
        return value;
    }
    const step = code.body.step(code.body.at(path.steps, 0));
    if (!is<FieldStep>(step)) {
        return value;
    }
    return tree.expressions.add(new Detached(binding, step.position, value));
}

// The checked route grants one read, edit or move of an occupied slot.
// Take clears the duty before an end that can fail or reenter user code.
export function occupied(tree: mut<Tree>, variable: Id<Expression>, write: boolean): Id<Expression> {
    const loan = tree.expressions.add(new Method(variable, write ? "as_mut" : "as_ref"));
    const reference = tree.expressions.add(new Method(loan, "unwrap"));
    return tree.expressions.add(new Load(reference, true));
}

export function removeValue(tree: mut<Tree>, variable: Id<Expression>): Id<Expression> {
    const value = tree.expressions.add(new Method(variable, "take"));
    return tree.expressions.add(new Method(value, "unwrap"));
}
