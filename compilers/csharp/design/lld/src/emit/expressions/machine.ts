import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { MachineTarget } from "@core/operations/machine";
import type { Event } from "@program/targets/control/events";

/** [lld] Emit the selected native instruction, safe managed storage operation or runtime call at this exact site. Use the selected orders, acknowledgment and transfer. */
export function emitMachine(
    frame: mut<Frame>,
    source: Source,
    target: MachineTarget,
    values: uint32[],
    event: Event,
): uint32 {
    design();
}
