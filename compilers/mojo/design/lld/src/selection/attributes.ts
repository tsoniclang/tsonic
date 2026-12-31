/** [lld]
 * Owns: Attribute spelling for facts.attributes.
 * Excludes: Deciding reachability for attributes.
 */

import { design } from "../../design.js";
import { type List } from "@platform/list";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import type { OutputNames } from "./names.js";

export function checkAttributes(
    program: Program,
    layout: Layout,
    names: OutputNames,
    selected: List<uint32>,
): Refusal | null {
    design();
}
