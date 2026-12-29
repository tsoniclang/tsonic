/** [lld]
 * Owns: A typed sequence adapter and offer storage.
 * Excludes: Recovering producer resumes or cancellation edges.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Link } from "../frame/link.js";

export function writeSequence(link: mut<Link>, type: TypeId): void {
    design();
}
