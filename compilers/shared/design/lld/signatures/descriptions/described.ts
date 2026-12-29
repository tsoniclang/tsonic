/** [lld]
 * Owns: which types an AST can show, the path to the first one that it cannot, and the rows of the others
 * Must not: make nodes
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { type Descriptions } from "../../types/rows/described.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

export class Asked implements ImplicitlyCopyable {
    readonly site: Span;
    readonly written: Span | null;

    constructor(site: Span, written: Span | null) {
        design();
    }
}

export class TypeSearch {
    constructor(bindings: Bindings, asked: Asked) {
        design();
    }

    follow(
        this: mut<TypeSearch>,
        headers: mut<Headers>,
        subject: TypeId,
        output: mut<Descriptions>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
