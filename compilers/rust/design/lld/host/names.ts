/** [lld]
 * Owns: Rust host support for names.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export class Names {
    ordinals: Map<string, uint32>;
    keys: string[];

    constructor() {
        design();
    }
}

export function createNames(): Names {
    design();
}

export function nameCount(names: Names): uint32 {
    design();
}

export function findName(names: Names, key: string): uint32 | null {
    design();
}

export function nameAt(names: Names, index: uint32): string {
    design();
}

export function internName(names: mut<Names>, key: string): uint32 | null {
    design();
}
