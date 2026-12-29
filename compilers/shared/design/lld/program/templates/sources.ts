/** [lld]
 * Responsibility: Keep the selected source of a helper and find the ordinary declarations with explicit requests
 */

import { design } from "../../design.js";
import { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import type { Body } from "../../core/bodies/body.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Demand } from "../applications/demand.js";
import { type Source } from "../applications/translation.js";

export class Sources {
    // Only final translations outside the working cache. Never a new source for compilation.
    retired: Arena<Source> | null;
    retainedCount(): uint32 {
        design();
    }
    retained(index: uint32): borrow<Source, this> {
        design();
    }
    saving: boolean;
    applied: boolean;
    settled: boolean;

    constructor() {
        design();
    }

    select(this: mut<Sources>, bindings: Bindings, headers: Headers): void {
        design();
    }

    mark(this: mut<Sources>, id: DeclarationId): void {
        design();
    }

    has(id: DeclarationId): boolean {
        design();
    }

    finished(id: DeclarationId): boolean {
        design();
    }

    keep(this: mut<Sources>, id: DeclarationId, source: owned<Source>): void {
        design();
    }

    at(id: DeclarationId): borrow<Source, this> {
        design();
    }

    forget(this: mut<Sources>): void {
        design();
    }

    forgetRefused(this: mut<Sources>): void {
        design();
    }

    selected(): IdList<Declaration> {
        design();
    }

    translate(
        this: mut<Sources>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        id: DeclarationId,
        output: mut<Arena<Constant>>,
        reports: mut<Reports>,
    ): List<Body> | null {
        design();
    }
}
