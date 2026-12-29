/** [lld]
 * Owns: Rebuild the private Structure in the two existing body-producing passes (bodies §3, step 3)
 * Excludes: Forming a second syntax tree, verifying the closed body and selecting a domain
 *
 * Each output BodyRows receives exactly one sealed Structure. Its owner comes from the project source at
 * the start of this rewrite. Use Occurrences before the first record and again after the last one.
 * Finish all read borrows before sealing so no borrow into either body escapes. This applies to the principal
 * body, every arrow, a requested operand, a generated clone and a second expansion of the same template.
 */

import type { ConstantId } from "../core/storage/constant.js";
import type { BodyRows } from "../core/bodies/body.js";
import type { Local, ScopeRow } from "../core/bodies/links.js";
import type { mut } from "../platform/core.js";
import { design } from "../design.js";
import type { List } from "../platform/list.js";
import type { Occurrences } from "./occurrences.js";

/**
 * [lld] Finish the owner that already holds the paired operations and links. With immutable reads of rows
 * fill the four owned columns in reserved order. Check the sequence root, distinct use identities, declarations,
 * parents and forward references. A selected empty sequence survives even with no links. End all reads, then
 * call rows.seal exactly once with the remapped root, statements, expressions, bindings and scopes.
 * Fill ordinary expressions before appending folded predicates in statement order.
 * No link list or owner is passed to seal. No old stamp, unresolved closed use or unfilled row may escape.
 */
export function sealStructure(ids: Occurrences, rows: mut<BodyRows>, fallback: ConstantId | null): void {
    design();
}

/**
 * [lld] Rebind each surviving local once. Map its declaration when present, source name including null,
 * scope and slot. Keep a capture distinct from its outer source. Under substitution the destination slot
 * already holds the closed type and content mode. Under compaction use Renumbering.slot, never a name search.
 * Require one Local per destination slot. Each conversion temporary gets its own unnamed Local, null declaration
 * and the output's scope in the same order as the new storage. Private temporaries are not source declarations.
 */
function locals(ids: Occurrences, rows: BodyRows): List<Local> {
    design();
}

/** [lld] Map parents and marks together. Require one ScopeRow per proof scope, including empty scopes. */
function scopes(ids: Occurrences): List<ScopeRow> {
    design();
}
