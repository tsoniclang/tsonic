import type { OutputModules } from "../../selection/modules.js";
/** [lld]
 * A witness impl names its own inherent method through Self so different specializations cannot compete.
 * Use the solved member effect for the trait declaration and each witness adapter.
 * Static declarations and witnesses use the planned compact input convention and the joined failure of the selected member.
 * Emit the selected static trait once, with its parameters. Each implementation forwards to the actual selected routine and preserves access, result origins, failure and executor. A static trait has no interface cleanup member.
 * Owns: The trait of an interface and its impl for each class.
 * A chosen free function has one static trait with a read receiver and remaining reads of Self. Keep the actual result, executor and failure shape. Forward reads by value for scalar inputs.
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

/** [lld] One trait per compatible witness set and one implementation per distinct receiver and contract application. */
export function staticTraits(tree: mut<Tree>, forms: Forms): boolean {
    design();
}
