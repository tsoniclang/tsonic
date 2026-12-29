import { Document } from "./packages/document";
import { named } from "./packages/signatures";
import { qualified } from "./packages/identity";

export function base(doc: Document, type: uint32): string {
    return named(doc, doc.get(2, type, 3));
}

// Both the class and its base must be defined in the inspected source image.
export function providerOwner(doc: Document, row: uint32): boolean {
    return row !== 0 && (doc.get(2, row, 3) & 3) === 0 && base(doc, row) === "Tsonic.Native.Owner";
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
