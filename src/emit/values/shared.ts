import type { Shapes } from "../../layout/size.js";
import type { Body } from "@core/bodies/body";
import type { BuiltInTarget, Call } from "@core/operations/call";
import type { Routine } from "../../tree/routine.js";
import { type BuiltIn, builtLoad, builtStore, builtCompareExchange, builtAtomicExchange, builtFetchAdd, builtLock, builtWeaken, builtUpgrade, builtAtomic, builtShared, builtMutex } from "@types/builtins/operations";
import { AtomicAccess, CreateHandle, MemberCall, Reference, TextCall, TextLiteral } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

export function createError(shapes: Shapes, rows: Body, operation: Call, read: boolean): Assign | null {
    const result = operation.result;
    if (result === null || operation.inputs.count !== 1) return null;
    let value = whole(shapes, rows.taken(rows.at(operation.inputs, 0)));
    if (!is<Reference>(value) && (read || !is<TextLiteral>(value))) return null;
    let call = new TextCall(read ? "Read" : "Create");
    call.owner = "global::Tsonic.Runtime.ErrorValue";
    call.arguments.add(move(value));
    return new Assign(result.position, move(call));
}

function atomic(shapes: Shapes, rows: Body, operation: Call, built: BuiltIn, routine: Routine): Assign | null {
    const source = whole(shapes, rows.taken(rows.at(operation.inputs, 0)));
    if (!is<Reference>(source) || source.constant) return null;
    const type = routine.slots[source.slot].type;
    if (type.atomic.isEmpty) return null;
    const action = built.same(builtLoad) ? "Load" : built.same(builtStore) ? "Store" : built.same(builtAtomicExchange) ?
        "Exchange" : built.same(builtFetchAdd) ? "FetchAdd" : "CompareExchange";
    let access = new AtomicAccess(move(source), type, action);
    const exchange = built.same(builtCompareExchange);
    if (exchange) {
        const expected = whole(shapes, rows.taken(rows.at(operation.inputs, 1)));
        if (expected === null) return null;
        access.expected = move(expected);
    }
    if (!built.same(builtLoad)) {
        const desired = whole(shapes, rows.taken(rows.at(operation.inputs, exchange ? 2 : 1)));
        if (desired === null) return null;
        access.desired = move(desired);
    }
    const slot = operation.result;
    return new Assign(slot === null ? null : slot.position, move(access));
}

function member(built: BuiltIn): string | null {
    if (built.same(builtLock)) return "Lock";
    if (built.same(builtWeaken)) return "Weaken";
    if (built.same(builtUpgrade)) return "Upgrade";
    return null;
}

export function resourceCall(shapes: Shapes, rows: Body, operation: Call, target: BuiltInTarget, routine: Routine): Assign | null {
    const built = target.operation;
    if (operation.inputs.count === 0) return null;
    // LLD 5a. All five checked orders receive the full Interlocked guarantee.
    if (target.orders !== null) {
        return atomic(shapes, rows, operation, built, routine);
    }
    let source = whole(shapes, rows.taken(rows.at(operation.inputs, 0)));
    if (source === null) return null;
    const slot = operation.result;
    if (built.same(builtShared) || built.same(builtAtomic) || built.same(builtMutex)) {
        if (slot === null) return null;
        const type = routine.slots[slot.position].type;
        if (is<Reference>(source) && type.ownsElements()) source.take = true;
        let init = new Assign(slot.position, new CreateHandle(type, move(source)));
        init.install = type.storage();
        return move(init);
    }
    const name = member(built);
    if (name === null || !is<Reference>(source)) return null;
    let call = new MemberCall(move(source), name);
    if (built.same(builtUpgrade)) {
        if (slot === null) return null;
        call.optional = routine.slots[slot.position].type;
    }
    let assign = new Assign(slot === null ? null : slot.position, move(call));
    assign.install = slot !== null && routine.slots[slot.position].type.storage();
    return move(assign);
}
