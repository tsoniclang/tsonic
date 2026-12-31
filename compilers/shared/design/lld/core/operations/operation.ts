/** [lld]
 * Owns: the union `Operation` and its row with the origin
 * Excludes: which operation can fail: part 8
 */

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import type { ImplicitlyCopyable, owned } from "../../platform/core.js";
import type { Build } from "./build.js";
import type { Call } from "./call.js";
import type { Compute } from "./compute.js";
import type { Control } from "./control.js";
import type { Origin } from "../storage/origin.js";
import type { Parts } from "./parts.js";
import type { Transfer } from "./transfer.js";

export type Operation = Transfer | Compute | Build | Parts | Call | Control;

export class OperationRow implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly operation: Operation;

    constructor(origin: Origin, operation: owned<Operation>) {
        design();
    }
}

export type OperationId = Id<OperationRow>;
