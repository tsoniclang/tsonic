/** [lld]
 * Owns: Inspection of selected native packages for bounds.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Document } from "./document";
import { Homes } from "./homes";
import { Json } from "./json";

export function family(doc: Document, path: uint32): string {
    design();
}

export function traitOf(j: Json, bound: uint32): uint32 {
    design();
}

export function defaults(doc: Document, generics: uint32): Set<string> {
    design();
}

export class Bounds {
    dependencies: string[];
    proven: Set<string>;
    declaration: string;
    keys: Map<string, string>;
    paths: Map<string, uint32>;
    relaxed: Set<string>;
    names: string[];
    extents: Set<string>;
    native: string[];
    error: string;

    constructor(doc: Document, homes: Homes, generics: uint32, owner: boolean) {
        design();
    }
}
