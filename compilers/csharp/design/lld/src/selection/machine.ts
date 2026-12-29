import { design } from "../../design.js";
import { type MachineOp, ListAction, SliceAction } from "@core/operations/machine";
import { MachineMethod, IndexedMethod } from "../tree/operator.js";
import type { Shapes } from "../layout/size.js";
import { type Refusal } from "@program/targets/refusal";

export function indexedMethod(op: ListAction | SliceAction): IndexedMethod {
    design();
}

export function machineMethod(op: MachineOp): MachineMethod {
    design();
}

export function unsupportedWord(shapes: Shapes): Refusal | null {
    design();
}
