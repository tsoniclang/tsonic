/** [lld]
 * If a pending equation has a directly written class application
 * with more inputs than the missing constructor takes, use its actual
 * spelling to illustrate a partial application with independent holes.
 * Point to the callee. A suggestion never fills a slot.
 * Use the same equality projection as written applications before proposing a missing call input.
 * Owns: The solution of one call: functions that wait, unions and defaults, in their order
 * Excludes: Checking a contextual body
 * Finish ordinary inference first. A tie stays CALL04. In the second choice take useful claim and
 * equality evidence before proposing heads. Iterate only on a newly filled slot or dependency.
 * Confirm all original applications and origin constraints. At CALL06 for see(new Pair<int32,
 * string>()) suggest Pair<_, string> as an explicit argument, never as a selected solution. Build the
 * hint from the actual class and a legal hole placement.
 * When refreshing a direct input, attribute the substitution to the operand
 * which supplied the slot. Use the call only if there is no such operand.
 * For each inferred argument whose bound depends on an observation, retain the direct operand
 * positions at that call. An occurrence in a nested type, a written type argument, or an untested
 * operand cannot take a premise from another operand. The positions describe a use only.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Subject } from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeId, type TypeList } from "../../types/rows/type-rows.js";
import { Question } from "./claims.js";
import { BodyCheck } from "../closures/arrows.js";
import { type BoundPattern, type PartialCall } from "../inputs/callee.js";
import type { Context } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import type { Selected } from "../rows/targets.js";

export class ReadyArrow {
    readonly pattern: TypeId;
    readonly body: BodyCheck;

    constructor(pattern: TypeId, body: owned<BodyCheck>) {
        design();
    }
}

export class Inference {
    readonly call: PartialCall;

    constructor(types: Types, call: PartialCall, inputs: owned<TypeList>) {
        design();
    }

    /** [lld] For a bare formal, retain only premises shared by all the operands for that formal. */
    observe(this: mut<Inference>, types: mut<Types>, position: uint32, operand: Subject): void {
        design();
    }

    input(position: uint32): TypeId {
        design();
    }

    conflict(): NodeId | null {
        design();
    }

    claim(
        this: mut<Inference>,
        context: mut<Context>,
        questions: owned<List<Question>>,
        bounds: List<BoundPattern>,
        node: NodeId,
        reports: mut<Reports>,
    ): boolean | null {
        design();
    }

    refresh(this: mut<Inference>, context: mut<Context>, site: Span, reports: mut<Reports>): boolean {
        design();
    }

    taker(context: Context, pattern: TypeId, literal: NodeId, reports: mut<Reports>): uint32 | null {
        design();
    }

    literal(this: mut<Inference>, slot: uint32 | null, type: TypeId, site: NodeId): boolean {
        design();
    }

    match(
        this: mut<Inference>,
        context: Context,
        pattern: TypeId,
        operand: TypeId | NodeId,
        site: NodeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    ready(
        context: mut<Context>,
        pattern: TypeId,
        arrow: NodeId,
        node: NodeId,
        reports: mut<Reports>,
    ): ReadyArrow | null {
        design();
    }

    give(
        this: mut<Inference>,
        context: Context,
        pattern: TypeId,
        type: TypeId,
        site: NodeId,
        reports: mut<Reports>,
    ): NodeId | null {
        design();
    }

    settle(this: mut<Inference>, context: mut<Context>, reports: mut<Reports>): void {
        design();
    }

    complete(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, reports: mut<Reports>): Selected | null {
        design();
    }
}
