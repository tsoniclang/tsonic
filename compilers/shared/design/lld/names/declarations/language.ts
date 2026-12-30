/** [lld]
 * Include all five modular operations in lang:arithmetic and lang:all. Preserve the catalog
 * identity under a renamed export. None is an implicit default or a method of operators.
 * Data and work: The text of the source of the language in its parts, its module, and the contract of its functions
 * Excludes: which programs have it
 * Declare the five interfaces once as ordinary library source in the language module alongside the
 * AST signatures. Give this source an explicit canonical operators import. Export the same
 * declarations from lang:capabilities and lang:all through catalogModule. Include the module on a
 * request for either catalog even without AST uses. Restrict AST handling to those overloads. No
 * compiler role, reserved spelling or dependency on a project prelude.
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
