import { design } from "../../../design.js";
import type { ExecutorInputs } from "../runtime/executor.js";
import type { MachineUnit } from "../../tree/expression.js";

export function machineCall(
    executor: ExecutorInputs,
    row: MachineUnit,
    args: string[],
    site: string,
    kept: boolean,
): string {
    design();
}
