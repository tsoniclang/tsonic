/** [lld]
 * Owns: The Rust backend command for describe.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Answer } from "@command/project/answer";
import { Question } from "@command/project/question";
import { Reader } from "../reader/describe";

export function describe(reader: mut<Reader>, question: Question, answer: mut<Answer>): void {
    design();
}
