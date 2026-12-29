/** [lld]
 * Owns: Read-only file, token and node observations of one inspection
 * Excludes: Discovery and language decisions
 */
import { design } from "../design.js";
import type { Types } from "../types/formation/formation.js";
import type { Inspection } from "../project/check.js";
import type { Check } from "./check.js";
import type { Units } from "../base/text/units.js";
import type { SiteRow } from "./diagnostic.js";
import type { Grammar } from "./grammar.js";
import type { SyntaxFile } from "../syntax/events/file.js";
import type { uint32, owned } from "../platform/core.js";
import type { List } from "../platform/list.js";

export class InspectionView {
    // [lld] A checked inspection retains the types after consuming the program.
    readonly accepted: boolean;
    source: Inspection;
    readonly check: Check | null;
    offsets: List<Units>;

    /** [lld]
     * A successful check holds an assembly pending the transfer of its
     * program types into inspection. Compute offsets only once that transfer
     * finishes. No later inspection retains the stamp source.
     */
    constructor(source: owned<Inspection>, check: owned<Check | null>) {
        design();
    }
}

export type { Types };

export class FileRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;
    readonly logical: string;
    readonly category: string;
    readonly length: uint32;
    readonly complete: boolean;
    readonly root: uint32;
    readonly end: uint32;

    constructor(file: SyntaxFile) {
        design();
    }
}

export class TokenRow {
    readonly terminal: string;
    readonly site: SiteRow;
    readonly lineBefore: boolean;

    constructor(terminal: string, site: owned<SiteRow>, lineBefore: boolean) {
        design();
    }
}

export class NodeRow {
    readonly file: uint32;
    readonly site: SiteRow;
    readonly grammar: Grammar;

    constructor(file: uint32, site: owned<SiteRow>, grammar: owned<Grammar>) {
        design();
    }
}

export function inspectionFiles(view: InspectionView): List<FileRow> {
    design();
}

export function inspectionText(view: InspectionView, file: uint32): string | null {
    design();
}

export function inspectionTokens(view: InspectionView, file: uint32): List<TokenRow> | null {
    design();
}

export function inspectionNode(view: InspectionView, node: uint32): NodeRow | null {
    design();
}
