import type { TypeId } from "@types/rows/type-rows";
import type { Type } from "../../tree/type.js";
import type { Runtime } from "../../tree/catalog.js";
import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { Struct } from "../../tree/item.js";

/** [lld] Bind each nested nominal field through the selected application of its declared origin. */
/** [lld] Associate the storage declaration with its exact closed application, independent of its shared member representative. Attach a storage spelling only at the selected record or union offsets. */
export function emitTypes(program: Program, layout: Layout, used: mut<Runtime>): Struct[] {
    design();
}

/** [lld] Determine the physical field once for declaration, construction and projection, including managed locations and read descriptors. A borrowed scalar field also needs the descriptor for its original location. A record reconstruction can carry that same loan beyond replacement of the old record. A read union field with exclusively whole suppliers stores its typed location. Other read union fields keep the arm descriptor. Cell selection is independent. */
export function fieldStorage(layout: Layout, owner: TypeId, position: uint32): Type {
    design();
}
