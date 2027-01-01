/** [lld]
 * Recognize the standard library by its complete reserved package and inspection prefix.
 * Owns: Inspection of selected native packages for markers.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Item, Library } from "./links";

export class Marker {
    readonly id: string;
    readonly crate: string;
    readonly instance: string;
    readonly path: string;
    readonly derive: boolean;
    readonly sites: string[];
    readonly parameters: string[];
    readonly unsafe: boolean;
    readonly repeatable: boolean;

    constructor(instance: owned<string>, path: owned<string>, derive: boolean) {
        design();
    }

    describe(name: string): Item {
        design();
    }
}

export function attribute(name: string): boolean {
    design();
}

export function markers(lib: mut<Library>, requested: string[]): void {
    design();
}
