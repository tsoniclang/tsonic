import { design } from "../../../design.js";
import { type MachineTarget } from "@core/operations/machine";
import { type Kind } from "@types/domains/domains";
import { type RuntimeFunction } from "../../runtime/catalog.js";

export function arrayKind(kind: Kind): string {
    design();
}

export function instruction(target: MachineTarget, kind: Kind, specialized: boolean): RuntimeFunction {
    design();
}
