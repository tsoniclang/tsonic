/** [lld]
 * Owns: Callback adapters for the supplied invocation and release obligations.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import type { Invocation } from "@program/targets/control/bodies";
import type { Links, Providers } from "./links.js";
import { design } from "../../design.js";
import type { External } from "@program/rows/boundary";
import { type mut, type uint32 } from "@platform/core";
import { Refusal } from "@program/targets/refusal";

export const once = "once(direct)";

export function workerContract(row: External, index: uint32): boolean {
    design();
}

/** [lld] At the native call use suppliers[input] once. Select invocation and end adapters independently. Never infer a supplier from a prior assignment. */
export function callbacks(call: Invocation, input: uint32, providers: Providers, links: mut<Links>): Refusal | null {
    design();
}
