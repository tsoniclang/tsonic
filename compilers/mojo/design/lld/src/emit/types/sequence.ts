/** [lld]
 * Owns: A typed sequence adapter and offer storage.
 * Excludes: Recovering producer resumes or cancellation edges.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Link } from "../frame/link.js";

/** [lld] Emit the typed handle with leave, next and release. A request selects the producer by its frame number, or takes the only native alternative. The consumer already owns the traversal and its departures. Do not create a visitor, generic callback or second traversal entry. */
export function writeSequence(link: mut<Link>, type: TypeId): void {
    design();
}
