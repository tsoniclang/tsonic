import type { OutputModules } from "../../selection/modules.js";
/** [lld]
 * Give each static member admitting an executor a distinct associated
 * context. Its checked implementation determines whether the input is unit,
 * an executor loan or further projections. Erased interfaces retain one ABI.
 * A bare read-only trait argument is borrowed uniformly, including when
 * the implementing body takes a scalar by value. Copy that scalar in the
 * implementation. Keep the native string slice on both sides.
 * Bind the class parameters of a uniform implementation also for a fixed parameterized contract.
 * Carry each member's predicates onto that implementation.
 * Use the implementation equivalence from layout for both collecting methods and emitting one impl. Bind the class slots only on an open receiver.
 * Refer to the conditional field capability of the selected structural question. Both tests and reads use its checked positive arms.
 * Emit the type and operations of each native union projection together.
 * Declare the family traits with the other native associated items.
 * Emit native associated items for the shared evaluations before writing structural contracts.
 * An inherent generic receiver supplies one implementation per shared receiver family for a closed contract. Bind the owner parameters and require the supplying methods’ predicates. Overload selectors stay distinct.
 * Emit the scalar read trait once. Its owner borrows its own associated type. Text supplies str,
 * other scalars themselves. A lexical operation on a read uses the same referent in the trait,
 * its static implementation and its input.
 * Emit each shared question once in the trait. Keep one method per distinct question even when their source names agree.
 * A free operation is an associated function. Preserve every input in source order, including fixed inputs before the first selector. Repeat Self or the appropriate trait parameter at every checked selector position, independently of which concrete arguments happen to agree.
 * A free scalar operation takes its checked selector as Self. A loan borrows Self. The open signature decides which other inputs and results repeat the selector, never equality between two concrete input types.
 * A witness preserves the checked modes at the trait boundary. Copy an individual read only when the selected native function receives that input by value. Keep the checked failure and executor join on both sides of the trait.
 * Use the declared range for both the trait and its implementations. Only forwarding to the
 * supplied body uses that body's own executor and failure convention.
 * A witness impl names its own inherent method through Self so different specializations cannot compete.
 * Use the solved member effect for the trait declaration and each witness adapter.
 * Static declarations and witnesses use the planned compact input convention and the joined failure of the selected member.
 * Emit the selected static trait once, with its parameters. Each implementation forwards to the actual selected routine and preserves access, result origins, failure and executor. A static trait has no interface cleanup member.
 * Owns: The trait of an interface and its impl for each class.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { DeliveryKey } from "@core/storage/key";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import type { Forms } from "./typing.js";

export function trait(
    tree: mut<Tree>,
    forms: Forms,
    id: TypeId,
    deliveries: IdList<DeliveryKey>,
    modules: mut<OutputModules>,
): boolean {
    design();
}

/** [lld] One trait per compatible witness set and one implementation per distinct receiver and contract application. */
export function staticTraits(tree: mut<Tree>, forms: Forms): boolean {
    design();
}
