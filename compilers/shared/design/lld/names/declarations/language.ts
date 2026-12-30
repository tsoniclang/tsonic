/** [lld]
 * Include all five modular operations in lang:arithmetic and lang:all. Preserve the catalog
 * identity under a renamed export. None is an implicit default or a method of operators.
 * Data and work: The text of the source of the language in its parts, its module, and the contract of its functions
 * Excludes: which programs have it
 * Declare the five interfaces once in the ordinary source of lang:capabilities, with an explicit
 * import of operators from lang:arithmetic. The lang:all source re-exports these identities.
 * Neither depends on an AST use or a project prelude. Only the AST overloads belong to the
 * private languageModule withdrawn after name resolution if no call needs it.
 */

import { design } from "../../design.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { UnitSource } from "../../source/project.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import type { CoreCatalog } from "./core.js";

export const codeName = "code";
export const astName = "ast";

export function needsAst(files: List<ParsedFile>): boolean {
    design();
}

export function languageModule(position: uint32): UnitSource {
    design();
}

export const defaultImports = "lang:defaults";

export function included(specifier: string, home: string, name: string): boolean {
    design();
}

export function catalogModule(core: CoreCatalog, specifier: string, position: uint32): UnitSource | null {
    design();
}

export function stateLanguage(syntax: mut<Syntax>): void {
    design();
}
