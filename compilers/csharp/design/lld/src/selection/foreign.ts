import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";

export function foreignAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    images: Map<uint32, string>,
): Adapter | null {
    design();
}
