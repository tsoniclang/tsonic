/** [lld] Prove a single ordered suffix family for one lexical cleanup after storage selection. */
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { owned } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Cleanup, GeneralRef, Ordered } from "./cleanup.js";
import type { Guard } from "./events.js";

/** [lld]
 * Local step numbers are private to projection. Zero means no start or
 * failure. Entries may share their ends without sharing the pending transfer.
 */
export class Order {
    /** [lld] One plus the ordered index for each admissible original start. */
    readonly starts: Uint32Vector;
    /** [lld] Representative end action at each ordered index. */
    readonly ends: Uint32Vector;
    /** [lld] One optional entry snapshot test per ordered end. */
    readonly conditions: List<Guard | null>;
    /** [lld] One plus the last fallible action of each actual suffix. */
    readonly failures: Uint32Vector;
    /** [lld] Residual entry after that failure, indexed by the actual start. */
    readonly onward: Uint32Vector;

    constructor(
        starts: owned<Uint32Vector>,
        ends: owned<Uint32Vector>,
        conditions: owned<List<Guard | null>>,
        failures: owned<Uint32Vector>,
        onward: owned<Uint32Vector>,
    ) {
        design();
    }
}

/** [lld]
 * Walk successors before predecessors. A length determines exactly one
 * remaining sequence of ends, sites, guards and changes. Compare typed
 * locations including selectors and ownership. Compare EndValue.mayWait
 * even when both paths end the same location. Guarded arms must rejoin.
 * A failure that continues through more ends must preserve that suffix,
 * context and residual. Otherwise retain the general plan. Keep the actual
 * last failure and onward entry per start, including duplicate suffixes.
 * Prove shape before comparing a failure's remaining work. An equal
 * suffix through a different step must agree on later failures too.
 * Use cleanup.compatible and cleanup.sameResidual for the exact
 * waits and destinations, including the finalizer entry.
 * A terminal empty crossing in the same scope can deliver directly.
 */
export function commonOrder(all: Cleanup, ref: GeneralRef, retained: Uint32Vector): Order | null {
    design();
}

/** [lld] Match the sites, guards, active points, changes, end work and failure of every ordered duty. */
export function sameOrdered(a: Ordered, b: Ordered): boolean {
    design();
}
