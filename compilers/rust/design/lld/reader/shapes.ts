/** [lld]
 * Owns: Inspection of selected native packages for shapes.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Document } from "./document";
import { Home, Homes } from "./homes";
import { Library } from "./links";

export function describeItem(lib: mut<Library>, doc: Document, homes: Homes, home: Home, name: string): void {
    design();
}

export function wrappers(lib: mut<Library>, homes: mut<Map<string, string>>): void {
    design();
}
