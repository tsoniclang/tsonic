import { Id } from "../base/id.js";
import { AbsentConstant, type ConstantId, ScalarConstant, TextConstant, PatternConstant } from "../core/constant.js";
import { Origin, roleArgument } from "../core/origin.js";
import type { Operand, Taken } from "../core/place.js";
import { Slot, type SlotId } from "../core/slot.js";
import { Write } from "../core/transfer.js";
import { PatternText } from "../patterns/pattern.js";
import { is, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { kindAbsence, kindNever, kindVoid } from "../types/domains.js";
import { OpenNumber } from "../types/open-numbers.js";
import { readPassing, type TypeId } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";
import type { Frame } from "./frame.js";

export function constant(frame: mut<Frame>, type: TypeId, value: Scalar | OpenNumber | string | PatternText): ConstantId {
    if (is<OpenNumber>(value)) return frame.constants.add(value);
    if (is<string>(value)) return frame.constants.add(new TextConstant(value));
    if (is<PatternText>(value)) return frame.constants.add(new PatternConstant(type, value));
    if (value.kind.same(kindAbsence)) return frame.constants.add(new AbsentConstant(type));
    return frame.constants.add(new ScalarConstant(type, value));
}

export function resultOfExpression(frame: mut<Frame>, type: TypeId): SlotId | null {
    const kind = frame.targets.kind(type);
    if (kind.same(kindVoid) || kind.same(kindNever)) return null;
    return frame.temporary(type);
}

export function operand(frame: mut<Frame>, value: Taken): Operand {
    if (is<Id<Slot>>(value)) return frame.builder.place(value);
    return value;
}

export function install(frame: mut<Frame>, origin: Origin, slot: SlotId | null, value: Taken | null): void {
    if (slot === null || value === null) return;
    const place = frame.builder.place(slot);
    frame.emit(origin, new Write(place, value, null));
}

// A path needs a place to begin at. The loan refers to the constant itself, so nothing is copied.
export function stored(frame: mut<Frame>, node: NodeId, type: TypeId, value: ConstantId): SlotId {
    const scope = frame.scope();
    const slot = frame.builder.loan(type, readPassing, scope);
    install(frame, new Origin(node, roleArgument), slot, value);
    return slot;
}
