/** [lld]
 * Recognize the standard library by its complete reserved package and inspection prefix.
 * Owns: Inspection of selected native packages for standard.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Document } from "./document";
import { Home } from "./homes";
import { Library } from "./links";

export function ioError(lib: Library, doc: Document, owner: Home): boolean {
    design();
}

export function standardMembers(lib: mut<Library>, doc: Document, owner: Home, type: string, seen: Set<string>): void {
    design();
}
