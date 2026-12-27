import type { Shapes } from "../../layout/size.js";
import type { BodyRows } from "@core/bodies/body";
import type { Call } from "@core/operations/call";
import type { Routine } from "../../tree/routine.js";
import { type BuiltIn, builtLoad, builtStore, builtLock, builtWeaken, builtUpgrade, builtAtomic, builtShared, builtMutex } from "@types/builtins/operations";
import { CreateHandle, MemberCall, Reference, TextCall, TextLiteral } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

export function createError(shapes: Shapes, rows: BodyRows, operation: Call, read: boolean): Assign | null {
    const result = operation.result;
    if (result === null || operation.inputs.count !== 1) return null;
    let value = whole(shapes, rows.taken.at(rows.pool.at(operation.inputs, 0)));
    if (is<Reference>(value)) value.take = !read;
    else if (read || !is<TextLiteral>(value)) return null;
    let call = new TextCall(read ? "Read" : "Create");
    call.owner = "ErrorValue";
    call.arguments.add(move(value));
    let assign = new Assign(result.position, move(call));
    assign.install = true;
    return move(assign);
}

function member(built: BuiltIn): string | null {
    if (built.same(builtLoad)) return "Load";
    if (built.same(builtStore)) return "Store";
    if (built.same(builtLock)) return "Lock";
    if (built.same(builtWeaken)) return "Weaken";
    if (built.same(builtUpgrade)) return "Upgrade";
    return null;
}

export function resourceCall(shapes: Shapes, rows: BodyRows, operation: Call, built: BuiltIn, routine: Routine): Assign | null {
    if (operation.inputs.count === 0) return null;
    let source = whole(shapes, rows.taken.at(rows.pool.at(operation.inputs, 0)));
    if (source === null) return null;
    const slot = operation.result;
    if (built.same(builtShared) || built.same(builtAtomic) || built.same(builtMutex)) {
        if (slot === null) return null;
        const type = routine.slots[slot.position].type;
        if (is<Reference>(source) && type.ownsElements()) source.take = true;
        let init = new Assign(slot.position, new CreateHandle(type, move(source)));
        init.install = true;
        return move(init);
    }
    const name = member(built);
    if (name === null || !is<Reference>(source)) return null;
    let call = new MemberCall(move(source), name);
    if (built.same(builtStore)) {
        const input = whole(shapes, rows.taken.at(rows.pool.at(operation.inputs, 1)));
        if (input === null) return null;
        call.arguments.add(move(input));
    }
    if (built.same(builtUpgrade)) {
        if (slot === null) return null;
        call.optional = routine.slots[slot.position].type;
    }
    let assign = new Assign(slot === null ? null : slot.position, move(call));
    assign.install = slot === null ? built.same(builtWeaken) : routine.slots[slot.position].type.storage();
    return move(assign);
}
