/** [lld]
 * Owns: Inspection of selected native packages for homes.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Document } from "./document";

export class Home {
    readonly item: uint32;
    readonly module: string;
    readonly name: string;
    readonly path: string;
    primitiveAlias: string;
    constructor(item: uint32, module: owned<string>, name: owned<string>) {
        design();
    }
}

export class Homes {
    entries: Home[];
    aliases: Map<string, string>;
    members: Set<string>;
    partial: boolean;
    nativeFile: boolean;
    names: Map<uint32, string>;
    modules: Set<string>;
    derives: Set<string>;
    redirects: Map<string, string>;
    imported: Map<string, string>;
    /** The rows of `imported` that come from other crates of this command. */
    taken: Set<string>;
    owners: Map<uint32, string>;
    paths: Map<uint32, string>;

    constructor(doc: Document, alias: string) {
        design();
    }

    available(path: string): boolean {
        design();
    }

    sourceName(doc: Document, home: Home): string {
        design();
    }

    definitions(doc: Document, result: mut<Map<string, string>>): void {
        design();
    }
}
