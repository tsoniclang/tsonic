/** [lld]
 * Owns: What the members of a union in a parameter say about those of the argument, and what they leave
 * Excludes: Binding a parameter to what is left
 * Retain stored-union equations as value equations. Derive a numeric literal context only from the
 * projected subject. Never distribute a stored union over a condition.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId, TypeList } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import { Slots, type InputEquation } from "./equations.js";

export class Remainder {
    readonly site: NodeId;
    readonly rest: TypeList;
    slots: Slots | null;
    readonly open: uint32 | null;
    readonly settled: boolean;

    constructor(
        site: NodeId,
        rest: owned<TypeList>,
        slots: owned<Slots | null>,
        open: uint32 | null,
        settled: boolean,
    ) {
        design();
    }
}

export function remainder(context: Context, slots: Slots, equation: InputEquation, reports: mut<Reports>): Remainder {
    design();
}

export function free(
    context: Context,
    slots: Slots,
    pattern: TypeId,
    literal: NodeId,
    reports: mut<Reports>,
): uint32 | null {
    design();
}
