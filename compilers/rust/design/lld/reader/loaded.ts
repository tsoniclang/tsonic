/** [lld]
 * Owns: One inspected crate, kept for every module and every later question of a command.
 * Excludes: Starting a tool and naming the declarations of a module.
 */

import { design } from "../design.js";
import { Crate, Library } from "./links";
import { Document } from "./document";
import { Homes } from "./homes";
import { Json } from "./json";

/** The package that a document is about. */
export class Origin {
    /** [lld] Form a package instance with a stable declared name and the complete opaque Cargo identity and document digest. Keep the standard identity in the suffix and use native for application files. */
    instance(content: string): string {
        design();
    }

    /** The identity of the package for Cargo. */
    readonly identity: string;
    /** Null for the native files of an application, which are no crate of their own. */
    readonly crate: Crate | null;
    /** The folder for relative names of source files in the document. */
    readonly base: string;

    constructor(identity: owned<string>, crate: Crate | null, base: owned<string>) {
        design();
    }
}

/** The document of one crate with everything that the reader needs about its inspection. */
export class Inspected {
    readonly origin: Origin;
    /** The input files. A change of one of them can change the document. */
    files: string[];
    /** The digest of the document. */
    readonly content: string;
    json: Json;

    constructor(origin: owned<Origin>, files: owned<string[]>, content: owned<string>, json: owned<Json>) {
        design();
    }
}

/** Where the reader gets the document of a crate. The command supplies it. */
export interface Documents {
    /**
     * The document of a crate that a package uses by a name, of the standard library, or of the native files of the
     * application if there are modules. A text says why there is none.
     */
    document(this: mut<this>, folder: string, alias: string, producer: string, modules: string[]): Inspected | string;
}

/** One inspected crate with its identity, its input files and its public paths. */
export class Loaded {
    readonly instance: string;
    readonly content: string;
    readonly crate: Crate | null;
    /** The folder for relative names of source files in the document. */
    readonly base: string;
    files: string[];
    readonly doc: Document;
    homes: Homes;
    /** The aliases of this crate are in the tables of the reader. */
    indexed: boolean;

    constructor(inspected: owned<Inspected>, root: string) {
        design();
    }

    /** A new result for one module of this crate, with the identity of the crate. */
    library(module: string): Library {
        design();
    }
}
