/** [lld]
 * Owns: whether the inputs of an external operation can give every loan of its result, for a declaration and an
 *   application
 * Excludes: bodies: verify checks those
 */

import { design } from "../../design.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { ExternalHead } from "./bounded.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Types } from "../../types/formation/formation.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

export function lendsStorage(bindings: Bindings, types: Types, head: ExternalHead): boolean {
    design();
}

export class Supply implements ImplicitlyCopyable {
    constructor(signature: TypeId, receiver: PassingMode | null, site: Span) {
        design();
    }

    complete(types: Types, reports: mut<Reports>): boolean | null {
        design();
    }
}
