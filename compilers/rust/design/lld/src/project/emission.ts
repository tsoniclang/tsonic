/** [lld]
 * Hold the selected source, needs, Rust answers, requirements and written definitions
 * for this output in dependency order. Families borrows the source and both results.
 * Every consumer of a function or arrow reads the same group and the same written body.
 * Admit every closed provider before grouping. Give shared ExternalForms the full set of resolved links. Equivalence uses
 * declaration and overload with equality on native path, substitutions, passing modes, conversions, safety, result and effects.
 * Shared checks equality within each bucket. For links X, Y, Y the two Y uses share one link even when X appeared first.
 * Give the resolved link to the Call answer. Preserve entry and exported ABI identities independently of body sharing.
 */
/** [lld]
 * Finalize the physical end plan together with the selected layout groups before placing modules.
 * Resolve callable demand after foreign adapters and before selecting environment storage or emitting source modules.
 * Request joined loan facts for the selected Rust families and the implementations of their static requirements.
 * Prepare the physical release classifier before the family choices. Supply it to the naming and emission phases through those choices.
 * Keep the complete public type, including anonymous lifetimes, in manifest metadata for variant consumers.
 * Reserve all source fields per record before selecting any escaped spelling.
 * Owns: One output using a single selection and its published program.
 * Propagate the thread implementation module boundary to its parent while retaining safe sibling modules.
 * Rust output policy, by row of HLD part 1. Each phase consumes selected rows.
 * 1–3, 26–28, 52. OutputModules reserves directories before files, in the
 * containing scope. Retain the package instance and physical path separately.
 * Declare each file in its nearest enclosing file, or at the root. Use the
 * emitted boundary decision to keep approved operations outside safe trees.
 * The root owns the approved file and the parent uses its private alias. Parts groups paths by owner and wraps
 * long use groups. A local, shadow or genuine conflict needs qualification or
 * the shortest distinguishing component. No import executes an initializer.
 * 4–8, 45, 49–50. Keep the struct and group inherent routines with the same
 * header. Separate trait implementations. Use fn for free functions, self
 * on methods and new returning a struct literal. A foreign or replacing
 * receiver keeps its required form. Retain initialized parts through failures.
 * Emit const or static without changing initialization or identity. Use array,
 * Vec, slice and the selected shared handle. Keep the selected overload.
 * 9–13, 33–35. Use trait bounds, valid trait objects or closed dispatch.
 * Use the selected alias without altering identity. Match named enum cases,
 * Option or exact scalar values. A stamped proof permits one pattern on its
 * edge, including let-else. Preserve the discriminator, invalidate the view
 * after changes and never add a conversion for an alias.
 * 14–18, 46, 48. Emit the lazy operator, if or Option match with work inside
 * the selected arm. Emit a range only for equivalent bounds, step and overflow.
 * Otherwise keep the test, step and outer transfers in while or loop. Supply
 * arguments in place and use ordered destructuring. Keep a generated binding
 * only for reuse, order, failure, address, lifetime, join, suspension or end.
 * Check a destination once before its right side. Preserve build-mode policy.
 * 19–20, 40–42. Emit Err and match, using ? only across identical cleanup.
 * Drop handles an ordinary end only at the selected point. Keep explicit
 * pending outcomes for finally and failing or waiting ends. Reverse the
 * selected acquisition order, preserve partial moves, abandon results and
 * deliver the last escaping failure. Use Iterator and for when first advance
 * and close agree. Otherwise own the poll state and close children first.
 * 21, 44. Emit the selected residual program. Share generic bodies only after
 * proof of identical representation, passing, dispatch, failure and cleanup
 * with no loss of speed. Separate incompatible instances.
 * 22–23, 36–38. Use references with selected lifetime and mutability or small
 * Copy reads. Move only on the transfer decision. Preserve backing, owned
 * deliveries, value copies, capture rights and the call trait of each closure.
 * 24–25, 43. Join or format once with identical conversions. Run the eager
 * prefix before the future. Keep unstarted owners, cancellation, forbidden
 * waits, scoped threads, guard, join and atomic order in the selected provider.
 * 29–30, 39, 47, 51, 53. Emit exact typed operations and scalar, string and
 * regex values. Keep a suffix only when needed. Use the bound ABI, mappings
 * and supported kernel provider once. Native origins survive. The language
 * supplies no runtime location argument. Compiler sites stay in Program.
 * 31–32. Attach surviving comments and spacing without affecting Rust syntax.
 * Apply the authored naming policy once. Never mask a generated defect.
 * Compute generic groups before reserving names. Keep the selected program and open definitions alive through emission.
 * Reserve step field names according to the layout decision for the recursive descent.
 * Excludes: Reading verification instructions or deciding program behavior.
 * Emit the types module when it owns recursive work queues, even with no other items.
 * Compute the numbered field requirement over all selected applications of each declaration before assigning any word.
 * Resolve all closed providers before grouping. Emit each selected generic bridge once, under its representative name.
 */

import { design } from "../../design.js";
import { type mut, type owned } from "@platform/core";
import { type List } from "@platform/list";
import type { Assembly, Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { type Selected } from "../selection/exports.js";
import type { RustOptions } from "../selection/options.js";
import { RustFile } from "../printer/files.js";
import { RustManifest } from "./manifest.js";

export class RustProject {
    readonly files: List<RustFile>;
    readonly manifest: RustManifest;

    constructor(files: owned<List<RustFile>>, manifest: owned<RustManifest>) {
        design();
    }
}

export class RustEmission {
    readonly project: RustProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<RustProject | null>, diagnostic: Refusal | null) {
        design();
    }
}

export function emitProject(assembly: mut<Assembly>, options: RustOptions): RustEmission {
    design();
}

export function emitSelected(program: Program, options: RustOptions, output: mut<Selected>): RustEmission {
    design();
}
