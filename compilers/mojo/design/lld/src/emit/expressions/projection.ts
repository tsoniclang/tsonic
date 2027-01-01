/** [lld]
 * Owns: The physical projection of a field or a fixed position from its base. Owners, reads and stores use the same projection.
 * Excludes: The origin of a loan and the lifetime of the resulting place.
 */
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

/** [lld] Use native field selection or indexed storage according to representation. Use storedField at a physical storage boundary. Continue a selected packed path with insideField or insideArray without loading intermediate aggregates. */
export function projectField(frame: mut<Frame>, type: TypeId, position: uint32, value: ExpressionId): ExpressionId {
    design();
}
