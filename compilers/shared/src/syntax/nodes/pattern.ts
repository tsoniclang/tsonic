import type { Reports } from "../../diagnostics/reports.js";
import type { owned, ImplicitlyCopyable, mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Scanner } from "../tokens/scan.js";

// Neither string is decoded. The package decides the grammar and the flags.
export class SlashLiteral implements ImplicitlyCopyable {
    readonly text: string;
    readonly flags: string;
    readonly patternSpan: Span;
    readonly flagsSpan: Span;

    constructor(text: owned<string>, flags: owned<string>, patternSpan: Span, flagsSpan: Span) {
        this.text = text;
        this.flags = flags;
        this.patternSpan = patternSpan;
        this.flagsSpan = flagsSpan;
    }
}

export function patternLiteral(scanner: mut<Scanner>, reports: mut<Reports>): SlashLiteral | null {
    const written = scanner.pattern(reports);
    if (written === null) {
        return null;
    }
    const letters = scanner.range(written.end() + 1, scanner.end());
    return new SlashLiteral(scanner.raw(written), scanner.raw(letters), written, letters);
}
