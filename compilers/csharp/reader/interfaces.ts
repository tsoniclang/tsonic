import { Document } from "./packages/document";
import { decode, named } from "./packages/signatures";
import { qualified } from "./packages/identity";
import type { Assemblies, Assembly } from "./packages/assemblies";
import { locate } from "./find";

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

// The type itself names the interface of the framework. A type of the same name in the project is another interface.
export function disposes(source: Assembly, row: uint32): boolean {
    const doc: borrow<Document> = source.doc;
    if (row === 0) {
        return false;
    }
    for (let i: uint32 = 1; i <= doc.count(9); i += 1) {
        const contract = doc.get(9, i, 1);
        if (
            doc.get(9, i, 0) === row &&
            ((contract & 3) === 1 || source.framework) &&
            named(doc, contract) === "System.IDisposable"
        ) {
            return true;
        }
    }
    return false;
}

// The name of the base class, also of a constructed one.
function parentName(doc: Document, row: uint32): string {
    const id = doc.get(2, row, 3);
    if ((id & 3) !== 2) {
        return named(doc, id);
    }
    let cursor = doc.blob(doc.get(27, id >> 2, 0));
    return decode(doc, cursor, 0).name;
}

// Whether the type has an end that an author can state, and how the writer then stores it: on the heap or in place.
export function ownership(set: Assemblies, path: string): string {
    let name = path;
    let index = locate(set, path);
    let form = "owner";
    let seen = new Set<string>();
    while (index !== null && seen.insert(name)) {
        const source: borrow<Assembly> = set.rows[index];
        const row = source.members.names.get(name) ?? 0;
        if (row === 0) {
            return "";
        }
        if (name === path && valueType(source.doc, row)) {
            form = "value owner";
        }
        if (disposes(source, row)) {
            return form;
        }
        const local = (source.doc.get(2, row, 3) & 3) === 0;
        name = parentName(source.doc, row);
        if (name.isEmpty()) {
            return "";
        }
        if (!local) {
            index = locate(set, name);
        }
    }
    return "";
}
