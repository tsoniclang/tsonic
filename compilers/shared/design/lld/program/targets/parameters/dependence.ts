/** [lld]
 * Which parameters each body depends on. The target gives what its own forms need: marks by body and
 * position, and the bodies that it cannot write with parameters. This class carries the marks from the
 * callee to its callers until nothing changes, and finds the functions that only the type chooses
 * between: one own parameter, every input a read of that parameter, a closed owned result, no wait.
 * All applications of such a function stay closed, and its callers stay open.
 */
import { design } from "../../../design.js";
import type { ExpressionKind } from "../../../core/bodies/expressions.js";
import type { InstanceId } from "../../../core/storage/key.js";
import type { mut, owned, uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Invocation } from "../control/bodies.js";
import type { Suspension, Use } from "../control/events.js";
import type { Definitions } from "../definitions.js";
import type { Selection } from "../publication/select.js";

/** [lld] What the forms of one target need of each body. The target fills it and hands it over. */
export class Needs {
    constructor(count: uint32) {
        design();
    }
    /** [lld] The body depends on the native form of this argument. True if the mark is new. */
    mark(this: mut<Needs>, body: uint32, position: uint32): boolean {
        design();
    }
    /** [lld] The body cannot be written with its parameters. */
    close(this: mut<Needs>, body: uint32): void {
        design();
    }
    /** [lld] An input cannot be lent through its parameter, so the type cannot choose between the bodies. */
    hide(this: mut<Needs>, body: uint32): void {
        design();
    }
    marked(body: uint32, position: uint32): boolean {
        design();
    }
    refuses(body: uint32): boolean {
        design();
    }
    hides(body: uint32): boolean {
        design();
    }
}

export class Dependence {
    constructor(program: Program, selected: Selection, source: Definitions, needs: owned<Needs>) {
        design();
    }
    /** [lld] The first application of the same declaration, whatever functions its body calls. */
    first(id: InstanceId): InstanceId {
        design();
    }
    at(id: InstanceId, position: uint32): boolean {
        design();
    }
    refused(id: InstanceId): boolean {
        design();
    }
    /** [lld] Whether the body has one text for every argument. */
    none(program: Program, id: InstanceId): boolean {
        design();
    }
    /** [lld] Whether the type chooses between the closed bodies of the function. */
    chosen(first: InstanceId): boolean {
        design();
    }
    /** [lld] Whether an open body asks for that choice. */
    asked(first: InstanceId): boolean {
        design();
    }
}

/** [lld] The application that a call names directly. Null for every other call. */
export function instanceTarget(kind: ExpressionKind<Use, Invocation, Suspension>): InstanceId | null {
    design();
}
