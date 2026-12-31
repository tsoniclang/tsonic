import { design } from "../../design.js";
import { type Mismatch } from "./assembly.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import type { Supplier } from "./names.js";

/** [lld] Select the stored generic handle first by its owner. Match all parameters and the return against that closed storage signature, including stored records, before any general product conversion. A mismatch for this owner is final. Use the product matcher for ordinary records and the CLR matcher for the remaining signatures. */
export function plainAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | Mismatch | null {
    design();
}
