import { design } from "../../design.js";
import type { Shapes } from "../layout/size.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { Refusal } from "@program/targets/refusal";
import { Link, type OutputNames } from "./names.js";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";

export function selectLinks(shapes: Shapes, names: OutputNames): Link[] | Refusal {
    design();
}

export function buildAdapters(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    names: OutputNames,
    bindings: Link[],
): Adapter[] | Refusal {
    design();
}
