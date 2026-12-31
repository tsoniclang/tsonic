/** [lld] Carry Plan.styleNames into the selected Mojo options. The shared command alone reads the setting. */
/** [lld]
 * Owns: The command contract for Mojo, including the original mutable assembly.
 * Excludes: Constructing a second assembly or issuing body identities in the target.
 */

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
import { input } from "../reader/bytes";
import { program } from "../reader/tool";
import { describe } from "./describe";

export class Mojo implements Target {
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
    configure(this: mut<Mojo>, own: mut<Fields>, plan: mut<Plan>): void {
        design();
    }

    installed(folder: string, application: boolean): Installed[] {
        design();
    }

    describe(this: mut<Mojo>, question: Question, answer: mut<Answer>): void {
        design();
    }

    /** [lld] Hand the assembly directly to emitMojo. */
    emit(this: mut<Mojo>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void {
        design();
    }

    setup(): string {
        design();
    }
    handbook(): string {
        design();
    }
}
