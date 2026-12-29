/** [lld]
 * Data and work: Inline field dependencies under actuals and positive extents. A type constructor can change a field
 *   and a zero extent can remove it, so `Types` queues those applications for a separate check
 * Excludes: rejecting indirection as inline recursion
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type Reports } from "../../diagnostics/reports.js";

import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "./annotations.js";
import type { Annotations } from "../inputs/type-syntax.js";

export class Storage {
    complete: boolean;

    constructor() {
        design();
    }

    declare(
        this: mut<Storage>,
        bindings: Bindings,
        types: mut<Types>,
        annotations: Annotations,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    components(
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    close(
        this: mut<Storage>,
        bindings: Bindings,
        types: mut<Types>,
        annotations: Annotations,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
