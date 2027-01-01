/** [lld] A value whose type is a parameter has one form for every type. This file reads, copies and compares it. */
import { design } from "../../../design.js";
import type { ExpressionRef } from "@core/bodies/structure";
import { type mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import { type TypeId } from "@types/rows/type-rows";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { type Held } from "../frame/held.js";
import type { Reading } from "../frame/source.js";

/** [lld] The type that the declaration gives the expression. Null where the body is written for one application. */
export function declaredAt(frame: Frame, id: ExpressionRef): TypeId | null {
    design();
}

export function declaredUse(reading: Reading, frame: Frame, use: Use): TypeId | null {
    design();
}

/** [lld] How a read of the expression is held: a loan of a parameter has one form for every type. */
export function readHeld(reading: Reading, frame: mut<Frame>, id: ExpressionRef): Held {
    design();
}

/** [lld] copyany[K](key). A number that the body owns only moves, because every other type does. */
export function copiedParameter(frame: mut<Frame>, type: TypeId, held: Held, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] sameany[K](lendany(row.key), key) */
export function sameParameter(frame: mut<Frame>, held: Held, left: ExpressionId, right: ExpressionId): ExpressionId {
    design();
}
