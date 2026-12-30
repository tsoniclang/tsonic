/** [lld]
 * Owns: Grouping native calls and measuring live blocks at their lifetime boundaries.
 * Excludes: Replaying a failed call or inferring an allowed allocation count from the source.
 */
import { design } from "../../design.js";

/** [lld] For a joined test module only, issue a setup routine that invokes each distinct real constantplace expression from that module. Keep the module's types, program key and maker. Never manufacture a value or estimate the number of blocks. */
function constantSetup(text, module, name) {
    design();
}

/** [lld] Measure the exit counter of the accessor-only process under the same build and memory check. Both measurements must be present. */
function baseline(program, env, check) {
    design();
}

/** [lld] Initialise the boundary counters and all constantplace accessors of the selected modules before the opening count. With a negative starting position terminate after that setup alone. Group consecutive calls sharing a boundary. Measure each call or group after all cleanup. Apply a twenty second alarm per call. On a nonzero delta, report it and finish the process normally at this boundary. */
function together(rows) {
    design();
}

/** [lld] Run each call once per build. After a nonzero delta continue at the next call in a fresh process. Run a separate baseline with identical accessors in the same executable and no user calls. Record both raw exit counts for each process. Require zero call growth, matching nonnegative exit counts and normal exit. Reject missing measurements. Preserve the last native message and compiler diagnostic separately from the values. */
function runEach(program, rows, refused, lifetime, check) {
    design();
}

/** [lld] Attribute a failed native instantiation only through an explicitly named case. An unattributed failure stops the batch. Compare the ordinary and checked executions and return both the case results and the measured process lifetimes. */
export async function joinedResults(outputs) {
    design();
}
