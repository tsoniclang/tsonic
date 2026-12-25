// What a target gives to the command, and what it gets.
import type { InputBytes } from "@platform/input";
import type { Program } from "@program/rows/program";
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
    // The end of the names of native files, for example `.mjs`.
    ending(): string;
    // Bytes in the form that the frontend reads.
    input(content: owned<uint8[]>): InputBytes;
    // Reads the settings of this target, and names functions for callers in the language of the platform.
    configure(this: mut<this>, own: mut<Fields>, plan: mut<Plan>): void;
    // The direct dependencies of the package in a folder.
    installed(folder: string, application: boolean): Installed[];
    describe(this: mut<this>, question: Question, answer: mut<Answer>): void;
    emit(this: mut<this>, program: Program, plan: Plan, output: mut<Output>): void;
    // The files of the platform. The output folder is relative to the package.
    created(folder: string, library: boolean, output: string): NewFile[];
}

// An installed package. `instance` identifies the copy, and `folder` is its place.
export class Installed {
    readonly instance: string;
    readonly folder: string;

    constructor(instance: string, folder: string) {
        this.instance = instance;
        this.folder = folder;
    }
}

export class NewFile {
    readonly path: string;
    readonly text: string;

    constructor(path: string, text: string) {
        this.path = path;
        this.text = text;
    }
}
