/** [lld]
 * A quotation can change syntax. Do not stamp a quoted application as directly corresponding.
 * A rewritten call or prepared slot invalidates direct template correspondence even if no widened result is needed.
 * Keep the source type at each unchanged slot and expression position. A prepared input with a new view has no direct correspondence. Withhold sharing for that body.
 * A proved integer operator bound uses ordinary selection. A class witness, including
 * Wrapping, remains a method call. Preserve the selected policy in both views of the body
 * when an open numeric operation closes. Do not reselect from an operator spelling.
 * Keep the original place steps in order. New projections append fresh
 * steps and cannot claim an existing arm by their closed payload type.
 * Owns: Substitute a verified body, its places, slots, operations, constants and targets
 * Close an operator requirement at the same point as an explicit copy. Use the evidence of
 * this application. Reuse the two prepared inputs, result and site in the existing scalar or
 * text operation or in a call to the proved method instance. Preserve the selected failure
 * and cleanup edges. No open operator target can reach a writer or evaluator.
 * Excludes: Choosing calls
 * Replace a requirement uniformly with its selected call or built-in operation. Discharge one-sided
 * tests after evaluating the subject. A mixed test keeps only explicit tag members. No predicate or
 * constructor computation may reach a closed instruction.
 * Use the application selected for this occurrence. For a proper subset, view the prepared inputs
 * at their selected types and widen a fitting result back to its original destination on success
 * only. Preserve failures, cleanup and loans. A singleton calls its suppliers directly. With all
 * members live emit the ordinary call without another view, tag test or instance. Discharge every
 * use-specific projection before publication.
 */

import { design } from "../design.js";
import type { BodyStamps } from "../core/bodies/structure.js";
import type { Ways } from "../core/bodies/ways.js";
import { Body, type TemplateTypes } from "../core/bodies/body.js";
import { type mut, type owned } from "../platform/core.js";
import type { Code } from "./part.js";
import type { Specialization } from "./occurrences.js";

/**
 * [lld] Create BodyRows(stamps.next()) and plan Occurrences from code.body with the same
 * Specialization(fields, map) before appending.
 * Close each operation once at its original id. Pass the result and link(id, 0) together to BodyRows.record.
 * Resolve the typed operator, test, target or conversion from that same decision through its recorded link.
 * Seal the body at its original positions. Attach the declaration and call columns supplied by the
 * application owner before compaction. A synthetic body without a declaration has no columns.
 * Quotations, projected calls and substituted views still exclude correspondence. Project code.ways
 * with the same Kept that compacts erased writes, background operations and union conversions.
 * Only the compacted body can enter closed verification.
 */
export function substitute(
    change: Specialization,
    code: Code,
    template: owned<TemplateTypes | null>,
    selected: mut<Ways>,
    stamps: mut<BodyStamps>,
): Body {
    design();
}
