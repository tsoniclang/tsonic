import { Document } from "./packages/document";
import { named } from "./packages/signatures";
import { qualified } from "./packages/identity";

export function base(doc: Document, type: uint32): string {
    return named(doc, doc.get(2, type, 3));
}

// The type names the interface itself, and the inspected source image defines the interface.
export function providerOwner(doc: Document, row: uint32): boolean {
    if (row === 0) {
        return false;
    }
    for (let i: uint32 = 1; i <= doc.count(9); i += 1) {
        const contract = doc.get(9, i, 1);
        if (doc.get(9, i, 0) === row && (contract & 3) === 0 && named(doc, contract) === "Tsonic.Native.Owner") {
            return true;
        }
    }
    return false;
}

export function contracts(doc: Document, type: uint32): string[] {
    let result: string[] = [];
    for (let row: uint32 = 1; row <= doc.count(9); row += 1) {
        if (doc.get(9, row, 0) !== type) {
            continue;
        }
        const name = named(doc, doc.get(9, row, 1));
        if (!name.isEmpty()) {
            result.push(name);
        }
    }
    return move(result);
}

export function valueType(doc: Document, type: uint32): boolean {
    const parent = base(doc, type);
    // Enum itself is an abstract reference class. Its derived enums are values.
    return parent === "System.Enum" || (parent === "System.ValueType" && qualified(doc, 2, type) !== "System.Enum");
}

// How the writer stores a value of the type: an owner on the heap, an owner in place, or no owner.
export function ownership(doc: Document, row: uint32): string {
    return !providerOwner(doc, row) ? "" : valueType(doc, row) ? "value owner" : "owner";
}
