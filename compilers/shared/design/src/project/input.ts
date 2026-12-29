import { design } from "../design.js";
import { IdList } from "../base/identity/list.js";
import type { Problems } from "../diagnostics/admission.js";
import type { Reports } from "../diagnostics/reports.js";
import { ModulePaths } from "../names/modules/paths.js";
import { type mut } from "../platform/core.js";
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
    drivers: IdList<ModuleKey>;
    wrappers: DriverSource | null;
    described: IdList<ModuleKey>;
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
