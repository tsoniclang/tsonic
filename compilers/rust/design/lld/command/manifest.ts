/** [lld]
 * Owns: The Rust backend command for manifest.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Crate } from "../reader/links";
import { RustManifest } from "../src/project/manifest";

export function manifestText(manifest: RustManifest, program: string, crates: Crate[]): string {
    design();
}
