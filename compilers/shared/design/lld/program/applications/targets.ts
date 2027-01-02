/** [lld]
 * Owns: Read-only target queries during lowering for a reserved instance
 * Only a stored argument returned by its receiver can supply a stored callback.
 * The checked task.suspend driver constructs the resume function locally.
 * No foreign supplier enters through its registration input.
 * Excludes: Discovery of new instances
 * Use the selected requirement supplier and its closed arguments at the call site. Keep the existing
 * treatment of closed interface values. For a static body use the exact domain to materialize the
 * corresponding text or scalar constant. A type-only argument causes no emitted value.
 */

import type { Quotes } from "../../types/rows/type-rows.js";
import { design } from "../../design.js";
import { CopyTarget, EvaluationTarget, type Target } from "../../core/operations/call.js";
import { type Constant, type ConstantId } from "../../core/storage/constant.js";
import type { DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Targets } from "../../lowering/frame/frame.js";
import { type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type Kind } from "../../types/domains/domains.js";
import { type Input, PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Selected } from "../../typing/rows/targets.js";
import type { Demand } from "./demand.js";

export class ResolvedTargets implements Targets {
    constructor(headers: Headers, demand: Demand) {
        design();
    }

    /** [lld] A symbolic local with a checked open input term uses the same
     * StaticConstant as an explicit read of that number. Project the term at
     * instantiation. Do not introduce a call with no executable callee.
     * Other required inputs and quoted functions keep their evaluation requests. */
    required(node: NodeId, made: boolean): Constant | ConstantId | ModuleConstantId | EvaluationTarget {
        design();
    }

    /** [lld] Lower an ordinary copy directly when its declaration or bounds
     * already guarantee an implicit copy. A checked conversion still needs
     * its own operation. For an unresolved clone retain the request until
     * substitution. A closed use reads the reserved answer. */
    copy(type: TypeId, converting: boolean): InstanceId | CopyTarget | null {
        design();
    }

    resize(list: TypeId): InstanceId | null {
        design();
    }

    call(target: Selected, quotes: Quotes | null): Target {
        design();
    }

    target(target: Selected): InstanceId | ExternalId {
        design();
    }

    delivery(from: TypeId, seen: TypeId): DeliveryId {
        design();
    }
    receiver(node: NodeId): NodeId | null {
        design();
    }
    span(node: NodeId): Span {
        design();
    }

    job(target: Selected, position: uint32): InstanceId | null {
        design();
    }

    access(target: Selected, position: uint32): PassingMode {
        design();
    }

    parameter(target: Selected, position: uint32): TypeId | null {
        design();
    }

    alternativeCount(type: TypeId): uint32 {
        design();
    }
    alternative(type: TypeId, position: uint32): TypeId {
        design();
    }

    resultAccess(target: Selected): PassingMode {
        design();
    }

    primitive(kind: Kind): TypeId {
        design();
    }

    convertsContract(from: TypeId, to: TypeId): boolean {
        design();
    }
    input(type: TypeId, position: uint32): Input {
        design();
    }
    output(type: TypeId): PassingMode {
        design();
    }

    size(extent: TypeId): uint32 {
        design();
    }

    open(type: TypeId): boolean {
        design();
    }
    /** [lld] Classify an owned discarded call result from its declaration alone.
     * True means every admitted result is a task. False means no task.
     * Null requires the closed supplier to choose. Combine disjunctions by
     * union and conjunctions by restriction, including the subject's bounds.
     * Preserve an unknown result for an unresolved application. */
    disposal(type: TypeId): boolean | null {
        design();
    }
    kind(type: TypeId): Kind {
        design();
    }
}

// A stored receiver parameter returned as itself is data from the program.
// A concrete callback in the declaration still comes from the host, even at the same closed type.
export function supplies(headers: Headers, demand: Demand, external: ExternalId): boolean {
    design();
}
