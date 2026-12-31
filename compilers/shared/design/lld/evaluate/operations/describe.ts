/** [lld]
 * Owns: the objects of a node, from a type or from rows
 * Must not: decide what is permitted
 * Describe a Refinement as RefinedType using a reference to its base.
 * Use the original TypeId for the node and for TypeReference equality.
 * Reading its description never applies the predicate or constructs a
 * sample. Follow base lazily as for any other reference.
 */

import { design } from "../../design.js";
import type { Quoted } from "../../core/operations/build.js";
import { type mut } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Account } from "../state/account.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { Cell, type Value } from "../state/value.js";

export function referenced(machine: Machine, value: Value | null): TypeId {
    design();
}

export function describe(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    result: TypeId,
    subject: TypeId,
): Cell | null {
    design();
}

export function quote(machine: mut<Machine>, source: Source, account: mut<Account>, operation: Quoted): Cell | null {
    design();
}
