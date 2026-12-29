/** [lld]
 * Owns: the candidates that a `*` passes on, with the restriction to types, and LINK11
 * Excludes: what a name means, and whether two of them are the same. Both are in `names/modules/links`
 */

import { design } from "../../design.js";
import { TextIndex } from "../../base/text/text-index.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import { type Closure } from "../bindings/closure.js";

export function explicitExports(file: ParsedFile): TextIndex {
    design();
}

export function passNames(files: mut<List<ParsedFile>>, closure: mut<Closure>, reports: mut<Reports>): boolean {
    design();
}
