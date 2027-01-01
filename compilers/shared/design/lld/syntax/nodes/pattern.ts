/** [lld]
 * Owns: The literal between two slashes as a node
 * Excludes: Its grammar
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { owned, ImplicitlyCopyable, mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Scanner } from "../tokens/scan.js";

export class SlashLiteral implements ImplicitlyCopyable {
    readonly text: string;
    readonly flags: string;
    readonly patternSpan: Span;
    readonly flagsSpan: Span;

    constructor(text: owned<string>, flags: owned<string>, patternSpan: Span, flagsSpan: Span) {
        design();
    }
}

export function patternLiteral(scanner: mut<Scanner>, reports: mut<Reports>): SlashLiteral | null {
    design();
}
