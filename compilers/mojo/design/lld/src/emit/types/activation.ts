/** [lld]
 * Owns: Typed step and activation storage.
 * Excludes: Tracing child frames, grant propagation or invoking a second body writer.
 */

import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { mut } from "@platform/core";
import type { Routine } from "../../tree/routine.js";
import type { Home } from "../frame/bindings.js";
import type { List } from "@platform/list";

/** [lld] Declare the closed frame with origin parameters from the selected signature and homes. Attach the already emitted step and entry wrapper. Give suspended plain inputs directly to the native memberwise initializer. Fill guarded inputs before their first consumer. Start tasks eagerly and defer the first producer step. */
export function activation(link: mut<Link>, body: SelectedBody, storage: List<Home>, step: Routine): void {
    design();
}
