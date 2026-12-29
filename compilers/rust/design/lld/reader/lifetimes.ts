/** [lld]
 * Owns: Inspection of selected native packages for lifetimes.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Document } from "./document";
import { Json } from "./json";

export function freshToken(doc: Document, type: uint32): uint32 {
    design();
}

export function boxedAction(doc: Document, path: uint32): boolean {
    design();
}

export class Loans {
    error: string;

    constructor(doc: Document, inputs: uint32, parent: uint32) {
        design();
    }

    hasInputs(): boolean {
        design();
    }

    origin(lifetime: string): string {
        design();
    }
}

export function containsLoan(j: Json, type: uint32): boolean {
    design();
}
