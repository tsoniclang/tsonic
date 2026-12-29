/** [lld]
 * Owns: which imports of a file for all targets a header uses
 * Excludes: resolving a name
 */

import { design } from "../../design.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { ModuleList } from "../../syntax/nodes/declaration.js";
import type { ParsedFile } from "../../syntax/events/file.js";

export function nameAt(file: ParsedFile, node: uint32): string {
    design();
}

export class ModuleValues {
    constructor(file: ParsedFile) {
        design();
    }

    unbound(word: uint32): boolean {
        design();
    }

    unique(file: ParsedFile, node: uint32): boolean {
        design();
    }

    uses(file: ParsedFile, known: TextIndex): Uint32Vector {
        design();
    }
}

export class Outline {
    constructor(file: ParsedFile) {
        design();
    }

    // Count public uses before following imports of a displaced file. Keep private fields as local
    // representation evidence unless their type needs an import used only by private members.
    displace(file: mut<ParsedFile>): void {
        design();
    }

    keep(this: mut<Outline>, file: ParsedFile, node: uint32, data: ModuleList, before: Outline | null): void {
        design();
    }

    follows(file: ParsedFile, list: ModuleList, node: uint32): boolean {
        design();
    }

    paths(file: ParsedFile): Uint32Vector {
        design();
    }
}
