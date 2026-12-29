import { design } from "../../design.js";
import type { Layout } from "./layout.js";
import { type Adapter, PlainRow } from "../tree/binding.js";
import type { Struct } from "../tree/item.js";

export function plainRows(layout: Layout, types: Struct[], adapters: Adapter[]): PlainRow[] | null {
    design();
}
