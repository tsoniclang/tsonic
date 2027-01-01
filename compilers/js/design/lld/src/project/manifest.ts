import { design } from "../../design.js";
import type { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { type ImplicitlyCopyable, type owned } from "@platform/core";
import type { Selection } from "@program/targets/publication/select";
import type { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import { type TakeBack } from "../selection/entries.js";
import type { FunctionLinks } from "../selection/library.js";
import type { Links } from "../selection/links.js";

export class JavaScriptExport {
    readonly module: string;
    readonly types: string | null;
    readonly name: string;
    readonly parameters: List<string>;
    readonly result: string;
    takeBack: List<TakeBack>;

    constructor(module: string, types: string | null, name: string, parameters: owned<List<string>>, result: string) {
        design();
    }
}

export class JavaScriptBinding implements ImplicitlyCopyable {
    readonly id: string;
    readonly name: string;
    readonly specifier: string;

    constructor(id: string, name: string, specifier: string) {
        design();
    }
}

/** [lld] Use Facts.entries, the selected signature and actual JS passing convention for each public entry. */
export function exportRows(
    program: Program,
    layout: Layout,
    links: Links,
    selection: Selection,
): List<JavaScriptExport> | Refusal {
    design();
}

export function bindingRows(
    program: Program,
    used: IdList<ExternalKey>,
    links: FunctionLinks,
): List<JavaScriptBinding> {
    design();
}
