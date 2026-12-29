/** [lld]
 * Owns: Checks each machine action of a finished body: collection forms, arity and the orders of an atomic call
 * Excludes: Which action an expression selects
 */

import { design } from "../../design.js";
import { Atomic, MachineTarget } from "../../core/operations/machine.js";
import { type Call } from "../../core/operations/call.js";
import type { Body } from "../../core/bodies/body.js";
import type { Program } from "../rows/program.js";

export function validCollection(program: Program, body: Body, op: Call, target: MachineTarget): boolean {
    design();
}

export function validAtomicCall(
    program: Program,
    body: Body,
    op: Call,
    target: MachineTarget,
    atomic: Atomic,
): boolean {
    design();
}
