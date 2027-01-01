/** [lld]
 * Which parameters each body depends on. The target gives what its own forms need: marks by body and
 * position, and the bodies that it cannot write with parameters. This class carries the marks from the
 * callee to its callers until nothing changes, and finds the functions that only the type chooses
 * between: one own parameter, every input a read of that parameter, a closed owned result, no wait.
 * All applications of such a function stay closed, and its callers stay open.
 */
import { design } from "../../../design.js";
import type { PairIndex } from "../../../base/identity/pair-index.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { InstanceId } from "../../../core/storage/key.js";
import type { owned, uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Definitions } from "../definitions.js";
import type { Selection } from "../publication/select.js";

export class Dependence {
    constructor(
        program: Program,
        selected: Selection,
        source: Definitions,
        marks: owned<PairIndex>,
        refused: owned<Uint32Vector>,
    ) {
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
