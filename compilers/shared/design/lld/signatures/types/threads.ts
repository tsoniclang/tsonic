/** [lld]
 * Data and work: Collect declaration requirements and propagate demands through fields
 * Excludes: a second closed-type transfer algorithm
 */

import { design } from "../../design.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned } from "../../platform/core.js";
import { type ThreadCapability } from "../../names/declarations/standard.js";
import type { Declaration } from "../../names/declarations/declaration.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import type { Annotations } from "../inputs/type-syntax.js";

export class ThreadClaim implements ImplicitlyCopyable {
    readonly site: Span;
    readonly type: TypeId;
    readonly capability: ThreadCapability;

    constructor(site: Span, type: TypeId, capability: ThreadCapability) {
        design();
    }
}

export class ThreadNeeds {
    readonly possible: boolean;
    readonly stated: boolean;

    constructor(possible: boolean, stated: boolean, required: owned<PairIndex>) {
        design();
    }

    same(other: ThreadNeeds): boolean {
        design();
    }
}

export class ThreadBounds {
    readonly syntax: borrow<Syntax, syntax>;
    readonly types: borrow<Types, types>;
    readonly annotations: borrow<Annotations, annotations>;

    constructor(syntax: Syntax, types: Types, annotations: Annotations) {
        design();
    }

    supports(claim: ThreadClaim, reports: mut<Reports>): boolean {
        design();
    }

    methods(claim: ThreadClaim, reports: mut<Reports>): IdList<Declaration> {
        design();
    }

    needs(claim: ThreadClaim, reports: mut<Reports>): ThreadNeeds {
        design();
    }
}
