/** [lld]
 * Owns: Inspection of selected native packages for forms.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { AddressChoice } from "./addresses";
import { Document } from "./document";
import { Homes } from "./homes";
import { Loans } from "./lifetimes";
import { Bounds } from "./bounds";
import { Form } from "./signatures";

export function primitive(name: string, side: string): Form {
    design();
}

/** [lld] Treat String as ordinary owned storage, including a nested or mutably lent element. Distinguish a slice loan from a loan of the exact owner. For an str result tied to an input, carry its proven origin through the ordinary loan and optional rules. Otherwise own the bytes of a returned slice. */
export class Forms {
    readonly doc: borrow<Document, doc>;
    readonly homes: borrow<Homes, homes>;
    readonly bounds: Bounds;
    readonly loans: Loans;
    readonly owner: string;
    readonly scalarOwner: boolean;
    readonly implicit: Set<string>;
    choice: AddressChoice;
    plainSelf: boolean;
    // A Copy implementation does not permit lending the receiver's storage.
    copiedSelf: boolean;

    constructor(doc: Document, homes: Homes, fn: uint32, owner: owned<string>, parent: uint32) {
        design();
    }

    argument(type: uint32): Form {
        design();
    }

    read(type: uint32, side: string): Form {
        design();
    }

    recordRange(type: uint32): boolean {
        design();
    }

    directAddress(row: uint32): boolean {
        design();
    }

    iteration(type: uint32): Form {
        design();
    }
}

export function inputText(form: Form): string {
    design();
}

export function wrapper(name: string): boolean {
    design();
}

export function wrapperName(name: string): string {
    design();
}
