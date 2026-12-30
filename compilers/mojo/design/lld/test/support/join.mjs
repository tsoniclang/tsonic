/** [lld]
 * Owns: Grouping native calls and measuring live blocks at their lifetime boundaries.
 * Excludes: Replaying a failed call or inferring an allowed allocation count from the source.
 */
import { design } from "../../design.js";

/** [lld] Initialise the test boundary counters before the opening count. Group consecutive calls sharing a boundary. Measure each call or group after all cleanup. Apply a twenty second alarm per call. On a nonzero delta, report it and finish the process normally at this boundary. */
function together(rows) {
    design();
}

/** [lld] Run each call once per build. After a nonzero delta continue at the next call in a fresh process. A positive delta with a measured zero at normal process exit has process lifetime. Record it separately. Fail on an unmeasured, negative or nonzero exit balance, a negative call delta, or an abnormal exit. Preserve the last native message and compiler diagnostic separately from the values. */
function runEach(program, rows, refused, lifetime, check) {
    design();
}

/** [lld] Attribute a failed native instantiation only through an explicitly named case. An unattributed failure stops the batch. Compare the ordinary and checked executions and return both the case results and the measured process lifetimes. */
export async function joinedResults(outputs) {
    design();
}
