import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Call } from "@core/bodies/expressions";
import type { Invocation, Forward, Submissions } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";

/** [lld] Use the prepared callee, receiver and inputs. Apply the shared transfer point once after all children succeed. Select each formal callback from its suppliers and distinct call and end executor needs. */
export function handoff(frame: mut<Frame>, source: Source, call: Call<Use, Invocation>, values: uint32[]): void {
    design();
}

/** [lld] Emit the chosen direct, interface, callable, provider or machine call. Distinguish a bound host number, use the actual signature, require readonly members for struct loans or a static in helper, retain ref for writes and keep invocation failure separate. */
export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: uint32[],
    kernel: Forward | Submissions | null,
): uint32 {
    design();
}
