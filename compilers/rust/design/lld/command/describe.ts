/** [lld]
 * Keep the current folder and key independent of the pending rows while discovery extends the queue.
 * Owns: The Rust backend command for describe.
 * Resolve the installed source file at the command boundary. Inspect a library root via its own Cargo target. Synthesize modules only for application sources.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Answer } from "@command/project/answer";
import { Question } from "@command/project/question";
import { Reader } from "../reader/describe";

export function describe(reader: mut<Reader>, question: Question, answer: mut<Answer>): void {
    design();
}
