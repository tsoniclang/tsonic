import { Answer } from "@command/project/answer";
import { Question } from "@command/project/question";
import { unsupported } from "@program/targets/refusal";

export function describe(question: Question, answer: mut<Answer>): void {
    if (question.uses.count === 0) return;
    const diagnostic = unsupported("CSHARP", "reading assembly metadata for " + question.uses[0].specifier, null);
    answer.refuse(diagnostic.code, diagnostic.message);
}
