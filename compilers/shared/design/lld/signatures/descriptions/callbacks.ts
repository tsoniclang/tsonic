/** [lld]
 * Owns: which functions a library gets through an input or its result, and whether the statement about their calls
 *   permits it
 * Data and work: Collect the sources of result loans while checking all external contracts.
 *   Include receivers, ordinary inputs of methods and free functions, and origins carried in
 *   the result. A value result T from an owned input of that same type parameter forwards
 *   its contents. That origin cannot lend the input's storage. Keep its carried loans in
 *   the result contract but do not open the hidden lender index for this transfer. Still
 *   examine every other origin and retention, including loans of a generic input.
 *   Use the same field search as for callback contents. Follow a type argument
 *   only when a field reaches its parameter. Do not follow phantom arguments or treat the
 *   signature of a callable as a stored field. An unresolved source keeps the index open.
 *   A retained input can also belong to a receiver or to the class named as the result.
 *   Record those owners directly. Retaining an input does not make the returned value a
 *   source of a loan. For an exchange, the source is the container and the output is its
 *   previous element. Charge the header budget for the sources and edges. Publish only a
 *   complete index after this pass.
 * Excludes: the calls inside of the program
 * Describe the declared public interface claims of classes and the applicable ordinary signatures. Do
 * not enumerate parameter assumptions as class declarations.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { CallRule } from "../../source/external.js";
import type { Span } from "../../source/span.js";
import type { ResultMode } from "../../types/rows/origins.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { type Place } from "../types/publication.js";

export class Value implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: ResultMode;
    readonly site: Span;

    constructor(type: TypeId, access: ResultMode, site: Span) {
        design();
    }
}

export function carriesWork(
    bindings: Bindings,
    headers: Headers,
    result: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean {
    design();
}

export function refusedInput(
    bindings: Bindings,
    headers: Headers,
    value: Value,
    rule: CallRule,
    reports: mut<Reports>,
): string | null {
    design();
}

export function refusedRest(
    bindings: Bindings,
    headers: Headers,
    part: Place,
    site: Span,
    reports: mut<Reports>,
): string | null {
    design();
}

export function checkCallbacks(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    design();
}
