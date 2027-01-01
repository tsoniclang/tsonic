/** [lld]
 * Owns: Shared native element, tuple and range conversions.
 * Descend into a container using the actual element type of the selected ABI. Preserve the address of an optional loan through conversion.
 * Project returned shared loans of boxed interface slots onto their borrowed object.
 * Read a shared result by value only for a bitwise value with no address in its read ABI.
 * Supply the marker when building a generic value from a boundary representation.
 * Get the primary word of each synthetic role from shared.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { CallbackExecutor } from "@source/facts";
import type { Id } from "@base/identity/id";
import { type List } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { type Type } from "../../tree/type.js";
import { Forms } from "../types/typing.js";

/** [lld] A temporary native optional owner needs independently owned string bytes. A callback reading that optional borrows with as_deref. */
export function optionalLoan(tree: Tree, type: Type): boolean {
    design();
}

export class Side implements ImplicitlyCopyable {
    requiredAddress: boolean;
    retained: boolean;
    executor: CallbackExecutor | null;
    readonly id: TypeId;
    readonly type: Type;
    readonly input: boolean;
    readonly temporary: boolean;
    readonly close: string | null;
    constructor(id: TypeId, type: Type, input: boolean, temporary: boolean, close: owned<string | null>) {
        design();
    }
}

export function children(text: string, start: uint32): List<string> {
    design();
}

/** [lld] Move a compatible string owner unchanged. A foreign borrowed result converted to a value owns its bytes. Take Cow into its owner once. */
export function convert(
    tree: mut<Tree>,
    forms: Forms,
    value: Id<Expression>,
    text: string,
    side: Side,
): Id<Expression> | null {
    design();
}
