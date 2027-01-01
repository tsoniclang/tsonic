/** [lld]
 * Owns: Callback adapters for the supplied invocation and release obligations.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import type { External } from "@program/rows/boundary";
import { type mut, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Link, Links, Providers } from "./links.js";
import type { ClosureId } from "@core/storage/key";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Invocation, SelectedBody } from "@program/targets/control/bodies";
import type { PairIndex } from "@base/identity/pair-index";
import type { Layout } from "../layout/layout.js";

export const once = "once(direct)";

export function workerContract(row: External, index: uint32): boolean {
    design();
}

/** [lld] For every selected native input, record exact String references from its link and type in Layout. Validate native callback conventions for all selected providers. For a direct native one-shot input, validate each reached call before emitting bodies. Use the actual closure and its selected signature including cleanup, independently of the failure convention of the stored callable type. */
export function callbacks(
    program: Program,
    layout: mut<Layout>,
    providers: Providers,
    rows: List<Link | null>,
    links: Links,
): Refusal | null {
    design();
}

/** [lld] Validate the selected body, its result and each scalar owned capture. */
function direct(layout: Layout, id: ClosureId): boolean {
    design();
}

/** [lld] Match a direct function expression to the unique selected invocation at this argument. Mark only the supplied closure as a Rust one-shot receiver. */
function transfer(
    layout: Layout,
    body: SelectedBody,
    call: Call<Use, Invocation>,
    input: uint32,
    found: mut<PairIndex>,
): boolean {
    design();
}

/** [lld] Account for the receiver in native input numbering. Refuse a missing proof at the original call. */
function checkInputs(
    layout: Layout,
    body: SelectedBody,
    inputs: PairIndex,
    call: Call<Use, Invocation>,
    found: mut<PairIndex>,
): boolean {
    design();
}

/** [lld] Visit selected host calls when a native conversion requires a direct closure. */
function transfers(layout: Layout, inputs: PairIndex, found: mut<PairIndex>): Refusal | null {
    design();
}
