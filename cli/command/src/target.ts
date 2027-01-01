// What a target gives to the command, and what it gets.
import type { NativeSlots } from "@index";
import type { InputBytes } from "@platform/input";
import type { Assembly } from "@program/rows/program";
import { Answer } from "./project/answer";
import { Output } from "./output/output";
import { Plan } from "./project/plan";
import { Question } from "./project/question";
import { Fields } from "./settings/fields";

export interface Target {
    // The name in `tsonic.json`, for example `js`.
    name(): string;
    // The program and its version, for example `tsonic-js 0.3.0`.
    program(): string;
    // The extension of an ordinary native source import.
    sourceEnding(): string;
    // Null for one native formal per explicit input and none for the result.
    slots(): NativeSlots | null;
    // Bytes in the form that the frontend reads.
    input(content: owned<uint8[]>): InputBytes;
    // Reads the settings of this target, and names functions for callers in the language of the platform.
    configure(this: mut<this>, own: mut<Fields>, plan: mut<Plan>): void;
    // The direct dependencies of the package in a folder.
    installed(folder: string, application: boolean): Installed[];
    describe(this: mut<this>, question: Question, answer: mut<Answer>): void;
    emit(this: mut<this>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void;
    // The commands and settings printed by new and help.
    setup(): string;
    // The handbook folder with the instructions for setting up this platform.
    handbook(): string;
}

// An installed package. `instance` identifies the copy, and `folder` is its place.
export class Installed {
    readonly instance: string;
    readonly folder: string;
    // Every installation link matters to the output check, including other names of this same package.
    paths: string[];

    constructor(instance: owned<string>, folder: owned<string>) {
        this.instance = instance;
        this.folder = folder;
        this.paths = [];
    }
}
