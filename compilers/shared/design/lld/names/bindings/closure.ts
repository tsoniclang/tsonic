/** [lld]
 * Data and work: The files of the roots and the file behind each import. Lend the one core catalog to discovery and
 *   transfer it once to the bound declarations.
 * Excludes: finding the files
 */

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { ModuleList } from "../../syntax/nodes/declaration.js";
import type { ParsedFile, SyntaxFile } from "../../syntax/events/file.js";
import { Ambients, type SlashModule } from "./ambient.js";
import { CoreCatalog } from "../declarations/core.js";
import type { Outline } from "../declarations/outline.js";

export type ModuleTarget = Id<SyntaxFile> | null;

export class Passed implements ImplicitlyCopyable {
    readonly word: uint32;
    readonly source: uint32;
    readonly site: uint32;
    readonly typeOnly: boolean;

    constructor(word: uint32, source: uint32, site: uint32, typeOnly: boolean) {
        design();
    }
}

export class Closure {
    roots: Uint32Vector;
    ambients: Ambients;
    slashes: List<SlashModule>;

    constructor() {
        design();
    }

    core(): borrow<CoreCatalog, this> {
        design();
    }
    takeCore(this: mut<Closure>): CoreCatalog {
        design();
    }

    beginPassed(this: mut<Closure>, broken: boolean): void {
        design();
    }

    pass(this: mut<Closure>, row: Passed): void {
        design();
    }
    firstPassed(file: uint32): uint32 {
        design();
    }
    passedAt(position: uint32): Passed {
        design();
    }

    unsure(file: uint32): boolean {
        design();
    }

    add(this: mut<Closure>, row: owned<List<ModuleTarget>>, outline: owned<Outline | null>): void {
        design();
    }

    follows(file: ParsedFile, position: uint32, list: ModuleList, link: uint32): boolean {
        design();
    }

    target(file: uint32, edge: uint32): ModuleTarget {
        design();
    }

    edge(file: uint32, position: uint32, unit: ParsedFile): ModuleTarget {
        design();
    }
}
