import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { ExternalKey } from "@core/storage/key";
import { type borrow, type mut, type origins, type owned, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Assembly, Program } from "@program/rows/program";
import { type Choice, type Selection, type SelectionIssue } from "@program/targets/publication/select";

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

/** [lld] Run select once for the requested entries. Keep the published selection and borrow assembly.program only on success. */
export function prepare(
    assembly: mut<Assembly>,
    choices: JavaScriptChoices,
): origins<JavaScriptRequest | SelectionIssue, assembly> {
    design();
}
