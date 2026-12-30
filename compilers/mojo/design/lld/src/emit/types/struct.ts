/** [lld]
 * Owns: Type declarations, consuming methods and requested structural initializers.
 * Excludes: Analyzing constructions through proof slots.
 */

import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import type { Link } from "../frame/link.js";

export function writeStruct(link: mut<Link>, program: Program, layout: Layout, type: TypeId): void {
    design();
}
