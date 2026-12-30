/** [lld]
 * A quoted declaration supplies a tree only. Give it no module constant number or initialization task.
 * Responsibility: Number constants in declaration order and keep their checked sources
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { type Source } from "../applications/translation.js";

export class Initializers {
    constructor() {
        design();
    }

    number(this: mut<Initializers>, bindings: Bindings, tasks: mut<HeaderTasks>): void {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): DeclarationId {
        design();
    }

    whole(position: uint32): uint32 {
        design();
    }

    asked(id: DeclarationId): boolean {
        design();
    }

    has(id: DeclarationId): boolean {
        design();
    }

    keep(this: mut<Initializers>, id: DeclarationId, source: owned<Source>): void {
        design();
    }

    source(id: DeclarationId): borrow<Source, this> {
        design();
    }

    review(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
        design();
    }

    refused(id: DeclarationId): boolean {
        design();
    }
    fail(this: mut<Initializers>, id: DeclarationId): void {
        design();
    }

    ready(): IdList<Declaration> {
        design();
    }
}
