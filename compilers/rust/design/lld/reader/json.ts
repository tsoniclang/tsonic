/** [lld]
 * Owns: Inspection of selected native packages for json.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export class Json {
    readonly root: uint32;

    constructor(data: owned<string[]>, base: uint32) {
        design();
    }

    key(id: uint32): string {
        design();
    }
    text(id: uint32): string {
        design();
    }
    kind(id: uint32): string {
        design();
    }
    first(id: uint32): uint32 {
        design();
    }
    next(id: uint32, child: uint32): uint32 {
        design();
    }
    get(id: uint32, name: string): uint32 {
        design();
    }
    field(id: uint32, name: string): string {
        design();
    }
    children(id: uint32): uint32[] {
        design();
    }
}
