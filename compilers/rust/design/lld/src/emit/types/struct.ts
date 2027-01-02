/** [lld]
 * Name a read field after its unique bare parameter or else after its declared field.
 * Use one type argument per read field, in storage order.
 * Emit the environment once for the arrow that owns the written body. The other applications
 * share that body and cannot construct separate records. A selected storage-only arrow may still
 * have captures, even if it needs no callable wrapper.
 * Count the projected formal parameters of the selected shape. A record can have more fields than parameters.
 * Store only the required release bounds on a generic end implementation. Keep the declaration and its unrelated methods free of them.
 * Place the static trait declarations with the other selected Rust types.
 * Skip a tagged layout whose definition is supplied by its representative.
 * Derive getter suffixes from the selected field name, omitting the raw identifier prefix inside a longer word.
 * Owns: The struct of a class or a record with its release.
 * Print one struct per representative, with its own parameters on fields.
 * Apply the original field declaration at the struct once the closed storage and lifetime are known.
 * Select missing parameter positions in declaration order and pair them with the same field name used by each constructor.
 * For a native recursive descent attach the concrete child field and its container kind to Drop. Otherwise retain the consuming steps.
 * Select each field and getter spelling and the local Unicode exception before printing.
 * Ask Layout.consumes before writing a hook on an owned receiver by dot. A competing consuming method requires the qualified call with its original borrow.
 * Declare a single struct for all applications of a class. Append its native field arguments.
 * A method needing a concrete machine receiver or end has no influence on that declaration.
 * Declare one native constructor for the entire family. A non-generic native alias retains its selected lifetime arguments.
 * Excludes: Reading verification instructions or deciding program behavior.
 * End calls use the explicit attempt for fallible ends. Adapt an infallible end if its shared definition returns a result.
 * Build one struct and one native Drop or one explicit release per retained hook receiver. Keep the release implementation in the declaration module. Do not discard a distinct receiver when reusing a declaration.
 * Check thread promises for each application independently of the shared declaration.
 * Select each end through the layout's release representative, independently of the unique data declaration.
 * Emit each selected queue step once, including when another receiver supplies its ordinary release.
 * Emit only demanded local end implementations. A native leaf is consumed by value.
 * A fallible view of an infallible end consumes through that end and returns success.
 * Share over a native layout and retain the exact arguments of mixed layouts.
 * A shared consuming end cannot remove the closed step required by a recursive queue.
 * Emit that queue's step alone at the concrete argument list of the visited application.
 * A descent has its own iteration and needs no separate step.
 * Index consuming implementations which bind every argument by layout and operation. A closed supplier cannot occupy the same receiver and operation, even when its local end uses a different operation.
 * For a record of reads use the field storage parameters in place of both ordinary type and lifetime parameters. The applied field types carry the names.
 * Emit a demanded operation for a local enum in the module declaring that enum. Reuse the same implementation and delegation as for a local struct. Retain the single arm dispatch on the original enum end.
 * Emit one typed end per foreign leaf and selected operation. The first declares the shared marker.
 * Group native leaves by operation. Project the marker from the existing binder. The runtime still owns the walk.
 * Use the same cleanup body as the adapters on local types. Explicit ends carry the hook obligations.
 * The enum is shared by a union and its nullable partner. Demand and the explicit action may be on either application.
 * A qualified hook within its own implementation uses CurrentOwner. Multiple inherent implementations can declare the same name.
 */

import type { OutputModules } from "../../selection/modules.js";
import type { mut } from "@platform/core";
import { design } from "../../../design.js";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { OutputStructs } from "../../selection/structs.js";

import { Tree } from "../../tree/tree.js";

export function emitTypes(
    program: Program,
    forms: mut<Layout>,
    structs: OutputStructs,
    modules: mut<OutputModules>,
): Tree | Refusal {
    design();
}

/** [lld] Emit callable declarations after the modules have registered their stored capture variants. */
export function emitArrows(tree: mut<Tree>, program: Program, forms: Layout, structs: OutputStructs): Refusal | null {
    design();
}
