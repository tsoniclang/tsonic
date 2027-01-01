import { design } from "../../design.js";
import { type TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { type Scopes } from "../../layout/scopes.js";
import type { Struct } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";

export function formEnd(layout: Layout, scopes: Scopes, item: Struct, members: TypeId[]): Routine | null {
    design();
}
