/** [lld]
 * Owns: Inspection of selected native packages for cargo.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export const pinned = "1.98.1";
export const edition = "2024";

export function mismatch(folder: string, files: mut<Set<string>>): string | null {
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
