import type { LivePlace } from "@core/bodies/release";
import type { PlaceId } from "@core/storage/place";
import { LoanSources } from "@program/loans/sources";
import type { Verified } from "@core/bodies/verified";
import type { Plan } from "../slots/plan.js";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Start, Yield, Background, Produce, Advance, Await } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { wayClosed } from "@core/bodies/edge";
import type { Routine } from "../../tree/routine.js";
import { whole } from "../slots/operand.js";
import { Reference } from "../../tree/expression.js";
import { type Statement, Storage, ReleaseValue, Cleanup, Catch, Guard, Finalize, Park, EndPark, IfEnded, RequestItem, Background as Detach, End, OnClose, EndCondition, Try, Wait } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import { edge } from "../releases/handler.js";

export function suspend(frame: Frame, id: OperationId, operation: Await | Background | Start | Yield, routine: mut<Routine>): boolean {
    if (is<Background>(operation)) {
        routine.statements.add(new Detach(operation.value.position));
        return true;
    }
    if (is<Start>(operation) || is<Yield>(operation)) {
        if (is<Start>(operation)) routine.statements.add(new Park(null, false));
        else {
            let item = whole(frame.plan.shapes, operation.value);
            if (item === null) return false;
            if (is<Reference>(item) && routine.slots[item.slot].type.storage()) item.take = true;
            routine.statements.add(new Park(move(item), routine.relays.has(id.position)));
        }
        edge(frame, id, wayClosed, routine);
        routine.statements.add(new EndPark(is<Start>(operation)));
        return true;
    }
    const input = operation.task;
    if (!is<Id<Slot>>(input) || routine.outcome === null) return false;
    const target = operation.result;
    routine.statements.add(new Wait(input.position, target === null ? null : target.position,
        target !== null && routine.slots[target.position].type.storage()));
    routine.statements.add(new OnClose());
    edge(frame, id, wayClosed, routine);
    routine.statements.add(new EndCondition(true));
    routine.statements.add(new End());
    return true;
}

export function request(frame: Frame, id: OperationId, op: Advance, routine: mut<Routine>, guarded: boolean): void {
    const item = op.item;
    if (!is<Produce>(item)) throw new Error("Only a producer makes a request");
    const cursor = op.source.position;
    routine.statements.add(new RequestItem(cursor, item.value.position, routine.slots[cursor].type.item, item.waits, routine.relays.has(id.position)));
    if (item.waits) {
        routine.statements.add(new OnClose());
        edge(frame, id, wayClosed, routine);
        routine.statements.add(new EndCondition(true));
        routine.statements.add(new End());
    }
    routine.statements.add(new IfEnded(item.value.position, guarded ? id.position : null, item.waits));
}

// Try/Cleanup pairs are nested independently of the source guards.
// A yield in a try with finally alone remains a native yield.
export function nativeIterator(row: Routine): boolean {
    let starts: uint32[] = [];
    let guards: uint32[] = [];
    let caught: uint32 = 0;
    let yielded: uint32 = 0;
    for (const item of row.statements) {
        if (is<Catch>(item)) caught += 1;
        if (is<End>(item) && item.handler) caught -= 1;
        if (is<Park>(item) && item.item !== null) {
            if (caught !== 0) return false;
            yielded += 1;
        }
        if (is<Try>(item)) starts.add(yielded);
        if (is<Guard>(item)) guards.add(yielded);
        if (is<Finalize>(item)) {
            const before = guards.pop();
            if (before === null || before !== yielded) return false;
        }
        if (is<Catch>(item) || is<Cleanup>(item)) {
            const before = starts.pop();
            if (before === null || (is<Catch>(item) && before !== yielded)) return false;
        }
    }
    return true;
}

// A CLR iterator can hoist an ordinary value. An actual address, including
// one kept by another live slot, needs the activation's stable native block.
function address(code: Verified, row: Routine, place: PlaceId): boolean {
    const root = code.body.place(place).root;
    return is<Id<Slot>>(root) && row.slots[root.position].mode !== "";
}

function stable(plan: Plan, row: Routine, live: LivePlace, sources: LoanSources): boolean {
    const code: borrow<Verified> = plan.code;
    if (live.stableAddress || address(code, row, live.place)) return true;
    for (let i: uint32 = 0; i < live.supports.count; i += 1) {
        let next = code.at(live.supports, i);
        while (true) {
            const support = code.support(next);
            if (address(code, row, support.at) || address(code, row, support.backing)) return true;
            const parent = support.parent;
            if (parent === null || !support.needsParent) break;
            next = parent;
        }
    }
    const root = code.body.place(live.place).root;
    if (!is<Id<Slot>>(root)) return false;
    const origins = sources.of(root);
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        if (row.slots[origins.at(i).position].mode !== "") return true;
    }
    return false;
}

function stored(plan: Plan, row: Routine): boolean {
    const code: borrow<Verified> = plan.code;
    const sources = new LoanSources(plan.program, plan.shapes.selected.contents, code);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (!is<Yield | Await>(op) && !(is<Advance>(op) && is<Produce>(op.item) && op.item.waits)) continue;
        const live = code.live(id);
        for (let i: uint32 = 0; i < live.count; i += 1) {
            if (stable(plan, row, code.livePlace(code.at(live, i)), sources)) return true;
        }
    }
    return false;
}

export function directIterator(plan: Plan, row: Routine): boolean {
    if (!row.iterator || row.captures.count !== 0 || row.environments.count !== 0 || row.fallible) return false;
    for (const id of row.inputs) if (row.slots[id].mode !== "") return false;
    let loans = false;
    for (const slot of row.slots) {
        if (slot.type.storage() || slot.type.address || slot.type.borrowed || slot.type.view) return false;
        if (slot.mode !== "") loans = true;
    }
    let offered = false;
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Try | Guard | Storage | ReleaseValue | Wait | RequestItem>(item)) return false;
        if (!is<Park>(item)) continue;
        if (i + 1 === row.statements.count || !is<EndPark>(row.statements[i + 1])) return false;
        if (item.item !== null) offered = true;
    }
    return offered && (!loans || !stored(plan, row));
}

// A CLR ref can live within one segment. A suspended address or a
// borrowed input needs the existing stable activation instead.
export function managedLocals(plan: Plan, row: Routine): boolean {
    if (row.captures.count !== 0 || row.environments.count !== 0) return false;
    for (const id of row.inputs) if (row.slots[id].mode !== "") return false;
    for (let i: uint32 = 0; i < row.slots.count; i += 1) {
        if (row.omitted.has(i)) continue;
        const slot = row.slots[i];
        const type = slot.type;
        if (type.address || type.borrowed || type.view) return false;
        if (!type.scalar && type.runner === "" && type.keyword !== "ErrorValue") return false;
        if (slot.mode !== "" && !row.atBinding.has(i)) return false;
    }
    return !stored(plan, row);
}

// A native async move has no item occupancy beyond the plain CLR value.
// Unopened disposal will not enter the iterator, even for a finally.
export function nativeMoves(row: mut<Routine>): void {
    if (!row.managedLocals || !nativeIterator(row)) return;
    for (const id of row.inputs) if (!row.slots[id].type.scalar) return;
    let waits = false;
    let offers = false;
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Wait>(item) || (is<RequestItem>(item) && item.waits)) waits = true;
        if (!is<Park>(item)) continue;
        if (item.item !== null) offers = true;
        else if (i + 1 === row.statements.count || !is<EndPark>(row.statements[i + 1])) return;
    }
    if (!offers) return;
    row.iterator = true;
    row.asyncIterator = waits;
}
