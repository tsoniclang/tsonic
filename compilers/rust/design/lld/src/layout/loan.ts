/** [lld]
 * Owns: Choose the form under the checked access and support.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { Layout } from "./layout.js";
import type { Program } from "@program/rows/program";
import type { PassingMode, TypeId } from "@types/rows/type-rows";

export function pointer(program: Program, type: TypeId, mode: PassingMode, layout: Layout | null): boolean {
    design();
}
