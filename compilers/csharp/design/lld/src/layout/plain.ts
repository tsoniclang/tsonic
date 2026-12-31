import { design } from "../../design.js";
import type { Layout } from "./layout.js";
import { PlainRow } from "../tree/binding.js";
import type { Struct } from "../tree/item.js";

export function plainRows(layout: Layout, types: Struct[]): PlainRow[] | null {
    design();
}
