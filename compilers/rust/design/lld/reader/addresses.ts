/** [lld]
 * Owns: Inspection of selected native packages for addresses.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Document } from "./document";
import { Homes } from "./homes";
import { Form } from "./signatures";

export function implementsTrait(doc: Document, owner: uint32, trait: string): string {
    design();
}

export function plainRecord(doc: Document, homes: Homes, inner: uint32): boolean {
    design();
}

export function plainField(doc: Document, homes: Homes, type: uint32): boolean {
    design();
}

export function platformInteger(name: string): boolean {
    design();
}

export function addressable(doc: Document, homes: Homes, type: uint32): boolean {
    design();
}

export function addressForm(value: owned<Form>, write: boolean, required: boolean, output: boolean): Form {
    design();
}

export class AddressChoice {
    readonly suffix: string;
    inputs: Map<uint32, string>;

    constructor(suffix: owned<string>) {
        design();
    }

    withInput(row: uint32, position: uint32, kind: string): AddressChoice {
        design();
    }
}
