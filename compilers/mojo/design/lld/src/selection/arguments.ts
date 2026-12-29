import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import { type SuppliedLinks } from "./links.js";

export function checkArguments(
    program: Program,
    layout: Layout,
    order: OutputOrder,
    links: SuppliedLinks,
): Refusal | null {
    design();
}
