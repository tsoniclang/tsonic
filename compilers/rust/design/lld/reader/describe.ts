/** [lld]
 * Owns: Inspection of selected native packages for describe.
 * Compare the supplied canonical installed file with the public spans rooted at the Cargo target.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Graphs } from "./metadata";
import { Tools } from "./cargo";
import { Marker } from "./markers";
import { Document } from "./document";
import { Homes } from "./homes";
import { Documents, Loaded } from "./loaded";
import { Crate, Library, Link, Item } from "./links";

export function applicationModules(folder: string, modules: string[], reader: mut<Reader>): Library[] {
    design();
}

/** Inspect the selected library target, including crate for the source library at the project root. */
export function installedSource(folder: string, alias: string, file: string, reader: mut<Reader>): Library {
    design();
}

export function standard(root: string): boolean {
    design();
}

export class Reader {
    /** Where the documents of the crates come from. */
    supplied: Documents;
    tools: Tools;
    graphs: Graphs;
    folder: string;
    aliases: Map<string, string>;
    members: Set<string>;
    partial: boolean;
    files: Set<string>;
    sources: string[];
    symbols: Set<string>;
    crates: Crate[];

    remember(this: mut<Reader>, lib: Library): void {
        design();
    }
    wrapperHomes: Map<string, string>;

    constructor(supplied: owned<Documents>) {
        design();
    }

    /** Inspects the crate unless this command already did. Empty if its document is there, else the reason. */
    load(this: mut<Reader>, folder: string, root: string, producer: string): string {
        design();
    }

    /** Registers the input files and the linker symbols of an inspected crate. */
    enter(this: mut<Reader>, loaded: Loaded): void {
        design();
    }

    /** Takes a loaded document out while the reader works with it. `keep` puts it back. */
    take(this: mut<Reader>, folder: string, root: string, producer: string): Loaded {
        design();
    }

    keep(this: mut<Reader>, folder: string, root: string, producer: string, loaded: owned<Loaded>): void {
        design();
    }

    standardHomes(this: mut<Reader>, doc: Document, homes: Homes): void {
        design();
    }

    imports(doc: Document, homes: mut<Homes>, libraries: mut<Library[]>): void {
        design();
    }

    index(this: mut<Reader>, folder: string, root: string): string {
        design();
    }

    /** Enters the aliases of a crate once. */
    indexAliases(this: mut<Reader>, loaded: mut<Loaded>, root: string): void {
        design();
    }

    read(this: mut<Reader>, folder: string, specifier: string): Library {
        design();
    }

    select(this: mut<Reader>, folder: string, specifier: string, requested: string[]): Library {
        design();
    }

    selectFrom(this: mut<Reader>, folder: string, specifier: string, requested: string[], producer: string): Library {
        design();
    }

    register(this: mut<Reader>, folder: string, lib: mut<Library>): void {
        design();
    }

    marker(id: string): Marker | null {
        design();
    }

    identifies(id: string, dependency: string, item: Item): boolean {
        design();
    }

    forwardBinding(this: mut<Reader>, alias: string, item: string): boolean {
        design();
    }

    requireEdge(this: mut<Reader>, lib: Library, message: string): void {
        design();
    }

    missingEdge(id: string): string | null {
        design();
    }

    find(id: string): Link | null {
        design();
    }
}
