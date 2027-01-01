import { Install as InstallPhase, type Point } from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import { AbsentConstant, type ConstantId, ScalarConstant, TextConstant } from "../../core/storage/constant.js";
import { Origin, roleArgument } from "../../core/storage/origin.js";
import type { Operand, Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Write } from "../../core/operations/transfer.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindAbsence, kindNever, kindVoid } from "../../types/domains/domains.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import { type PassingMode, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { Scalar } from "../../types/domains/value.js";
import type { Frame } from "../frame/frame.js";

export class Viewed implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly at: Point;

    constructor(slot: SlotId, at: Point) {
        this.slot = slot;
        this.at = at;
    }
}

export function constant(frame: mut<Frame>, type: TypeId, value: Scalar | OpenNumber | string): ConstantId {
    if (is<OpenNumber>(value)) {
        return frame.constants.add(value);
    }
    if (is<string>(value)) {
        return frame.constants.add(new TextConstant(type, value));
    }
    if (value.kind.same(kindAbsence)) {
        return frame.constants.add(new AbsentConstant(type));
    }
    return frame.constants.add(new ScalarConstant(type, value));
}

export function resultOfExpression(frame: mut<Frame>, type: TypeId, mode: PassingMode): SlotId | null {
    const kind = frame.targets.kind(type);
    if (kind.same(kindVoid) || kind.same(kindNever)) {
        return null;
    }
    if (mode.owned()) {
        return frame.temporary(type);
    }
    const scope = frame.scope();
    return frame.builder.loan(type, mode, scope, null);
}

export function operand(frame: mut<Frame>, value: Taken): Operand {
    if (is<Id<Slot>>(value)) {
        return frame.builder.place(value);
    }
    return value;
}

export function install(frame: mut<Frame>, origin: Origin, slot: SlotId | null, value: Taken | null): Point | null {
    if (slot === null || value === null) {
        return null;
    }
    const place = frame.builder.place(slot);
    const point = frame.builder.point(new InstallPhase());
    frame.emitAt(origin, new Write(place, value, null), point);
    return point;
}

// Taking a constant creates a fresh value. A path or view borrows the constant itself.
export function stored(frame: mut<Frame>, node: NodeId, type: TypeId, value: ConstantId, mode: PassingMode): Viewed {
    const scope = frame.scope();
    const slot = mode.owned() ? frame.temporary(type) : frame.builder.loan(type, readPassing, scope, null);
    const point = install(frame, new Origin(node, roleArgument), slot, value);
    if (point === null) {
        throw new Error("Constant materialization has no installation");
    }
    return new Viewed(slot, point);
}
