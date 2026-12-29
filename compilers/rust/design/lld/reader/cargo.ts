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

    missing(this: mut<Tools>, folder: string, project: boolean): string | null {
        design();
    }
}
