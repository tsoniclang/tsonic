import { design } from "../design.js";
import { ObjectValue } from "@command/package/metadata";

export class DocInput {
    readonly name: string;
    readonly type: string;
    readonly path: string;
    readonly convention: string;
    readonly passing: string;
    readonly given: boolean;

    positional(): boolean {
        design();
    }

    constructor(row: ObjectValue) {
        design();
    }
}

export class DocParameter {
    readonly name: string;
    readonly bound: string;
    readonly inferred: boolean;
    readonly given: boolean;
    readonly callback: string;
    readonly path: string;

    constructor(row: ObjectValue, callbacks: Set<string>) {
        design();
    }
}

export class DocFunction {
    readonly position: uint32;
    readonly name: string;
    readonly signature: string;
    readonly inputs: DocInput[];
    readonly parameters: DocParameter[];
    readonly result: string;
    readonly resultPath: string;
    readonly raises: boolean;
    readonly waits: boolean;
    readonly fixed: boolean;
    readonly text: string;

    constructor(name: string, row: ObjectValue, callbacks: Set<string>, position: uint32) {
        design();
    }
}

export class DocField {
    readonly name: string;
    readonly type: string;
    constructor(row: ObjectValue) {
        design();
    }
}

export class DocStruct {
    readonly name: string;
    readonly parameters: DocParameter[];
    readonly traits: string[];
    readonly movable: boolean;
    readonly implicitCopy: boolean;
    readonly identifiable: boolean;
    readonly deinitable: boolean;
    readonly fields: DocField[];
    readonly functions: DocFunction[];

    constructor(row: ObjectValue, callbacks: Set<string>) {
        design();
    }
}

export class DocModule {
    readonly path: string;
    readonly declared: string;
    readonly tokens: Map<string, string>;
    readonly functions: DocFunction[];
    readonly structs: DocStruct[];

    constructor(path: string, row: ObjectValue, callbacks: Set<string>, source: string) {
        design();
    }
}

function traits(row: ObjectValue, folder: string, callbacks: mut<Set<string>>): void {
    design();
}

export class SourceDocuments {
    constructor(folder: string, beside: string) {
        design();
    }

    source(
        this: mut<SourceDocuments>,
        path: string,
        module: string,
        names: string[],
        inputs: mut<string[]>,
    ): DocModule[] {
        design();
    }
}

export function documentOf(folder: string, path: string): DocModule[] {
    design();
}
