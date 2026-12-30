import { design } from "../../../design.js";
import { type List } from "@platform/list";
import type { Use } from "@program/targets/control/events";
import { type MachineTarget } from "@core/operations/machine";
import type { TypeId } from "@types/rows/type-rows";
import { type mut, type uint32 } from "@platform/core";
import { type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Stored } from "../frame/address.js";
import type { Types } from "@types/formation/formation";

/** [lld] Admit direct list length and single-read pop. Keep a fixed receiver and a pop requiring a separate presence test. */
export function directMachine(source: Source, target: MachineTarget, result: TypeId): boolean {
    design();
}

/** [lld] Read the invocation event from the selected call at use.expression. For exchange and removal omit the displaced value only for a discarded, unsaved result without a native end. */
/** [lld] Storage works on the block value in every position, including both transfer operands. Handle ReplaceValue before carrier dispatch. After both inputs are ready, load the selected place once if its old value is needed. If declaredBy gives a local, declare it with the old value and return its name. A place without a key is the name of a local without a cell. Always install the replacement and leave the displaced owner to its selected consumer. Emit the matching intrinsic, typed array operation or runtime call. Honor width, ordering, failure location and replacement. Diagnose unsupported devices or cross-agent storage at the supplied site. */
export function emitMachine(
    frame: mut<Frame>,
    source: Source,
    target: MachineTarget,
    inputs: List<Stored>,
    use: Use,
): Stored {
    design();
}

/** [lld] The type of the storage that a built-in operation fills with this input, or null. */
export function storedInput(types: Types, target: MachineTarget, index: uint32): TypeId | null {
    design();
}
