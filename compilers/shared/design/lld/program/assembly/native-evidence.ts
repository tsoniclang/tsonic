/** [lld]
 * Read comptimeBody and deviceBody only as whole-operation identifier sites. Refuse quoted names.
 * Owns: Statements written in source, as the same typed evidence that a platform reader gives
 * Excludes: Whether the evidence suffices
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Item } from "../../source/items.js";
import type { ParsedFile } from "../../syntax/events/file.js";

export class Evidence {
    binding: uint32 | null;
    comptimeBody: uint32 | null;
    deviceBody: uint32 | null;

    constructor(file: ParsedFile, reports: mut<Reports>, item: mut<Item>) {
        design();
    }

    read(this: mut<Evidence>, node: uint32, parameter: uint32 | null): boolean {
        design();
    }
}
