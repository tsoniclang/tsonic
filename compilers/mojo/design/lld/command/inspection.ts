/** [lld]
 * Owns: A document that `mojo doc` prints, from the store or from the tool on a miss.
 * Excludes: What a document says, and the form of an entry.
 */

import { design } from "../design.js";
import { Documents } from "../reader/document";

/** Finds a document in the store or has it printed. */
export class Inspections implements Documents {
    constructor(folder: string) {
        design();
    }

    printed(this: mut<Inspections>, path: string, root: string): string {
        design();
    }
}
