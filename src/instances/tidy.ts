import type { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { type Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import { Body, BodyRows } from "../core/bodies/body.js";
import type { Capture } from "../core/operations/build.js";
import { LoopMark, ScopeMark } from "../core/storage/marks.js";
import { OperationRow } from "../core/operations/operation.js";
import type { NamedElement } from "../core/operations/parts.js";
import type { MemberField, Place, Step, Taken } from "../core/storage/place.js";
import { isLocal, Slot } from "../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { allOf, type Kept } from "./kept.js";
import { Renumbering } from "./renumber.js";
import { complete, Uses } from "./uses.js";

function filled<Row extends ImplicitlyCopyable>(marks: Uint32Vector, count: mut<Arena<Row>>, row: Row): void {
    for (let i: uint32 = 0; i < marks.count(); i += 1) if (marks.at(i) !== 0) count.add(row);
}

// Writes the rows that are used, in their old order and without gaps. The numbers of constants, types, arrows and called
// functions do not change.
export function tidy(body: Body, kept: Kept, uses: Uses): Body {
    const rows: borrow<BodyRows> = body.rows;
    const numbers = new Renumbering(rows, uses, kept);
    let result = new BodyRows();
    for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
        if (uses.slots.at(i) === 0) continue;
        const slot = rows.slots.at(new Id<Slot>(i));
        result.slots.add(new Slot(slot.role, slot.type, slot.content, slot.name, numbers.scope(slot.scope)));
    }
    for (let i: uint32 = 0; i < rows.members.count(); i += 1) {
        if (uses.members.at(i) !== 0) result.members.add(rows.members.at(new Id<MemberField>(i)));
    }
    for (let i: uint32 = 0; i < rows.steps.count(); i += 1) {
        if (uses.steps.at(i) !== 0) result.steps.add(numbers.step(result.pool, rows.steps.at(new Id<Step>(i))));
    }
    for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
        if (uses.places.at(i) !== 0) result.places.add(numbers.placed(result.pool, rows.places.at(new Id<Place>(i))));
    }
    for (let i: uint32 = 0; i < rows.taken.count(); i += 1) {
        if (uses.taken.at(i) !== 0) result.taken.add(numbers.input(rows.taken.at(new Id<Taken>(i))));
    }
    for (let i: uint32 = 0; i < rows.captures.count(); i += 1) {
        if (uses.captures.at(i) !== 0) result.captures.add(numbers.captured(rows.captures.at(new Id<Capture>(i))));
    }
    for (let i: uint32 = 0; i < rows.elements.count(); i += 1) {
        if (uses.elements.at(i) !== 0) result.elements.add(numbers.element(rows.elements.at(new Id<NamedElement>(i))));
    }
    filled(uses.scopes, result.scopes, new ScopeMark());
    filled(uses.loops, result.loops, new LoopMark());
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (!kept.has(id)) continue;
        const row = rows.operations.at(id);
        const operation = numbers.operation(result, id, row.operation);
        result.operations.add(new OperationRow(row.origin, operation));
    }
    const root = numbers.list(result, 0);
    const inputs = numbers.slotsOf(result.pool, body.inputs);
    const captures = numbers.slotsOf(result.pool, body.captures);
    return new Body(move(result), inputs, captures, body.result, root);
}

// Whether a place has each declared name. Who uses a name in another way costs only the search for idle rows.
function placed(rows: BodyRows): boolean {
    let used = zeros(rows.slots.count());
    for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
        const root = rows.places.at(new Id<Place>(i)).root;
        if (is<Id<Slot>>(root)) used.replace(root.position, 1);
    }
    for (let i: uint32 = 0; i < used.count(); i += 1) if (used.at(i) === 0 && isLocal(rows.slots.at(new Id<Slot>(i)))) return false;
    return true;
}

// For a body that was just written. Only a declared name can be idle there, with the rows for it. It reserves nothing.
export function withoutIdleNames(body: owned<Body>): Body {
    if (placed(body.rows)) return move(body);
    const all = allOf(body);
    return withoutIdleRows(move(body), all);
}

// Closing a body can leave rows idle, including transfers of a result that has become void.
export function withoutIdleRows(body: owned<Body>, kept: Kept): Body {
    const uses = new Uses(body, kept);
    return kept.count === body.rows.operations.count() && complete(uses) ? move(body) : tidy(body, kept, uses);
}
