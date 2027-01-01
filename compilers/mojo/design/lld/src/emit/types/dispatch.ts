/** [lld] Pass each non-place input directly to the thin native field, transferring owned values. A borrowed span never acquires a longer lifetime. */
/** [lld] When the result of a read requirement borrows only the subject, carry the receiver view origin through the return. Do not borrow the descriptor itself. */
/** [lld]
 * Owns: Function and interface adapters over selected native alternatives.
 * Supply a ref input to a native record by lending its place with heldRead. The executor, when present, precedes user inputs.
 * Use the shared header of mutable positions for a closed read interface. Use a single erased position for an opaque callable.
 * A typed read or take from a box uses the enclosing input's origin for the loans in its payload. Taking the object still consumes that box exactly once.
 * Excludes: Searching for possible calls among emitted bodies.
 */

/** [lld] Use the selected requirement for both the descriptor and native callback. A delivery to an ordinary method uses its receiver, with the implicit executor first among remaining arguments. */
import { design } from "../../../design.js";
import type { CallSignature } from "@core/storage/signature";
import type { mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Link } from "../frame/link.js";

export const countName = "count";

export const codeName = "code";

export function requirement(link: Link, type: TypeId, position: uint32): CallSignature {
    design();
}

/** [lld] Use the same read and change origin parameters as the selected layout for receiver views. Their pointer is read-only but their payload can itself contain a change origin. A host closure with nonempty signature.captures owns exactly one environment. Take its typed record on the selected consuming end, including a record containing loans alone. A zero-capture alternative holds no object. */
/** [lld] Declare the native argument wrapper beside the callable that supplies its payload. Resolve it as a companion even when a source alias moves that callable out of the shared type module. */
export function writeDispatch(link: mut<Link>, type: TypeId): void {
    design();
}
