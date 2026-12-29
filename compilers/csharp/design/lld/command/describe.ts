import { design } from "../design.js";
import { Providers } from "./providers";
import { Answer } from "@command/project/answer";
import { Question } from "@command/project/question";
import { Library } from "../reader/describe";
import { Sources } from "./source";

export class References {
    images: string[];
    modules: Library[];
    providers: Providers;
    sources: Sources;
    constructor() {
        design();
    }

    describe(this: mut<References>, question: Question, answer: mut<Answer>, classLibrary: boolean): void {
        design();
    }
}
