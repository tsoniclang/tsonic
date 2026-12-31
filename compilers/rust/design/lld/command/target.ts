/** [lld]
 * Owns: Delivery of the mutable assembly to the Rust backend.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { installed } from "@command/package/npm";
import type { NativeSlots } from "@index";
import type { InputBytes } from "@platform/input";
import type { Assembly, Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Answer } from "@command/project/answer";
import { Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { Installed, Target } from "@command/target";
import { input } from "../reader/bytes";
import { handbook, setup } from "./project";
import { describe } from "./describe";

type Projection = (program: Program) => string;

export class Rust implements Target {
    constructor(projection: owned<Projection | null>) {
        design();
    }

    name(): string {
        design();
    }
    handbook(): string {
        design();
    }
    setup(): string {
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
    configure(this: mut<Rust>, own: mut<Fields>, plan: mut<Plan>): void {
        design();
    }

    installed(folder: string, application: boolean): Installed[] {
        design();
    }

    describe(this: mut<Rust>, question: Question, answer: mut<Answer>): void {
        design();
    }

    /** [lld] Use the shared plan styleNames once for all selected Rust declarations and their uses. */
    emit(this: mut<Rust>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void {
        design();
    }
}
