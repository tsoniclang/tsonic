/** [lld] Declare each associated type with its native capabilities. Project the original contract member signature into Self, and the witness into the associated definitions of the conforming struct. A pair of interfaces can share an identical associated definition. */
import type { Layout } from "../../layout/layout.js";
import type { Contracts } from "../../layout/contracts.js";
/** [lld] Each surviving projection declares a trait in the common module. Build method parameters from the selected method's original parameter names and modes, its result from the selected output and its error from Representatives.requirementFails. Require direct propagation for a newly failing call via requirementCallFails. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Link } from "../frame/link.js";
import type { Run } from "../../tree/run.js";
import type { Type } from "../../tree/type.js";
import type { TypeId } from "@types/rows/type-rows";
import type { StructField } from "../../tree/item.js";
export function associations(link: mut<Link>, contracts: Contracts, type: TypeId): Run<StructField> | null {
    design();
}
export function conformances(link: mut<Link>, type: TypeId): Run<Type> | null {
    design();
}
export function writeContracts(link: mut<Link>, layout: Layout, contracts: Contracts): void {
    design();
}
