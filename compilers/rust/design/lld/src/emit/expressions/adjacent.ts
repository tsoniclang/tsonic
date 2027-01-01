/** [lld]
 * Owns: Native addresses and overlap of earlier loans with a later operand.
 * Check these before emitting a call input. Never inspect an earlier statement to decide where the input belongs.
 * An earlier changing loan is passed only when no operand of the later value reads the lent place, a place below it, or a local that holds a loan.
 * Use the closed field storage choice. Only layout reads descriptor spelling. Reject an unknown choice before emission.
 * Excludes: The saves themselves, which the shared control program owns, and single values without work, which values/held.ts owns.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { Call } from "@core/bodies/expressions";
import type { uint32 } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { Binding } from "../../tree/binding.js";
import type { Global } from "../../tree/expression.js";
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

/** [lld] Whether the value comes out of work of this operand: it has no place, or its place lies in a result that is saved on the way. */
export function computed(page: Source, use: Use): boolean {
    design();
}

/** [lld] Compare the places and backings of all operands below the input with every loan among the first inputs of the call. */
export function apart(page: Source, call: Call<Use, Invocation>, count: uint32, use: Use): boolean {
    design();
}
