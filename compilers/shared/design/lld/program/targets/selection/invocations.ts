/** [lld]
 * A receiver-bound worker satisfies its invocation demand on its own thread. Keep rejection ends in the caller.
 * Owns: Propagate effects over calls, adapters, callbacks and release edges using one supplier graph
 * In the selected executor graph, connect asynchronous work, retained roots and
 * background transfers to the invocation of both checked frame inputs, poll and end.
 * Use ordinary value edges to callers. Leave wake and callback release independent.
 * For an invocation of a function value, choose the executor edge once
 * for propagation and publication. A known local closure invoked through
 * its directCallOnly binding uses the concrete body, including after
 * suspension. Every other value call uses its closed callable type, even
 * with a unique supplier. Keep release and callback obligations separate.
 * For each closed task or sequence type, the release shares the executor demand
 * of its selected producers, including cleanup before the first suspension.
 * Propagate that demand through the owned cleanup parts of containers even
 * without a separate release action. Both advance and cleanup read that node.
 * After the common nodes, give one node to each demanded constant, in demand
 * index order. Without a selection use every constant in program order.
 * Preserve all component, global and operand edges. Translate the original
 * constant numbers in caller queries through that same index. Unknown native
 * work only participates in a use query with at least one admitted seed.
 * Excludes: Choosing a native calling convention
 */

import type { ExternalId } from "../../../core/storage/key.js";
import { design } from "../../../design.js";
import { Id } from "../../../base/identity/id.js";
import { type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { type Requirement } from "../../../core/storage/layout.js";
import { Dispatch, Nodes } from "./dispatch.js";
import { type borrow, type mut, type owned, type uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { DemandIndex } from "../../rows/demand.js";
import { BodyList } from "../../rows/body-list.js";
import { Outside } from "../../types/outside.js";
import type { Program } from "../../rows/program.js";
import { TypeContents } from "../../types/type-contents.js";

export class Reached {
    constructor(marks: owned<Uint32Vector>, nodes: Nodes) {
        design();
    }

    any(): boolean {
        design();
    }

    body(number: uint32): boolean {
        design();
    }
    release(type: TypeId): boolean {
        design();
    }
    value(type: TypeId): boolean {
        design();
    }
    /** [lld] Read the selected external node in this closed reachability graph. */
    external(id: ExternalId): boolean {
        design();
    }
    requirement(id: Id<Requirement>): boolean {
        design();
    }
}

export class CallScope {
    readonly callerDemand: boolean;
    readonly bodies: borrow<BodyList, bodies>;
    readonly parts: borrow<TypeContents, parts>;
    readonly dispatch: borrow<Dispatch, dispatch>;
    readonly outside: borrow<Outside, outside>;

    constructor(bodies: BodyList, parts: TypeContents, dispatch: Dispatch, outside: Outside, callerDemand: boolean) {
        design();
    }
}

type Walks = (program: Program, bodies: BodyList, body: uint32) => Uint32Vector;

export class Invocations {
    constructor(program: Program, scope: CallScope, selected: DemandIndex | null, walks: Walks | null) {
        design();
    }

    /** [lld]
     * Append the numbered instances in callee-first order over the instance
     * edges of this graph. Return the length of the ordered prefix. Append
     * unresolved instances in number order without assuming any cycle is safe.
     */
    inputOrder(instances: uint32, order: mut<Uint32Vector>): uint32 {
        design();
    }

    executorDemand(): Reached {
        design();
    }

    startsTask(): Reached {
        design();
    }

    uses(constants: Uint32Vector, externals: Uint32Vector, selected: DemandIndex | null): Reached {
        design();
    }
}
