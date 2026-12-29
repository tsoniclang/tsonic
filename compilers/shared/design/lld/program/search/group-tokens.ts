/** [lld]
 * Owns: That a fresh group token is lent only to a launch in its own body (section 6)
 * Excludes: The loans of a job
 */

import { design } from "../../design.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { ProgramRows } from "../rows/program.js";

export class GroupTokens {
    present: boolean;

    constructor(rows: ProgramRows, headers: Headers) {
        design();
    }

    check(body: BodyRows, routine: uint32 | null, syntax: Syntax, reports: mut<Reports>): boolean {
        design();
    }
}
