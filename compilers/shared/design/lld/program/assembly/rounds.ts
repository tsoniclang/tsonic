/** [lld]
 * Owns: which applications are waiting, the rounds, their order and their end
 * Must not: decide a type or an effect
 * Before final instance formation, drain required calculations and resume dependent applications. On
 * no progress report the actual dependency chain. Do not mark an unfinished type or bound as complete
 * to permit layout.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import type { Bodies } from "../search/bodies.js";
import type { Constants } from "../evaluation/constants.js";
import { type Made } from "../rows/made.js";

export class Rounds {
    constructor(
        bindings: mut<Bindings>,
        tasks: mut<HeaderTasks>,
        bodies: mut<Bodies>,
        constants: mut<Constants>,
        made: mut<Made>,
    ) {
        design();
    }

    run(this: mut<Rounds>, reader: string, reports: mut<Reports>): boolean {
        design();
    }
}
