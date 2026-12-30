import type { Invoke } from "../../tree/expression.js";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Call } from "@core/bodies/expressions";
import type { Invocation, Forward, Submissions } from "@program/targets/control/bodies";
import type { Event, Use, Suspension } from "@program/targets/control/events";

/** [lld] Use the prepared callee, receiver and inputs. Apply the shared transfer point once after all children succeed. Select each formal callback from its suppliers and distinct call and end executor needs. For Call.bounds use the already evaluated list and position of the insertion. Read the bound policy and the selected measurement. Check the inclusive end position before transfer and leave all preparations with the caller on failure. Omit the comparison for proven or disabled test-only checks. */
export function handoff(frame: mut<Frame>, source: Source, call: Call<Use, Invocation>, values: uint32[]): void {
    design();
}

/** [lld] Take requiresExecutor from the invocation. Only a directCallOnly binding reserved as a lexical function captures it instead of passing it. Emit the chosen direct, interface, callable, provider or machine call. Distinguish a bound host number, use the actual signature, require readonly members for struct loans or a static in helper, retain ref for writes and keep invocation failure separate. For a read union result use the same UnionLoan as the callee before creating a protected or saved home. Protect only the invocation itself. On success finishValue executes the projected invoke completion before the parent observation. A UnionLoan return is a descriptor passed by value, including when a local fault handler requires a temporary. Never bind a ref to its call expression. An interior-mutable formal takes ref even when lending its argument requires no separate backing. External results use the native result representation. Preserve an address result when storing the loan and select its Value for a direct use after successful completion. Use the same return convention as the selected function. A kept loan is a descriptor value during protection and completion. Return it whole to a saved or retained consumer and project Value for a plain read. */
export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: uint32[],
    kernel: Forward | Submissions | null,
): uint32 {
    design();
}

/** [lld] At every invoke event follow replacement, independently of invocation.fails. Supply ContentCall for an effective range end. Respect the direct failed entry separately. Only a nonempty unprotected cleanup needs a local catch and bare rethrow. Evaluate the result inside that protection, after handoff. Emit the supplied range replacement in its active group. Keep the prepared operation single and separate the direct failure path from a removed item’s end failure. Record signalReplacement at its own group, independently of signalFailed, including a range with no residual work. Use the same operation boundary for a failing Observe, a pending wait and a request. Only the selected event may protect that evaluation. Leave earlier operands and successful handoff outside its catch. For a native await attach closePaused at the same operation. Use one protected evaluation even with both handlers. An empty failed block requires no Fault catch. A suspension names its own event and supplies the single outstanding child in each context. Ordinary operations have no such child. Record native propagation and impossible failures at the call or suspension. Explicit local work remains with the fault handler. */
export function protectedValue(
    frame: mut<Frame>,
    source: Source,
    operation: Event | Suspension,
    call: uint32,
    reference: string,
): uint32 {
    design();
}

/** [lld] A directCallOnly binding can have a lexical routine or a moved environment. For a known closure with that binding call the selected routine directly, passing the evaluated Binding when it carries captures. This preserves Invocation.requiresExecutor even when other functions of the same signature need a different executor. Otherwise use the value table with the evaluated callee. */
function bindCallable(
    frame: Frame,
    source: Source,
    call: Call<Use, Invocation>,
    code: mut<Invoke>,
    argument: uint32,
): void {
    design();
}
