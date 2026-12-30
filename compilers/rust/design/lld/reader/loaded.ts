/** [lld]
 * Owns: One inspected crate, kept for every module and every later question of a command.
 * Excludes: Starting a tool and naming the declarations of a module.
 */

import { design } from "../design.js";
import { Crate, Library } from "./links";
import { Document } from "./document";
import { Homes } from "./homes";

/** Empty if the rows of the tool hold a document. Otherwise the reason why there is none. */
export function refusal(rows: string[]): string {
    design();
}

/** One inspected crate with its identity, its input files and its public paths. */
export class Loaded {
    readonly instance: string;
    readonly content: string;
    readonly crate: Crate | null;
    files: string[];
    readonly doc: Document;
    homes: Homes;
    /** The aliases of this crate are in the tables of the reader. */
    indexed: boolean;

    constructor(rows: owned<string[]>, root: string) {
        design();
    }

    /** A new result for one module of this crate, with the identity of the crate. */
    library(module: string): Library {
        design();
    }
}
