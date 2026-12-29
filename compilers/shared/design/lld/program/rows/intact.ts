/** [lld]
 * Owns: Which declarations can be relied on after a finding, and which bodies mention only those
 * Excludes: Checking a body
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";

export class Intact {
    private constructor(count: uint32) {
        design();
    }

    whole(id: DeclarationId): boolean {
        design();
    }
    body(id: DeclarationId): boolean {
        design();
    }

    static after(bindings: Bindings, tasks: HeaderTasks, reports: mut<Reports>): Intact {
        design();
    }
}
