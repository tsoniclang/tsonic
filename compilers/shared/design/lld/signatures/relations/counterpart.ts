/** [lld]
 * Owns: compare types using the binding correspondence
 * Compare the whole normalized term. Include constructor entries and template,
 * the callee, receiver, specialization, operation and arithmetic policy of
 * calculations, and bound entry depth. Compare conjuncts and alternatives
 * independent of their written order. A request site never identifies a term.
 * Excludes: pairing names
 * Compare required calls under the declaration pairing before erasing a
 * transparent alias or publishing a target replacement. Match the callee
 * through the same pairing. Compare type inputs as types and static
 * inputs as terms. Do not compare an evaluated boolean in place of a call.
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Declaration, type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Headers } from "../contracts/completed.js";
import { type TypeId } from "../../types/rows/type-rows.js";

export class Sides {
    readonly bindings: borrow<Bindings, bindings>;
    readonly headers: borrow<Headers, headers>;

    constructor(bindings: Bindings, headers: Headers) {
        design();
    }
}

export class Comparison {
    named: IdList<Declaration>;
    native: boolean;

    constructor() {
        design();
    }

    within(this: mut<Comparison>, left: DeclarationId | null, right: DeclarationId | null): void {
        design();
    }

    declaration(this: mut<Comparison>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        design();
    }

    same(this: mut<Comparison>, sides: Sides, left: TypeId, right: TypeId, site: Span, reports: mut<Reports>): boolean {
        design();
    }

    loans(this: mut<Comparison>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        design();
    }
}
