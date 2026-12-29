/** [lld]
 * Data and work: Inventory costs and the first input failure or refusal
 * Excludes: body diagnostics
 */

import { design } from "../design.js";
import { type mut, type owned, type uint32 } from "../platform/core.js";
import { type ByteWidth } from "../platform/input.js";
import type { ProjectLimits } from "../source/limits.js";
import type { ModuleKey } from "../source/project.js";
import { Counter } from "./counter.js";
import type { InputIssue } from "./input.js";
import { LimitIssue } from "./refusal.js";
import type { Reports } from "./reports.js";

type Failure = InputIssue | LimitIssue;

export class Problems {
    constructor() {
        design();
    }

    stopped(): boolean {
        design();
    }

    invalid(this: mut<Problems>, issue: owned<InputIssue>): null {
        design();
    }

    begin(this: mut<Problems>, limits: ProjectLimits): void {
        design();
    }

    admitModules(this: mut<Problems>, count: uint32): boolean {
        design();
    }

    admitRows(this: mut<Problems>, count: uint32, reports: mut<Reports>): boolean {
        design();
    }

    remainingBytes(): uint32 {
        design();
    }

    admitBytes(this: mut<Problems>, key: ModuleKey, count: ByteWidth): uint32 | null {
        design();
    }

    capacity(this: mut<Problems>, key: ModuleKey, count: uint32): null {
        design();
    }

    takeBytes(this: owned<Problems>): Counter {
        design();
    }

    issue(this: owned<Problems>): Failure {
        design();
    }
}
