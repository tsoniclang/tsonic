import { Document } from "../document";
import { Members } from "./members";
import { qualified } from "../identity";

// HasCustomAttribute tags for method, field, type, parameter, module and assembly.
export class Attributes {
    private records: Map<string, uint32>;
    constructor(doc: Document, members: Members) {
        this.records = new Map<string, uint32>();
        for (let i: uint32 = 1; i <= doc.count(12); i += 1) {
            const parent = doc.get(12, i, 0);
            const ctor = doc.get(12, i, 1);
            let name = "";
            if ((ctor & 7) === 2) {
                const owner = members.parents.get(ctor >> 3);
                if (owner !== null) { name = qualified(doc, 2, owner); }
            } else if ((ctor & 7) === 3) {
                const owner = doc.get(10, ctor >> 3, 0);
                if ((owner & 7) === 1) { name = qualified(doc, 1, owner >> 3); }
                if ((owner & 7) === 0) { name = qualified(doc, 2, owner >> 3); }
            }
            if (!name.isEmpty) { this.records.set(`${parent}:${name}`, doc.get(12, i, 2)); }
        }
    }

    index(parent: uint32, name: string): uint32 { return this.records.get(`${parent}:${name}`) ?? 0; }
    has(parent: uint32, name: string): boolean { return this.records.has(`${parent}:${name}`); }
    nullable(doc: Document, parent: uint32, context: boolean): uint32 {
        const name = context ? "NullableContextAttribute" : "NullableAttribute";
        const index = this.records.get(`${parent}:System.Runtime.CompilerServices.${name}`);
        if (index === null) { return 3; }
        let blob = doc.blob(index);
        if (blob.take() !== 1 || blob.take() !== 0) { return 3; }
        if (blob.end - blob.at > 6) { blob.at += 4; }
        return blob.take();
    }
}

export class Usage {
    sites: uint32;
    repeatable: boolean;
    constructor(doc: Document, index: uint32) {
        this.sites = 32767;
        this.repeatable = false;
        if (index === 0) { return; }
        let cursor = doc.blob(index);
        if (cursor.take() !== 1 || cursor.take() !== 0) { throw new Error("Invalid attribute usage"); }
        this.sites = cursor.bytes.long(cursor.at);
        cursor.at += 4;
        const count = cursor.take() + 256 * cursor.take();
        for (let i: uint32 = 0; i < count; i += 1) {
            if (cursor.take() !== 84 || cursor.take() !== 2) { throw new Error("Invalid attribute usage option"); }
            const length = cursor.number();
            let name = "";
            for (let j: uint32 = 0; j < length; j += 1) { name += string.fromCode(cursor.take()) ?? ""; }
            const value = cursor.take();
            if (value > 1) { throw new Error("Invalid attribute usage flag"); }
            if (name === "AllowMultiple") { this.repeatable = value === 1; }
            else if (name !== "Inherited") { throw new Error("Unknown attribute usage option"); }
        }
        if (cursor.at !== cursor.end) { throw new Error("Trailing attribute usage"); }
    }
}
