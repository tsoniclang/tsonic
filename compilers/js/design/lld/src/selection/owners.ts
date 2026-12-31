import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";

/** [lld] Validate native ownership against Facts.contents, including the visible ends of nested fields. */
export function checkOwners(program: Program, layout: Layout): Refusal | null {
    design();
}
