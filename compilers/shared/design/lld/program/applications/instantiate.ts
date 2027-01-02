/** [lld]
 * Project each arm of a referenced open union while the actual arguments are in scope.
 * Charge the alternatives as work. Retain just their forward images under the open
 * union and member, once on the root for the entire application. Do not demand a
 * layout for an arm solely because the projection was recorded.
 * After filling every path, the completed relocation gives all reasons for missing correspondence.
 * A missing reason or a reason without an affected body is an internal error.
 * Keep the original positions and planned phase changes of the selected code with the open types.
 * Check the stamp of the whole template at that path. Only the whole body itself needs no selection
 * plan. For that case construct identity explicitly. Reject an absent plan on a different body.
 * Give the function path zero. Match the surviving closure keys in order against Template.whole.closures
 * in one forward walk. An arrow has path one plus its position there. A missing key is an internal error.
 * Selection can leave gaps in the original ids even before an application is made.
 * Preserve the unsubstituted application of each direct call, including a native declaration from the external application table, at its expression position. A call projected to a different application has no correspondence. Record the call keys before compaction. Project the exits and compact the body with the same selection returned by substitution.
 * At a non-converting CopyTarget with open subject, retain that subject as the owner of a copy key. This includes bare parameters and calls in captures. The closed clone selection belongs to relocation.
 * Owns: Reserve the projected calls of a template, and in a second step materialize its closed rows
 * Use the inferred environment of the selected static operation for its instance arguments.
 * Build the declared step and slot prefixes and the paired expression type and call columns from the same selected source. Pass them to substitution before retention changes any position.
 * Pair each open type key in the source constants with the expression that reads it.
 * Keep its subject before substitution. The closed literal remains the sole source of its value.
 * Excludes: Typing its syntax
 * At each original invocation retain either its direct application or the
 * typed interface requirement from its open target. Scalar families and
 * indirect calls have no such correspondence. Never infer it from a witness.
 * Retire the separate operators pass. Resolve each reachable requirement once through
 * Projection.method. Intern an instance for a method or retain the selected primitive or dispatch
 * slot directly. Keep copy handling and the ordinary relocation of module constants. Text has no
 * numeric observation for the bounds pass.
 * Project observed uses before demand and before grouping calls by target. Equal completed
 * applications share the existing canonical key. Different live arguments at two occurrences
 * of the same open target can require different bodies. Relocate each such occurrence separately.
 * No evidence identity belongs in an application key. Never demand an instance for a discarded arm.
 * Build the made conversion body once for its owner. Read its single
 * parameter at all unnamed positions. Supply closed values for the rest.
 * Branch on one ordinary predicate call. On true return the kept scalar
 * by the successful transfer. On false format the declaration name and
 * the supplied inputs in order and throw the usual Error. A failure from
 * the predicate bypasses that branch. Build both body and verification
 * steps together, with normal failure, cleanup and private evaluation.
 * No predicate result is cached between dynamic calls.
 * Close each base read at the subject of this application. Select the
 * already checked scalar operation for that projection. Retain the original
 * type on the input, collection arguments and all returned typed keys.
 */

import type { Body, TemplateTypes } from "../../core/bodies/body.js";
import type { Code } from "../../instances/part.js";

import { design } from "../../design.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import { Projected } from "./pending.js";
import { Arena } from "../../base/identity/arena.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { type EvaluationTarget } from "../../core/operations/call.js";
import { type Constant } from "../../core/storage/constant.js";
import { type InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Relocation } from "../../instances/relocate.js";
import { Conversion, type Template } from "../../instances/template.js";
import { Arrows } from "../../lowering/expressions/closures.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import type { Demand } from "./demand.js";
import { Externals } from "../rows/externals.js";
import { Deliveries } from "../projection/deliveries.js";

export class Shared {
    applications: Table<InstanceKey, InstanceKey>;
    constants: Arena<Constant>;
    arrows: Arrows;
    conversions: List<Conversion>;
    externals: Externals;
    deliveries: Deliveries;

    constructor() {
        design();
    }
}

/** [lld]
 * Pair a demanded application with its destination arena and that arena's literal positions.
 * Carry the same index of literals through successive requests into the same arena.
 * Scratch expansions have independent destinations, even for the same demand.
 */
export class ApplicationOutput {
    readonly index: uint32;
    constants: mut<Arena<Constant>, constants>;
    literals: mut<PairIndex, literals>;

    constructor(index: uint32, constants: mut<Arena<Constant>>, literals: mut<PairIndex>) {
        design();
    }
}

/** [lld] Build the declared columns for a projection of a whole template.
 * Keep ordered scalar overload parameters from the checked lexical coverage.
 * Keep the same checked subject before and after relocation. A conversion does not supply a clone requirement. */
export function origins(shared: Shared, code: Code, whole: Body, path: uint32, headers: Headers): TemplateTypes {
    design();
}

export class Expansion {
    /**
     * [lld] Borrow the project source for the duration of this expansion, including a reach-only trial.
     * Never copy or reset the counter in a nested request or when a trial fails.
     */
    constructor(template: Template, shared: Shared, site: Span, stamps: mut<BodyStamps>) {
        design();
    }

    requests(): borrow<List<EvaluationTarget>, this> {
        design();
    }

    /** [lld] Select the surviving part with the same project stamps before demanding layouts and witnesses. */
    reach(
        this: mut<Expansion>,
        headers: mut<Headers>,
        key: InstanceKey,
        demand: mut<Demand>,
        reports: mut<Reports>,
    ): Relocation | null {
        design();
    }

    /**
     * [lld] After supplying constants and evidence, begin the map separately for the principal body and each
     * reached closure. Pass part.code(i) and the same stamp source to substitute each time, even for an identity
     * type map. Keep the callee's origins, return and pause destinations in that body. The caller keeps its
     * handoff and surrounding destinations. A native inline hint creates no copy. Repeating this build creates
     * disjoint local identities even when the same template, types and origins are chosen.
     * In one output arena, allocate each surviving closed scalar, text or absence literal once
     * per original template and constant position. Use the principal body's original stamp,
     * including when selection keeps only part of the template. Never coalesce distinct source
     * constants by value. Project open types, evaluated terms, type keys, unresolved numbers
     * and relocated callables separately for each application.
     */
    build(
        this: mut<Expansion>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        output: mut<ApplicationOutput>,
        reports: mut<Reports>,
    ): Projected | null {
        design();
    }
}
