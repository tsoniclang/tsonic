import type { LivePlace } from "@core/bodies/release";
import type { PlaceId } from "@core/storage/place";
import { base } from "@program/reads/slot-access";
import { LoanSources } from "@program/loans/sources";
import { type Use, type Verified, useLend, usePut, useRead } from "@core/bodies/verified";
import type { Shapes } from "../../layout/size.js";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Start, Yield, Background, Produce, Advance, Await } from "@core/operations/control";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import { wayClosed } from "@core/bodies/edge";
import type { Routine } from "../../tree/routine.js";
import { whole } from "../slots/operand.js";
import { Reference } from "../../tree/expression.js";
import {
    type Statement,
    Storage,
    ReleaseValue,
    Guard,
    Park,
    IfEnded,
    RequestItem,
    Background as Detach,
    Try,
    Wait,
} from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import { edge } from "../releases/handler.js";

export function suspend(
    frame: Frame,
    id: OperationId,
    operation: Await | Background | Start | Yield,
    routine: mut<Routine>,
): boolean {
    if (is<Background>(operation)) {
        routine.add(new Detach(operation.value.position));
        return true;
    }
    const closed = routine.child();
    if (is<Start>(operation) || is<Yield>(operation)) {
        if (is<Start>(operation)) {
            routine.add(new Park(null, false, closed));
        } else {
            let item = whole(frame.plan.shapes, operation.value);
            if (item === null) {
                return false;
            }
            if (is<Reference>(item) && routine.slots[item.slot].type.storage()) {
                item.take = true;
            }
            if (routine.catches !== 0) {
                routine.caughtYield = true;
            }
            routine.add(new Park(move(item), routine.relays.contains(id.position), closed));
        }
        routine.enter(closed);
        edge(frame, id, wayClosed, routine);
        routine.leave();
        return true;
    }
    const input = operation.task;
    if (!is<Id<Slot>>(input) || routine.outcome === null) {
        return false;
    }
    const target = operation.result;
    routine.add(
        new Wait(
            id.position,
            input.position,
            target === null ? null : target.position,
            target !== null && routine.slots[target.position].type.storage(),
            closed,
        ),
    );
    routine.enter(closed);
    edge(frame, id, wayClosed, routine);
    routine.leave();
    return true;
}

export function request(frame: Frame, id: OperationId, op: Advance, routine: mut<Routine>, guarded: boolean): void {
    const item = op.item;
    if (!is<Produce>(item)) {
        throw new Error("Only a producer makes a request");
    }
    const cursor = op.source.position;
    let ask = new RequestItem(
        cursor,
        item.value.position,
        routine.slots[cursor].type.item,
        item.waits,
        routine.relays.contains(id.position),
    );
    if (routine.makers.containsKey(id.position)) {
        routine.makers[id.position].request = routine.nodes.len();
    }
    if (item.waits) {
        const closed = routine.child();
        ask.closed = closed;
        routine.add(ask);
        routine.enter(closed);
        edge(frame, id, wayClosed, routine);
        routine.leave();
    } else {
        routine.add(ask);
    }
    routine.conditional(new IfEnded(item.value.position, guarded ? id.position : null, item.waits));
}

// Every path in one activation must name the same location, including a
// path bypassing the suspension. A captured slot already has its context.
function retain(row: mut<Routine>, slot: uint32): void {
    if (!row.slots[slot].captured && !row.omitted.contains(slot)) {
        row.nativeSlots.insert(slot);
    }
}

function backing(code: Verified, place: PlaceId, row: mut<Routine>): void {
    const root = code.body.place(place).root;
    if (is<Id<Slot>>(root)) {
        retain(row, root.position);
    }
}

function stable(code: Verified, live: LivePlace, sources: LoanSources, row: mut<Routine>): void {
    const root = code.body.place(live.place).root;
    if (is<Id<Slot>>(root)) {
        if (live.stableAddress || row.slots[root.position].mode !== "") {
            retain(row, root.position);
        }
        const origins = sources.of(root);
        for (let i: uint32 = 0; i < origins.count(); i += 1) {
            retain(row, origins.at(i).position);
        }
    }
    for (let i: uint32 = 0; i < live.supports.count; i += 1) {
        let next = code.at(live.supports, i);
        while (true) {
            const support = code.support(next);
            backing(code, support.at, row);
            backing(code, support.backing, row);
            const parent = support.parent;
            if (parent === null || !support.needsParent) {
                break;
            }
            next = parent;
        }
    }
}

