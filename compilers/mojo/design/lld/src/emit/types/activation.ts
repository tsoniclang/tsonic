/** [lld]
 * Owns: Typed step and activation storage.
 * Excludes: Tracing child frames, grant propagation or invoking a second body writer.
 */

import type { Uint32Vector } from "@base/identity/uint32-vector";
import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { mut } from "@platform/core";
import type { Routine } from "../../tree/routine.js";
import type { Home } from "../frame/bindings.js";
import type { List } from "@platform/list";
import type { Reading } from "../frame/source.js";
import type { Run } from "../../tree/run.js";
import type { Parameter } from "../../tree/type.js";
import type { Frame } from "../frame/frame.js";

/** [lld] Declare the closed frame with origin parameters from the selected signature and homes. Emit the same requested fields in declaration and initialization. Implicit executor inputs arrive with step and carry no stored frame origin. Attach the already emitted step and entry wrapper. Use Signature.homes to supply a stored home from its named input. A stored receiver or parameter represents itself when directly retained. Initialize each plain field once in the memberwise initializer, applying its ownership mode. Use the same association for guarded fills after allocation. Do not materialize a second field for an input that is never read directly. Fill guarded inputs before their first consumer. Finish a step only on a reachable root fallthrough or selected terminal transfer. For a fully initialized task use start_task. Guarded input fills that require the stable address precede an explicit first run. Defer the first producer step. */
export function activation(
    link: mut<Link>,
    body: SelectedBody,
    storage: List<Home>,
    fields: Uint32Vector,
    step: Routine,
): void {
    design();
}

/** [lld] Emit the step and its wrapper. Only saved values with a native home occupy fields. A projected alias uses its selected home and needs no extra empty slot. */
export function writeSuspended(reading: Reading, frame: mut<Frame>, inputs: Run<Parameter>): Routine {
    design();
}
