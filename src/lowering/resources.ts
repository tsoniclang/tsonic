import { Id } from "../base/id.js";
import { BuiltInTarget, Call } from "../core/call.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { Taken } from "../core/place.js";
import { Slot, type SlotId } from "../core/slot.js";
import { is, type mut } from "../platform/core.js";
import { type List, popRow } from "../platform/list.js";
import { kindBoolean, kindEntry } from "../types/domains.js";
import { builtFound, builtHas } from "../types/operations.js";
import { ownedPassing } from "../types/type-rows.js";
import type { ResourceCall, TypedExpression } from "../typing/expressions.js";
import { found } from "./arrays.js";
import { argumentsOf } from "./calls.js";
import type { Frame } from "./frame.js";
import { through } from "./places.js";
import { read } from "./transfers.js";
import { resultOfExpression } from "./values.js";

// Whether there is an entry with this key.
function has(frame: mut<Frame>, row: TypedExpression, values: mut<List<Taken | null>>): SlotId | null {
    const key = popRow(values);
    const map = popRow(values);
    if (key === null || !is<Id<Slot>>(map)) return null;
    const place = through(frame, map);
    const entry = found(frame, row.node, place, key, false);
    return present(frame, new Origin(row.node, roleWritten), entry);
}

// Whether the entry is one.
export function present(frame: mut<Frame>, origin: Origin, entry: SlotId): SlotId {
    const place = frame.builder.place(entry);
    const copied = read(frame, origin.node, place, ownedPassing);
    const run = frame.builder.rows.pool.single(frame.builder.rows.taken.add(copied));
    const truth = frame.targets.primitive(kindBoolean);
    const result = frame.temporary(truth);
    const target = new BuiltInTarget(builtFound, frame.targets.primitive(kindEntry), null);
    frame.emit(origin, new Call(result, target, run));
    return result;
}

export function operate(frame: mut<Frame>, row: TypedExpression, call: ResourceCall, values: mut<List<Taken | null>>): SlotId | null {
    if (call.operation.same(builtHas)) return has(frame, row, values);
    const run = argumentsOf(frame, call.count, values);
    if (run === null) return null;
    const scope = frame.scope();
    const result = call.operation.effect.lends ? frame.builder.loan(row.type, call.operation.inputs.at(0), scope)
        : resultOfExpression(frame, row.type);
    const last = call.input;
    const target = new BuiltInTarget(call.operation, call.type, last === null ? null : last.view);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, run));
    return result;
}
