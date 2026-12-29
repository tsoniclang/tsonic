import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Cast, TypeTest } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Use the closed tag, null test or proven discriminant without boxing. */
export function test(frame: mut<Frame>, source: Source, node: TypeTest<Use>, value: uint32): uint32 {
    design();
}

/** [lld] Construct only the chosen arm and preserve the selected backing and payload. */
export function widenValue(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32): uint32 {
    design();
}
