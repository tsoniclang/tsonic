import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import type { Supplier } from "./names.js";

export function rawCall(link: Supplier): boolean {
    design();
}

export function rawAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | null {
    design();
}
