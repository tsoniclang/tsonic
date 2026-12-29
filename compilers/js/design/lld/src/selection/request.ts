import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { ExternalKey } from "@core/storage/key";
import { type borrow, type ImplicitlyCopyable, type mut, type origins, type owned, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { type Choice, type Selection } from "@program/targets/selection/selection";

export class JavaScriptChoices {
    rows: List<Choice>;

    constructor() {
        design();
    }

    name(this: mut<JavaScriptChoices>, root: uint32, name: string): void {
        design();
    }

    entry(this: mut<JavaScriptChoices>, position: uint32): void {
        design();
    }
}

export class JavaScriptRequest {
    readonly program: borrow<Program, program>;
    readonly selection: Selection;
    externals: IdList<ExternalKey>;
    providerUses: Uint32Vector;
    bodies: Uint32Vector;
    linkedInstances: Uint32Vector;
    linkedConstants: Uint32Vector;

    constructor(program: Program, selection: owned<Selection>) {
        design();
    }
}

export class PreparationIssue implements ImplicitlyCopyable {
    readonly position: uint32 | null;
    readonly reason: string;
    constructor(position: uint32 | null, reason: string) {
        design();
    }
}

export function prepare(
    program: Program,
    choices: JavaScriptChoices,
): origins<JavaScriptRequest | PreparationIssue, program> {
    design();
}
