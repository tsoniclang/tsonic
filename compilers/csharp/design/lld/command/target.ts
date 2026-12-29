import { design } from "../design.js";
import type { NativeSlots } from "@index";
import type { InputBytes } from "@platform/input";
import type { Assembly } from "@program/rows/program";
import { content } from "../reader/packages/digest";
import { Output } from "@command/output/output";
import { installed } from "@command/package/npm";
import { setup } from "./setup";
import { Answer } from "@command/project/answer";
import { Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { Installed, Target } from "@command/target";
import { input } from "../reader/bytes";
import { configure } from "./settings";

export class CSharp implements Target {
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
    configure(this: mut<CSharp>, own: mut<Fields>, plan: mut<Plan>): void {
        design();
    }
    installed(folder: string, application: boolean): Installed[] {
        design();
    }
    describe(this: mut<CSharp>, question: Question, answer: mut<Answer>): void {
        design();
    }

    /** [lld] Select once with the original assembly before borrowing its program for emission. */
    emit(this: mut<CSharp>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void {
        design();
    }

    setup(): string {
        design();
    }
    handbook(): string {
        design();
    }
}
