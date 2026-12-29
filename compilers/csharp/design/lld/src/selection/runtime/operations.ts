import { design } from "../../../design.js";
import type { Selection } from "@program/targets/selection/selection";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { Layout } from "../../layout/layout.js";
import { Adapter } from "../../tree/binding.js";

export function runtimeAdapter(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    row: External,
    id: uint32,
): Adapter | null {
    design();
}
