/** [lld]
 * Owns: Application main and library exports
 * Require one ordinary closed worker function with an owned once-only job returning void.
 * Reserve fresh and the bounded worker entry only when the project registers the worker.
 * Validate report as an ordinary closed driver function and reserve its private instance.
 * Resolve a wrapper by its checked module and export. Reserve its instance in the requesting demand.
 * Only a synchronous receiver callback identifies the registered executor class. A local retained action cannot identify the class that supplies its context.
 * Excludes: Repeating name resolution
 */

import { design } from "../../design.js";
import { EntryPoints } from "../rows/driver.js";
import { Arena } from "../../base/identity/arena.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type InstanceId } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type List } from "../../platform/list.js";
import type { DriverInput, DriverSource, ModuleKey } from "../../source/project.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import { Entry, ExportedAlias } from "../rows/boundary.js";
import type { ProgramRows } from "../rows/program.js";
import type { Demand } from "./demand.js";

export class Roots {
    readonly application: boolean;
    readonly positions: borrow<Uint32Vector, positions>;
    readonly drivers: borrow<List<DriverInput>, drivers>;

    readonly wrappers: DriverSource | null;

    constructor(
        application: boolean,
        positions: Uint32Vector,
        drivers: List<DriverInput>,
        wrappers: DriverSource | null,
    ) {
        design();
    }
}

export function application(
    bindings: Bindings,
    headers: Headers,
    file: SyntaxFile,
    reports: mut<Reports>,
): DeclarationId | null {
    design();
}

export function aliasesOf(bindings: Bindings, headers: mut<Headers>, roots: Roots): Arena<ExportedAlias> {
    design();
}

export function publishLayouts(
    bindings: Bindings,
    headers: mut<Headers>,
    rows: mut<ProgramRows>,
    roots: Roots,
    reports: mut<Reports>,
): boolean {
    design();
}

export function reserveExports(
    bindings: Bindings,
    headers: mut<Headers>,
    positions: Uint32Vector,
    demand: mut<Demand>,
    reports: mut<Reports>,
): Arena<Entry> | null {
    design();
}

export function wrapper(
    key: ModuleKey,
    name: string,
    headers: Headers,
    demand: mut<Demand>,
    reports: mut<Reports>,
): InstanceId | null {
    design();
}

export class DriverBindings {
    constructor() {
        design();
    }

    resolve(
        this: mut<DriverBindings>,
        roots: Roots,
        headers: mut<Headers>,
        demand: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    points(main: InstanceId | null): EntryPoints {
        design();
    }
}
