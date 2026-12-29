/** [lld]
 * Owns: Projection and packing of Rust enum payloads.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { SharedField } from "@core/bodies/expressions";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Use the selected layout and Rust variant spelling. */
export function armPath(frame: mut<Frame>, union: TypeId, arm: TypeId): string {
    design();
}

/** [lld] Construct a payload or niche without copying the value. */
export function pack(frame: mut<Frame>, union: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Project each named member under its own native pattern. */
export function common(frame: mut<Frame>, value: ExpressionId, field: SharedField): ExpressionId {
    design();
}

/** [lld] Move or lend only the selected payload, preserving the loan interval. */
export function selectArm(frame: mut<Frame>, value: ExpressionId, arm: TypeId, loan: boolean): ExpressionId {
    design();
}
