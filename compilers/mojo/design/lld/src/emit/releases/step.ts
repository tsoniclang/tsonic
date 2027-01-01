import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { Link } from "../frame/link.js";

/** [lld] Emit one thin step per selected payload, using its actual loan parameters.
 * Only a hook whose receiver writes through a loan requires mutable change parameters on
 * the step. Bind its general parameters to the named, checked HookOrigin values at enqueue.
 * A type-only reference may skip the proof. The other binders preserve their input types.
 * A type witness binds the origins for a stored field or container element at enqueue.
 * A step that does not need the executor accepts the entry's executor type generically.
 * Keep addresses stable until the one stack has run to completion, including failures.
 * The compile-time step number names the routine only. Direct releases stay direct. */
export function writeSteps(link: mut<Link>): void {
    design();
}
