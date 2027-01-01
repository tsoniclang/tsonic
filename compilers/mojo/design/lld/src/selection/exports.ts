/** [lld] Rules 36, 38, 40 and 78. Only a TypeRow whose demand reason is Type marks a definition and can request its native provider. A more specific use does not consume a later Type row. Supply this single bit set to module selection and storage layout. */
import { Spelling } from "./spelling.js";
/** [lld]
 * Owns: Entry selection and stable ordering of reached declarations.
 * Excludes: Selecting additional bodies or building a new demand index.
 */

import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { ExternalKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import type { borrow, mut } from "@platform/core";
import type { List } from "@platform/list";
import type { Assembly, Program } from "@program/rows/program";
import type { Choice, Selection, SelectionIssue } from "@program/targets/publication/select";
import type { ModuleKey } from "@source/project";
import type { Refusal } from "@program/targets/refusal";

/** [lld] Invoke shared select on the original assembly. Preserve a located issue, including the related site. */
export function selectExports(assembly: mut<Assembly>, entries: List<Choice>): Selection | SelectionIssue {
    design();
}

export class OutputOrder {
    readonly spelling: Spelling;
    readonly selection: borrow<Selection, selection>;
    readonly constants: Uint32Vector;
    readonly types: Uint32Vector;
    readonly bodies: Uint32Vector;
    readonly homes: IdList<ModuleKey>;
    readonly externals: IdList<ExternalKey>;
    readonly origins: List<Origin>;
    readonly providers: Uint32Vector;

    constructor(program: Program, selection: Selection, styleNames: boolean) {
        design();
    }
}

/** [lld] Translate a selected export issue using a choice index only for lookup failures. */
export function exportIssue(program: Program, entries: List<Choice>, result: SelectionIssue): Refusal {
    design();
}
