/** [lld]
 * Owns: A document of a native crate from the store, or from the tool on a miss.
 * Compute content and variant digests with common, reuse only stable file states, validate locked archives,
 * and add settings paths and their digests to the question.
 * Excludes: What a document says, and the form of an entry.
 */

import { design } from "../design.js";
import { Graphs } from "../reader/metadata";
import { Documents, Inspected } from "../reader/loaded";
import { document } from "./documents";

/** Finds a document in the store or has it made. */
export class Inspections implements Documents {
    constructor() {
        design();
    }

    /** The document of a package that the current request selects. The lock counts as one of its input files. */
    document(
        this: mut<Inspections>,
        folder: string,
        alias: string,
        producer: string,
        modules: string[],
        graphs: mut<Graphs>,
    ): Inspected | string {
        design();
    }
}
