import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { MachineTarget } from "@core/operations/machine";
import type { mut } from "@platform/core";
import type { List } from "@platform/list";
import type { Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Stored } from "../frame/address.js";

/** [lld] Admit direct list length and single-read pop. Keep a fixed receiver and a pop requiring a separate presence test. */
export function directMachine(source: Source, target: MachineTarget, result: TypeId): boolean {
    design();
}

/** [lld] Read the invocation event from the selected call at use.expression. For exchange and removal omit the displaced value only for a discarded, unsaved result without a native end. */
/** [lld] Storage works on the block value in every position, including both transfer operands. Handle ReplaceValue before carrier dispatch. After both inputs are ready, load the selected place once if its old value is needed. Always install the replacement and leave the displaced owner to its selected consumer. Emit the matching intrinsic, typed array operation or runtime call. Honor width, ordering, failure location and replacement. Diagnose unsupported devices or cross-agent storage at the supplied site. */
export function emitMachine(
    frame: mut<Frame>,
    source: Source,
    target: MachineTarget,
    inputs: List<Stored>,
    use: Use,
): Stored {
    design();
}