// A tracked scalar ref can read and update a movable local. Passing the
// ref on, even before a suspension, can expose its backing to the ABI.
function exposedRefs(code: Verified, row: Routine): Set<uint32> {
    let exposed = new Set<uint32>();
    if (row.atBinding.len() === 0) {
        return move(exposed);
    }
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        const slot = base(code.body, use.subject);
        if (slot === null || !row.atBinding.contains(slot.position)) {
            continue;
        }
        const site = use.site;
        if (is<Id<OperationRow>>(site)) {
            const op = code.body.row(site).operation;
            if (is<Borrow>(op) && op.result.same(slot) && use.action.same(usePut)) {
                continue;
            }
            if (is<Copy>(op) && use.action.same(useRead)) {
                continue;
            }
            if (is<Write>(op) && use.action.same(usePut)) {
                continue;
            }
        }
        exposed.insert(slot.position);
    }
    return move(exposed);
}

// Account also for addresses taken by the C# ABI within one segment.
// Taking a raw pointer to a movable hoisted local is unsafe even there.
function addresses(code: Verified, row: mut<Routine>): void {
    const exposed = exposedRefs(code, row);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const uses = code.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = code.use(code.at(uses, i));
            if (!use.action.same(useLend)) {
                continue;
            }
            const recipient = use.recipient;
            if (is<Id<Slot>>(recipient) && row.slots[recipient.position].type.scalar) {
                const slot = recipient.position;
                if (row.slots[slot].mode === "") {
                    continue;
                }
                if (row.atBinding.contains(slot) && !row.nativeSlots.contains(slot) && !exposed.contains(slot)) {
                    continue;
                }
            }
            const root = base(code.body, use.subject);
            if (root !== null) {
                retain(row, root.position);
            }
        }
    }
}

export function frameSlots(shapes: Shapes, code: Verified, row: mut<Routine>): void {
    const sources = new LoanSources(shapes.program, shapes.selected.contents, code);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (!is<Yield | Await>(op) && !(is<Advance>(op) && is<Produce>(op.item) && op.item.waits)) {
            continue;
        }
        const live = code.live(id);
        for (let i: uint32 = 0; i < live.count; i += 1) {
            stable(code, code.livePlace(code.at(live, i)), sources, row);
        }
    }
    for (let i: uint32 = 0; i < row.slots.len(); i += 1) {
        const slot = row.slots[i];
        if (slot.captured || row.omitted.contains(i)) {
            continue;
        }
        const type = slot.type;
        const source = code.body.slot(new Id<Slot>(i));
        if (
            type.address ||
            type.borrowed ||
            type.view ||
            (slot.mode !== "" && !row.atBinding.contains(i)) ||
            (!type.scalar &&
                type.runner === "" &&
                type.keyword !== "global::Tsonic.Runtime.ErrorValue" &&
                (!source.content.owned() || type.storage() || shapes.selected.hasDuty(source.type)))
        ) {
            row.nativeSlots.insert(i);
        }
    }
    addresses(code, row);
}

// A replacing finally introduces a filter barrier even without a source catch.
export function legalIterator(row: Routine): boolean {
    if (row.caughtYield) {
        return false;
    }
    for (const item of row.nodes) {
        if (
            is<Try>(item) &&
            item.handler === null &&
            row.blocks[item.other].replacesFailure &&
            row.blocks[item.body].yieldsItem
        ) {
            return false;
        }
    }
    return true;
}

export function directIterator(row: Routine): boolean {
    if (!row.iterator || row.captures.len() !== 0 || row.cells.len() !== 0 || row.fallible) {
        return false;
    }
    for (const id of row.inputs) {
        if (row.slots[id].mode !== "") {
            return false;
        }
    }
    for (const slot of row.slots) {
        if (slot.type.storage() || slot.type.address || slot.type.borrowed || slot.type.view) {
            return false;
        }
    }
    let offered = false;
    for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
        const item: borrow<Statement> = row.nodes[i];
        if (is<Try | Guard | Storage | ReleaseValue | Wait | RequestItem>(item)) {
            return false;
        }
        if (!is<Park>(item)) {
            continue;
        }
        if (row.blocks[item.closed].work) {
            return false;
        }
        if (item.item !== null) {
            offered = true;
        }
    }
    return offered && !row.hasBlock();
}

// A native async move has no item occupancy beyond the plain CLR value.
// Unopened disposal will not enter the iterator, even for a finally.
export function nativeMoves(row: mut<Routine>): void {
    if (row.hasBlock() || row.captures.len() !== 0 || !legalIterator(row)) {
        return;
    }
    for (const id of row.inputs) {
        if (!row.slots[id].type.scalar) {
            return;
        }
    }
    let waits = false;
    let offers = false;
    for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
        const item: borrow<Statement> = row.nodes[i];
        if (is<Wait>(item) || (is<RequestItem>(item) && item.waits)) {
            waits = true;
        }
        if (!is<Park>(item)) {
            continue;
        }
        if (item.item !== null) {
            offers = true;
        } else if (row.blocks[item.closed].work) {
            return;
        }
    }
    if (!offers) {
        return;
    }
    row.iterator = true;
    row.asyncIterator = waits;
}
