/** [lld]
 * Owns: requests: modules that are missing, with the names used; candidates for ambient modules; spelled members
 * Excludes: finding them
 */

import { design } from "../design.js";
import { Extent } from "../base/text/units.js";
import type { Discovery } from "../names/modules/discovery.js";
import type { Address, ModulePaths } from "../names/modules/paths.js";
import { type mut, type owned } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { Catalog } from "../source/catalog.js";
import { type Span } from "../source/span.js";

export class WantedModule {
    readonly address: Address;
    readonly specifier: string;
    readonly names: List<string>;
    readonly site: Span;
    readonly extent: Extent;

    constructor(address: Address, specifier: owned<string>, names: owned<List<string>>, site: Span, extent: Extent) {
        design();
    }
}

export class Wanted {
    readonly stopped: boolean;
    readonly rows: List<WantedModule>;

    constructor(stopped: boolean, rows: owned<List<WantedModule>>) {
        design();
    }
}

export class Requests {
    constructor() {
        design();
    }

    collect(this: mut<Requests>, discovery: Discovery): void {
        design();
    }

    open(discovery: Discovery, paths: ModulePaths, catalog: Catalog): List<WantedModule> {
        design();
    }
    // Before native descriptions, collect dot names and named members of source
    // declare classes, including uncalled constructors, methods, statics and fields.
    // Return one sorted set. Binding resolution belongs to the later signature check.
    spelled(): List<string> {
        design();
    }
}
