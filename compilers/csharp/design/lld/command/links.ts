import { design } from "../design.js";
import type { SourceType } from "@command/project/question";
import { Answer } from "@command/project/answer";
import { Library } from "../reader/describe";

export function publish(modules: Library[], pointer: SourceType, answer: mut<Answer>): void {
    design();
}
