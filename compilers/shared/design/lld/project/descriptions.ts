/** [lld]
 * Pass the item position within the file run, offset by the start of that run, to register its local name.
 * Owns: the form of an answer, the text of a module, the place of each id
 * The name supplied for a type is its export. Its head declares a legal
 * local identifier used inside the description, including in members.
 * Excludes: meaning of a fact
 */

import { design } from "../design.js";
import { IdList } from "../base/identity/list.js";
import type { Problems } from "../diagnostics/admission.js";
import { InputIssue } from "../diagnostics/input.js";
import type { Reports } from "../diagnostics/reports.js";
import { type mut } from "../platform/core.js";
import type { Catalog } from "../source/catalog.js";
import { Items } from "../source/items.js";
import { ModuleKey } from "../source/project.js";
import type { Syntax } from "../syntax/tree/tree.js";
import type { ProjectInput } from "./input-data.js";

export function admitDescriptions(
    input: ProjectInput,
    catalog: mut<Catalog>,
    described: mut<IdList<ModuleKey>>,
    problems: mut<Problems>,
    reports: mut<Reports>,
): Items {
    design();
}

export function placeItems(input: ProjectInput, syntax: mut<Syntax>): InputIssue | null {
    design();
}
