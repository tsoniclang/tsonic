/** [lld]
 * Emit a captured body for a direct or independent invocation or a demanded stored call. Storage alone needs the environment and its end.
 * Owns: One Rust module for the selected layout and body identities.
 * Reserve module constants, unit constructors and functions before naming borrowed anonymous constants.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import type { OutputModule } from "../selection/modules.js";
import type { Usage } from "../tree/usage.js";
import { Tree } from "../tree/tree.js";

export function emitModule(program: Program, file: OutputModule, layout: Layout, usage: Usage): Tree | Refusal {
    design();
}
