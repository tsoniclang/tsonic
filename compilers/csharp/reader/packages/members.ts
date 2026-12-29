import { Document } from "./document";
import { qualified } from "./identity";

export class Members {
    paths: string[];
    names: Map<string, uint32>;
    parents: Map<uint32, uint32>;
    getters: Set<uint32>;
    constructor(doc: Document) {
        this.paths = [];
        this.names = new Map<string, uint32>();
        this.parents = new Map<uint32, uint32>();
        this.getters = new Set<uint32>();
        // MethodSemantics. A getter must be associated with a property.
        for (let row: uint32 = 1; row <= doc.count(24); row += 1) {
            if (doc.get(24, row, 0) === 2 && (doc.get(24, row, 2) & 1) === 1) {
                this.getters.insert(doc.get(24, row, 1));
            }
        }
        for (let i: uint32 = 1; i <= doc.count(2); i += 1) {
            const end = doc.limit(2, i, 5, 6);
            for (let m = doc.get(2, i, 5); m < end; m += 1) {
                this.parents.set(m, i);
            }
            const name = this.publicName(doc, i);
            if (!name.isEmpty()) {
                this.paths.push(name);
                this.names.set(name, i);
            }
        }
    }

    publicName(doc: Document, id: uint32): string {
        let row = id;
        for (let depth: uint32 = 0; depth < 64; depth += 1) {
            const visibility = doc.get(2, row, 0) & 7;
            if (visibility === 1) {
                return qualified(doc, 2, id);
            }
            if (visibility !== 2) {
                return "";
            }
            row = doc.nested.get(row) ?? 0;
        }
        throw new Error("Invalid nested type chain");
    }
}
