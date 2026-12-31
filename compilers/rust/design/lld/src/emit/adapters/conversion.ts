/** [lld]
 * Owns: Shared native element, tuple and range conversions.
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
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { type Type } from "../../tree/type.js";
import { Forms } from "../types/typing.js";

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
    constructor(id: TypeId, type: Type, input: boolean, temporary: boolean, close: string | null) {
        design();
    }
}

export function children(text: string, start: uint32): List<string> {
    design();
}

export function convert(
    tree: mut<Tree>,
    forms: Forms,
    value: Id<Expression>,
    text: string,
    side: Side,
): Id<Expression> | null {
    design();
}
