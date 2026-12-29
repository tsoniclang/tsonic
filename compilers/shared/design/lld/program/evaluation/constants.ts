/** [lld]
 * Responsibility: Keep active machines and follow the module reads they reach
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ComputedText } from "../../evaluate/operations/computed.js";
import { type Declaration } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type owned } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Bodies } from "../search/bodies.js";
import { Demand } from "../applications/demand.js";
import { Initializers } from "../templates/initializers.js";
import { Reached } from "./private.js";
import { type Evaluations } from "./outcomes.js";
import { ProgramRows } from "../rows/program.js";

export class Remains {
    readonly helpers: IdList<Declaration>;
    readonly formed: boolean;

    constructor(helpers: owned<IdList<Declaration>>, formed: boolean) {
        design();
    }
}

export class Constants {
    requests: Initializers;
    evaluations: Evaluations;

    constructor(evaluations: owned<Evaluations>) {
        design();
    }

    texts(
        this: mut<Constants>,
        bindings: Bindings,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        reached: Reached,
        reports: mut<Reports>,
    ): List<ComputedText | null> | null {
        design();
    }

    independent(
        this: mut<Constants>,
        bindings: Bindings,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        left: Remains,
        reports: mut<Reports>,
    ): void {
        design();
    }

    finish(
        this: mut<Constants>,
        demand: mut<Demand>,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
