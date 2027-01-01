import { design } from "../../design.js";
import { type TypeId } from "@types/rows/type-rows";
import type { Runtime } from "../../tree/catalog.js";
import { type Shapes } from "../../layout/size.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { Struct } from "../../tree/item.js";

/** [lld] Bind each nested nominal field through the selected application of its declared origin. */
/** [lld] Associate the storage declaration with its exact closed application, independent of its shared member representative. Attach a storage spelling only at the selected record or union offsets. */
export function emitTypes(program: Program, layout: Layout, used: mut<Runtime>): Struct[] {
    design();
}

export function formHome(program: Program, shapes: Shapes, type: TypeId): uint32 | null {
    design();
}
