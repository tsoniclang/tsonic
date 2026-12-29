/** [lld]
 * Owns: Scalar constants, reads, taken inputs and results
 * Excludes: Type inference
 */

import { design } from "../../design.js";
import type { Point } from "../../core/bodies/structure.js";
import { type ConstantId } from "../../core/storage/constant.js";
import { Origin } from "../../core/storage/origin.js";
import type { Operand, Taken } from "../../core/storage/place.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Scalar } from "../../types/domains/value.js";
import type { Frame } from "../frame/frame.js";

/** [lld] The result slot and the point of the operation that produced it. */
export class Viewed implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly at: Point;

    constructor(slot: SlotId, at: Point) {
        design();
    }
}

export function constant(frame: mut<Frame>, type: TypeId, value: Scalar | OpenNumber | string): ConstantId {
    design();
}

export function resultOfExpression(frame: mut<Frame>, type: TypeId, mode: PassingMode): SlotId | null {
    design();
}

export function operand(frame: mut<Frame>, value: Taken): Operand {
    design();
}

/** [lld] Return the emitted Write's Install point. With no slot or value, emit nothing and return null. */
export function install(frame: mut<Frame>, origin: Origin, slot: SlotId | null, value: Taken | null): Point | null {
    design();
}

/** [lld] Return the constant's materialized slot and its actual installation. */
export function stored(frame: mut<Frame>, node: NodeId, type: TypeId, value: ConstantId, mode: PassingMode): Viewed {
    design();
}
