/** [lld]
 * Data and work: `admitLimits` checks what is known before the first module. `Admitted.admit` reads the new rows of
 *   the caller: it checks them, charges bytes, decodes, and fills the catalog, the paths and the answers. The count of
 *   admitted slash settings separates the rows of successive rounds for collection
 * Before each discovery round charge and read only new includes, even duplicates. Require an existing source.
 * Advance the input cursor by requests, independently of the distinct modules added to discovery.
 * Include each distinct module once across public roots, private inputs and driver requests.
 * Admit eight distinct driver slots. Require the worker, if present, in the launch module.
 * Generate start with launch. With a worker generate fresh and the bounded entry scoped.
 * The bounded entry consumes the original reusable job once on the receiving thread.
 * Without a worker omit both entries and the import.
 * Excludes: following imports
 */

import { design } from "../design.js";
import { IdList } from "../base/identity/list.js";
import type { Problems } from "../diagnostics/admission.js";
import type { Reports } from "../diagnostics/reports.js";
import { ModulePaths } from "../names/modules/paths.js";
import { type mut, type uint32 } from "../platform/core.js";
import { Catalog } from "../source/catalog.js";
import { Items } from "../source/items.js";
import { ProjectLimits } from "../source/limits.js";
import { DriverSource, ModuleKey } from "../source/project.js";
import type { ProjectInput } from "./input-data.js";

export function admitLimits(input: ProjectInput, problems: mut<Problems>): ProjectLimits | null {
    design();
}

export class Admitted {
    catalog: Catalog;
    paths: ModulePaths;
    roots: IdList<ModuleKey>;
    included: IdList<ModuleKey>;
    wrappers: DriverSource | null;
    described: IdList<ModuleKey>;
    slashes: uint32;

    constructor() {
        design();
    }

    admit(
        this: mut<Admitted>,
        input: ProjectInput,
        last: boolean,
        problems: mut<Problems>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    take(this: mut<Admitted>): Items {
        design();
    }
}
