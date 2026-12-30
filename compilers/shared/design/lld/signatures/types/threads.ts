/** [lld]
 * Data and work: Collect declaration requirements and propagate demands through fields
 * Provide the same immediate premises to signature checking and to publication of closed evidence.
 * A null count leaves the nominal field schema, variable or terminal case to the caller.
 * Excludes: a second closed-type transfer algorithm
 * Keep the scope of each ThreadClaim. Derive structural requirements and trusted grants as before.
 * Look up Send and Share assumptions on the subject through conditions. Keep delayed obligations with
 * the application and restore the trial cursor on failure.
 */

import type { Subject } from "../../types/formation/bounds.js";
import { design } from "../../design.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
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
    readonly subject: Subject;
    readonly capability: ThreadCapability;

    constructor(site: Span, subject: Subject, capability: ThreadCapability) {
        design();
    }
}

export class ThreadParts {
    readonly count: uint32 | null;

    constructor(types: Types, type: TypeId, capability: ThreadCapability) {
        design();
    }

    part(index: uint32): TypeId {
        design();
    }

    requires(index: uint32): ThreadCapability {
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

    // A displaced class with omitted storage promises only the thread capabilities it states.
    // Preserve each such promise. A target can offer a capability left unstated by that class.
    // When storage is known the fields still determine the requirements on generic arguments.
    needs(claim: ThreadClaim, reports: mut<Reports>): ThreadNeeds {
        design();
    }
}
