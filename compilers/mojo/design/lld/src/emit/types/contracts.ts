/** [lld] Declare each associated type with its native capabilities. Project the original contract member signature into Self, and the witness into the associated definitions of the conforming struct. A pair of interfaces can share an identical associated definition. */
import type { Layout } from "../../layout/layout.js";
import type { Contracts } from "../../layout/contracts.js";
/** [lld] Each surviving projection declares a trait in the common module. Use the declared parameter names, receiver, input modes, result and range contract. Read the exact error and continuation at the published call site. Preserve a total direct call. */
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
