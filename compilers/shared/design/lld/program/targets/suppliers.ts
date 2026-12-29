/** [lld]
 * Owns: Expose the selected supplies of job inputs from the part 24 graph (section 6)
 * Resolve the selected call's input in the same graph. Keep the source, invoked body
 * and separate executor needs for that call and for ending its owned environment.
 * A named function has no environment. An unknown supplier invalidates the whole proof.
 * Excludes: Launching
 */

import { design } from "../../design.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { Program } from "../rows/program.js";
import { type Supplier } from "./selection/jobs.js";
import type { Selection } from "./selection/selection.js";

export { Supplier } from "./selection/jobs.js";

export class InputSupplier implements ImplicitlyCopyable {
    readonly supplier: Supplier;
    readonly invocation: uint32;
    readonly callExecutor: boolean;
    readonly endExecutor: boolean;

    constructor(supplier: Supplier, invocation: uint32, callExecutor: boolean, endExecutor: boolean) {
        design();
    }
}

export class Suppliers {
    constructor(program: Program, selection: Selection) {
        design();
    }

    carriesJob(body: uint32, slot: SlotId): boolean {
        design();
    }

    resolve(program: Program, selection: Selection, body: uint32, value: Taken): List<Supplier> | null {
        design();
    }

    input(
        program: Program,
        selection: Selection,
        body: uint32,
        operation: OperationId,
        position: uint32,
    ): List<InputSupplier> | null {
        design();
    }
}
