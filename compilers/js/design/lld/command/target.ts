import { design } from "../design.js";
import type { NativeSlots } from "@index";
import type { InputBytes } from "@platform/input";
import type { Assembly } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Answer } from "@command/project/answer";
import { Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { installed } from "@command/package/npm";
import { Installed, Target } from "@command/target";
import { describe } from "./describe";
import { input, program } from "./reader";
import { configure } from "./settings";

export class JavaScript implements Target {
    constructor() {
        design();
    }

    name(): string {
        design();
    }
    program(): string {
        design();
    }
    sourceEnding(): string {
        design();
    }
    slots(): NativeSlots | null {
        design();
    }
    input(content: owned<uint8[]>): InputBytes {
        design();
    }
    configure(this: mut<JavaScript>, own: mut<Fields>, plan: mut<Plan>): void {
        design();
    }

    installed(folder: string, application: boolean): Installed[] {
        design();
    }

    describe(this: mut<JavaScript>, question: Question, answer: mut<Answer>): void {
        design();
    }

    /** [lld] Prepare against the supplied assembly. Use the same checked selection for linking, declarations and emission. */
    emit(this: mut<JavaScript>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void {
        design();
    }

    setup(): string {
        design();
    }
    handbook(): string {
        design();
    }
}
