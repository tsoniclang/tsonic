import type { ScopeMark } from "@core/storage/marks";
import type { Verified } from "@core/bodies/verified";
import type { Plan } from "../slots/plan.js";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Start, Yield, Background, Produce, type Advance, type Await } from "@core/operations/control";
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
        if (is<Start>(operation)) routine.statements.add(new Park(null));
        else {
            let item = whole(frame.plan.shapes, operation.value);
            if (item === null) return false;
            if (is<Reference>(item) && routine.slots[item.slot].type.storage()) item.take = true;
            routine.statements.add(new Park(move(item)));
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
    routine.statements.add(new RequestItem(cursor, item.value.position, routine.slots[cursor].type.item, item.waits));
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

// The CLR iterator can own every value when no address survives a
// suspension. A lexical scope containing a yield is a conservative bound.
export function directIterator(plan: Plan, row: Routine): boolean {
    if (!row.iterator || row.captures.count !== 0 || row.environments.count !== 0 || row.fallible) return false;
    for (const id of row.inputs) if (row.slots[id].mode !== "") return false;
    let scopes = new Set<uint32>();
    for (const slot of row.slots) {
        if (slot.type.storage() || slot.type.address || slot.type.borrowed || slot.type.view) return false;
        if (slot.mode !== "") scopes.add(slot.scope);
    }
    let offered = false;
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Try | Guard | Storage | ReleaseValue | Wait | RequestItem>(item)) return false;
        if (!is<Park>(item)) continue;
        if (i + 1 === row.statements.count || !is<EndPark>(row.statements[i + 1])) return false;
        if (item.item !== null) offered = true;
    }
    if (!offered) return false;
    const code: borrow<Verified> = plan.code;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!is<Yield>(code.body.row(id).operation)) continue;
        for (const scope of scopes) {
            if (plan.outline.within(plan.outline.scope(new Id<ScopeMark>(scope)), id)) return false;
        }
    }
    return true;
}
