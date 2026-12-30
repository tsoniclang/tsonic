/** [lld]
 * Owns: Ordinary native callback, with the selected Fn bound.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { CallbackExecutor } from "@source/facts";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { borrow, mut } from "@platform/core";
import type { List } from "@platform/list";
import type { ArrowForm } from "../../tree/type.js";
import type { Binding } from "../../tree/binding.js";
import { type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

export class CallbackInput {
    readonly source: Id<Expression>;
    readonly owned: boolean;
    readonly conversions: borrow<List<string>, conversions>;

    readonly executor: CallbackExecutor | null;
    readonly retained: boolean;

    constructor(
        source: Id<Expression>,
        accessor: string | null,
        conversions: List<string>,
        executor: CallbackExecutor | null,
        retained: boolean,
    ) {
        design();
    }
}

/** [lld] Call a callback inside its native closure. accessor names the method of the owner that keeps the function, or null for a function that is only lent. */
export function invokeCallback(
    tree: mut<Tree>,
    local: Id<Binding>,
    ownedValue: boolean,
    args: IdList<Expression>,
    form: ArrowForm,
): Id<Expression> {
    design();
}
