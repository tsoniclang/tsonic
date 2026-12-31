/** [lld]
 * Owns: Inspection of selected native packages for document.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Json } from "./json";

export class Document {
    readonly json: Json;
    readonly root: uint32;
    readonly version: string;

    constructor(json: owned<Json>) {
        design();
    }

    scalarAliases(result: mut<Map<string, string>>): void {
        design();
    }

    usesAliases(crate: string): boolean {
        design();
    }

    pointer(type: uint32): uint32 {
        design();
    }

    primitive(id: string, aliases: Map<string, string>): string {
        design();
    }

    item(id: string): uint32 {
        design();
    }
    inner(item: uint32): uint32 {
        design();
    }
    kind(id: string): string {
        design();
    }
    canonical(id: string): string {
        design();
    }
}
