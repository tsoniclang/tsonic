/** [lld] A field with an existing text view may be reborrowed for the declared receiver lifetime only by its exact selected path. A carried origin remains independent. */
/** [lld] A selected constant in published storage or an escaping literal may shorten to the proven read owner. Never rely on a type spelling, missing place or empty support. */
/** [lld] One return writer for a final value or an arm of the returned choice. Use the selected projection and exact input identity. Require read or change access as appropriate. A carried read keeps its existing origin. */
import type { TypeId } from "@types/rows/type-rows";
import { design } from "../../../design.js";
import type { ExpressionRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId } from "./expression.js";
import type { Frame } from "./frame.js";
import type { Held } from "./held.js";
import type { Reading } from "./source.js";

export function returning(frame: Frame, id: ExpressionRef): boolean {
    design();
}

/** [lld] The loan gets the origin of the result unless it has it already: the whole input, its own fields, or one loan that the result names. An optional and a view need exactly this origin, because Mojo does not convert them. A native call never names the owner, so its result always gets it. */
export function returned(
    reading: Reading,
    frame: mut<Frame>,
    result: Use,
    given: ExpressionId,
    held: Held,
): ExpressionId {
    design();
}

/** [lld] Convert an arm or an absence for an optional loan result. The arm takes the origin of the selected result owner first, then Mojo makes the optional. */
export function returnedArm(
    reading: Reading,
    frame: mut<Frame>,
    result: Use,
    source: TypeId,
    given: ExpressionId,
): ExpressionId | null {
    design();
}

/** [lld] The result type of the declaration. Null where the body is written for one application. */
export function resultSource(frame: Frame): TypeId | null {
    design();
}
