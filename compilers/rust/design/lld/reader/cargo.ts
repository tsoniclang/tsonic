/** [lld]
 * Owns: Inspection of selected native packages for cargo.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export const pinned = "1.98.1";
export const edition = "2024";

/** [lld] The first fault of the project manifest, or null. `add` is the command that adds the runtime. */
export function mismatch(folder: string, add: string, files: mut<Set<string>>): string | null {
    design();
}

export class Tools {
    constructor() {
        design();
    }

    /** The report of the compiler for a folder that was checked. Folders with one report share their standard library. */
    compiler(folder: string): string {
        design();
    }

    missing(this: mut<Tools>, folder: string, project: boolean): string | null {
        design();
    }
}
