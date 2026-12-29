import { design } from "../../../design.js";
import { type MachineTarget, type ListActionKind } from "@core/operations/machine";
import { type Kind } from "@types/domains/domains";
import { type RuntimeFunction } from "../../runtime/catalog.js";

export function arrayKind(kind: Kind): string {
    design();
}

export function sequence(action: ListActionKind, packed: boolean, slice: boolean): RuntimeFunction {
    design();
}

export function instruction(target: MachineTarget, kind: Kind, specialized: boolean): RuntimeFunction {
    design();
}
