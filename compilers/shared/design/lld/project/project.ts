/** [lld]
 * Owns: the project of a caller: its rows and the state of collecting
 * Excludes: checking a row
 */

import { design } from "../design.js";
import type { ProjectLimits } from "../source/limits.js";
import { Problems } from "../diagnostics/admission.js";
import { Reports } from "../diagnostics/reports.js";
import { type mut } from "../platform/core.js";
import { type List } from "../platform/list.js";
import { Collection } from "./collection.js";
import { ProjectInput } from "./input-data.js";
import { Wanted } from "./wanted.js";

export class Progress {
    // [lld] Keep the admitted limits for member queries.
    queryLimits: ProjectLimits | null;
    inspecting: boolean;
    problems: Problems | null;
    reports: Reports | null;
    collection: Collection;

    constructor() {
        design();
    }

    advance(this: mut<Progress>, input: mut<ProjectInput>, last: boolean): void {
        design();
    }

    select(this: mut<Progress>, input: mut<ProjectInput>, linux: boolean): void {
        design();
    }

    failed(): boolean {
        design();
    }
}

export class SourceProject {
    observe(this: mut<SourceProject>): void {
        design();
    }
    input: ProjectInput;

    constructor(application: boolean) {
        design();
    }

    wanted(this: mut<SourceProject>): Wanted {
        design();
    }

    active(this: mut<SourceProject>, linux: boolean): Wanted {
        design();
    }

    spelled(this: mut<SourceProject>): List<string> {
        design();
    }

    finish(this: mut<SourceProject>): Progress | null {
        design();
    }
}
