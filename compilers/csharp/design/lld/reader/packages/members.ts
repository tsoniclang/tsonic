import { design } from "../../design.js";
import { Document } from "./document";

export class Members {
    paths: string[];
    names: Map<string, uint32>;
    parents: Map<uint32, uint32>;
    getters: Set<uint32>;
    constructor(doc: Document) {
        design();
    }

    publicName(doc: Document, id: uint32): string {
        design();
    }
}
