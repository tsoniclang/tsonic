/** [lld]
 * Owns: the stage: admission, closure, state, the outcome that it ends with
 * Data and work: Pass the newly admitted package settings to discovery before it reaches the files of this round
 * Begin public roots once. Feed newly admitted private modules to Discovery.include
 * for ordinary dependency discovery without a public entry, including source types
 * requested before the target supplies its descriptions.
 * Excludes: the names of a request
 */

import { design } from "../design.js";
import type { Problems } from "../diagnostics/admission.js";
import type { Reports } from "../diagnostics/reports.js";
import { Discovery } from "../names/modules/discovery.js";
import type { mut } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { ProjectInput } from "./input-data.js";
import { Admitted } from "./input.js";
import { type WantedModule } from "./wanted.js";

export class Collection {
    admitted: Admitted;
    discovery: Discovery;

    constructor() {
        design();
    }

    advance(
        this: mut<Collection>,
        input: mut<ProjectInput>,
        problems: mut<Problems>,
        last: boolean,
        reports: mut<Reports>,
    ): void {
        design();
    }

    select(this: mut<Collection>, input: mut<ProjectInput>, linux: boolean, reports: mut<Reports>): void {
        design();
    }

    complete(): boolean {
        design();
    }

    open(this: mut<Collection>): List<WantedModule> {
        design();
    }

    spelled(this: mut<Collection>): List<string> {
        design();
    }
}
