/** [lld]
 * Owns: compare types using the binding correspondence
 * Excludes: pairing names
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
