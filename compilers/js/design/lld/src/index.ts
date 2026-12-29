import { design } from "../design.js";
import { type float64, type ImplicitlyCopyable, type mut, type origins, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { NativeSlots } from "@source/facts";
import type { SelectionIssue } from "@program/targets/selection/selection";
import { JavaScriptChoices, type JavaScriptRequest } from "./selection/request.js";
import { plain } from "./layout/model/shape.js";
import { type JavaScriptEmission } from "./project/emission.js";
import { JavaScriptOptions } from "./selection/options.js";

export function javaScriptSlots(): NativeSlots {
    design();
}

export function createOptions(worker: boolean): JavaScriptOptions {
    design();
}

export function createChoices(): JavaScriptChoices {
    design();
}

export function selectName(choices: mut<JavaScriptChoices>, root: uint32, name: string): void {
    design();
}

export function selectEntry(choices: mut<JavaScriptChoices>, entry: uint32): void {
    design();
}

export class JavaScriptPreparation {
    readonly request: origins<JavaScriptRequest | null, program>;
    readonly issue: SelectionIssue | null;

    constructor(program: Program, choices: JavaScriptChoices) {
        design();
    }
}

export function prepareJavaScript(
    program: Program,
    choices: JavaScriptChoices,
): origins<JavaScriptPreparation, program> {
    design();
}

export class ExternalSite implements ImplicitlyCopyable {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    readonly declaringClass: string | null;
    readonly constructs: boolean;
    readonly method: boolean;
    readonly plain: boolean;
    readonly locations: boolean;
    readonly arity: uint32;
    readonly runtime: string | null;
    readonly foreign: boolean;

    constructor(program: Program, external: External) {
        design();
    }
}

export function externals(request: JavaScriptRequest): List<ExternalSite> {
    design();
}

export function linkFunction(
    options: mut<JavaScriptOptions>,
    id: string,
    form: string,
    specifier: string,
    access: string,
    name: string,
): void {
    design();
}

export function linkStatic(options: mut<JavaScriptOptions>, name: string): void {
    design();
}

export function linkValue(options: mut<JavaScriptOptions>, name: string, parts: uint32): void {
    design();
}

export function linkObject(options: mut<JavaScriptOptions>, id: string): void {
    design();
}

export function linkField(options: mut<JavaScriptOptions>, name: string, optional: boolean): void {
    design();
}

export function linkText(options: mut<JavaScriptOptions>, name: string, value: string): void {
    design();
}
export function linkTruth(options: mut<JavaScriptOptions>, name: string, value: boolean): void {
    design();
}
export function linkNothing(options: mut<JavaScriptOptions>, name: string): void {
    design();
}
export function linkNumber(options: mut<JavaScriptOptions>, name: string, value: float64): void {
    design();
}

export function emitJavaScript(request: JavaScriptRequest, options: JavaScriptOptions): JavaScriptEmission {
    design();
}
