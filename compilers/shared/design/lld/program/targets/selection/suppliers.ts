/** [lld]
 * For storage independence follow an owned callable capture at its creation
 * operation in the same supply graph. Examine each body and creation point once.
 * Every supplier must qualify. A borrowed capture or an unproved nested supplier
 * blocks independence. Other owned captures still require a loan-free type.
 * This proof grants neither permission to call nor permission to retain.
 * Owns: Expose the selected supplies of job inputs from the part 24 graph (section 6)
 * Resolve the selected call's input in the same graph. Read the invoked body from Supplier. Keep the source
 * and separate executor needs for that call and for ending its owned environment.
 * A named function has no environment. An unknown supplier invalidates the whole proof.
 * Check failure of invoking a retained action and ending its owned captures against closed failure facts. Preserve invocation and capture executor demands separately.
 * Excludes: Launching
 */

import type { PairIndex } from "../../../base/identity/pair-index.js";
import { design } from "../../../design.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { Taken } from "../../../core/storage/place.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { ImplicitlyCopyable, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import { type Supplier } from "./jobs.js";
import type { KernelLinks } from "./kernel-links.js";
import type { Facts } from "./facts.js";

export class InputSupplier implements ImplicitlyCopyable {
    readonly supplier: Supplier;
    readonly invocation: uint32;
    readonly callExecutor: boolean;
    readonly endExecutor: boolean;

    /** [lld] Whether ending the owned captures without invoking this action can fail. */
    readonly endFails: boolean;

    constructor(
        supplier: Supplier,
        invocation: uint32,
        callExecutor: boolean,
        endExecutor: boolean,
        endFails: boolean,
    ) {
        design();
    }
}

export class Suppliers {
    /** [lld] Bind fixed kernel suppliers once beside ordinary call suppliers. */
    readonly kernels: KernelLinks;

    constructor(program: Program, selection: Facts) {
        design();
    }

    /** [lld]
     * Return only positive proofs. Index host inputs by (body + 1,
     * position including receiver), fields by (0, Field id). Query the
     * graph for the incoming formal, before any reassignment. Use
     * LoanFlow.terminalField for frozen owned callable class fields and
     * owned callable record fields. Combine all reached writes at each
     * closed field, including writes through an enclosing borrow.
     * A mutable borrow of that field rules out the proof. Withhold it
     * also where an ambiguous projection can modify the field. Do not
     * join unrelated suppliers on the callable signature alone.
     * Exclude any Outside.supplies route to
     * the owner and any missing or unsafe alternative. Track Begin in
     * selected bodies including initializers and generated bodies. An
     * closed class or record without a reached Begin, aggregate constant
     * or outside source cannot introduce a loan. Otherwise require
     * positive evidence at the stores. Withhold the proof for aggregate
     * constants, foreign layouts and unresolved construction paths.
     * Use original closed identities after generic application. A named
     * function is independent. A closure needs every capture owned and
     * its complete stored type free of loans. Unresolved containment,
     * aliasing and mixed supplies retain the previous bounded layout.
     * Discard the working supplier graph after publication.
     */
    independent(program: Program, selection: Facts): PairIndex {
        design();
    }

    carriesJob(body: uint32, slot: SlotId): boolean {
        design();
    }

    resolve(program: Program, selection: Facts, body: uint32, value: Taken): List<Supplier> | null {
        design();
    }

    /** [lld]
     * Return an empty list for proved absence and null for unknown supply.
     * A single unresolved alternative makes the entire input unresolved.
     * Keep operation and capture evidence private to shared.
     */
    input(
        program: Program,
        selection: Facts,
        body: uint32,
        operation: OperationId,
        position: uint32,
    ): List<InputSupplier> | null {
        design();
    }
}
