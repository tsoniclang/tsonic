import { design } from "../../design.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import type { Mismatch } from "./assembly.js";
import type { Supplier } from "./names.js";

export function plainAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | Mismatch | null {
    design();
}
