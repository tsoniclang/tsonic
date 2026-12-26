import { publicToken } from "./packages/assets";
import { Document } from "./document";

export function hex(value: uint32): string {
    const digits: string[] = ["0","1","2","3","4","5","6","7","8","9","a","b","c","d","e","f"];
    return digits[value >> 4] + digits[value & 15];
}

export function assembly(doc: Document, reference: uint32): string {
    const table: uint32 = reference === 0 ? 32 : 35;
    const row: uint32 = reference === 0 ? 1 : reference;
    const offset: uint32 = reference === 0 ? 1 : 0;
    let version: string[] = [];
    for (let i: uint32 = 0; i < 4; i += 1) { version.add(`${doc.get(table, row, offset + i)}`); }
    const name = doc.text(table, row, offset + 6);
    const culture = doc.text(table, row, offset + 7);
    let key = doc.blob(doc.get(table, row, offset + 5));
    let token = "";
    while (key.at < key.end) { token += hex(key.take()); }
    if (!token.isEmpty && (doc.get(table, row, offset + 4) & 1) !== 0) { token = publicToken(token); }
    return name + "," + version.join(".") + "," + culture + "," + token;
}

export function qualified(doc: Document, table: uint32, row: uint32): string {
    const name = doc.text(table, row, 1);
    const space = doc.text(table, row, 2);
    return space.isEmpty ? name : space + "." + name;
}

export function simple(name: string): string {
    const parts = name.split(".");
    return parts[parts.count - 1].split("`")[0];
}
