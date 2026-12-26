import { handbook } from "./project";
import { Answer } from "@command/project/answer";
import { Question } from "@command/project/question";
import { mismatch } from "../libraries/cargo";

export function describe(question: Question, answer: mut<Answer>): void {
    const reason = mismatch(question.folder);
    if (reason !== null) return answer.refuse("RUST_VERSION", reason + "\n" + handbook);
    if (question.uses.count !== 0) {
        answer.refuse("RUST_UNSUPPORTED", `The Rust target cannot yet read the crate for ${question.uses[0].specifier}.`);
    }
}
