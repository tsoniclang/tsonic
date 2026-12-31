import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { SourceSite } from "@program/targets/refusal";
import type { Notes } from "../tree/item.js";

/** [lld] Copy the selected lines into the native tree in written order. No source scanning. */
export function comments(program: Program, site: SourceSite): Notes {
    design();
}
