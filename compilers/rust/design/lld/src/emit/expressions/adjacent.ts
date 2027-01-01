/** [lld]
 * Inline a single adjacent evaluated call at its first use, including a shared receiver. Visit inputs from the last to the first so a saved earlier argument cannot cross a later effect. Stop at an earlier move, a joint grant or an observable release.
 * A conditional home with no end or surviving loan may transfer an adjacent call. Retain any home that lends into the enclosing choice.
 * Consult the final family storage proof when eliminating a saved operand. A stored loan in any application rules out the substitution.
 * Shared saves an operand whose order against the following operands matters. An unsaved operand or the last save before its consumer can stand in the expression.
 * An earlier changing loan is passed only when no operand of the later value reads the lent place, a place below it, or a local that holds a loan.
 * Owns: Results of calls that stay in the operand that uses them, and the order rule for the inputs before them.
 * Excludes: The saves themselves, which the shared control program owns, and single values without work, which values/held.ts owns.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { mut, uint32 } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { Binding } from "../../tree/binding.js";
import type { Expression, Global } from "../../tree/expression.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] The local or constant below a plain Rust place. Null for a value that runs work. */
export function directBase(frame: Frame, value: ExpressionId, changing: boolean): Id<Binding> | Global | null {
    design();
}

/** [lld] Whether the use is a changing loan of an element at a constant position. Its selection has no effect, so the call itself can form it. */
export function constantElement(page: Source, use: Use): boolean {
    design();
}

/** [lld] The common number of the loans that one call receives together, or null. */
export function jointGrant(page: Source, use: Use): uint32 | null {
    design();
}

/** [lld] The number of leading inputs that Rust may evaluate before a value that returns into the call. */
export function transferablePrefix(
    frame: Frame,
    page: Source,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
): uint32 {
    design();
}

/** [lld] Whether the value comes out of work of this operand: it has no place, or its place lies in a result that is saved on the way. */
export function computed(page: Source, use: Use): boolean {
    design();
}

/** [lld] Compare the places and backings of all operands below the input with every loan among the first inputs of the call. */
export function apart(page: Source, call: Call<Use, Invocation>, count: uint32, use: Use): boolean {
    design();
}

/** [lld] Return the saved result of a call to the test or comparison that inspects it. A result with an end of its own keeps its home. */
export function inspected(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] The owner of a field that one read takes out. Return a saved owner or a saved loan where the value keeps nothing of it. */
export function fieldOwner(frame: mut<Frame>, page: Source, use: Use, base: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Eliminate a single adjacent home for a nonescaping operand with the same native representation. A call, address or copy retains its original effects. */
export function adjacentInput(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    value: ExpressionId,
    lends: boolean,
): ExpressionId {
    design();
}
