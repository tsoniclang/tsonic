import type { Id } from "../../base/identity/id.js";
import { type ImplicitlyCopyable, move, type owned } from "../../platform/core.js";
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
        this.origin = origin;
        this.operation = move(operation);
    }
}

export type OperationId = Id<OperationRow>;
