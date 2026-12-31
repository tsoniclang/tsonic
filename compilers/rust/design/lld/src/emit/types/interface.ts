import type { OutputModules } from "../../selection/modules.js";
/** [lld]
 * Owns: The trait of an interface and its impl for each class.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { DeliveryKey } from "@core/storage/key";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import { type Forms } from "./typing.js";

export function trait(
    tree: mut<Tree>,
    forms: Forms,
    id: TypeId,
    deliveries: IdList<DeliveryKey>,
    modules: mut<OutputModules>,
): boolean {
    design();
}
