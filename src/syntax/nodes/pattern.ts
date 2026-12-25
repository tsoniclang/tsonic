import { issueREG01, issueREG02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { readFlags } from "../../patterns/flags.js";
import { PatternFlags, PatternMistake, PatternText } from "../../patterns/pattern.js";
import { readPattern } from "../../patterns/reader.js";
import { is, type mut } from "../../platform/core.js";
import type { Scanner } from "../tokens/scan.js";

// A pattern that begins at the current token. Null if it does not end on its line.
// With a wrong pattern the parser goes on, so that the other mistakes of the file are found.
export function patternLiteral(scanner: mut<Scanner>, reports: mut<Reports>): PatternText | null {
    const written = scanner.pattern(reports);
    if (written === null) return null;
    const text = scanner.raw(written);
    const letters = scanner.range(written.end() + 1, scanner.end());
    const mistake = readPattern(text);
    if (mistake !== null) {
        const start = written.start();
        const span = scanner.range(start + mistake.start, start + mistake.end);
        reports.report(Finding.unavailable(issueREG01, span, scanner.raw(span), mistake.reason));
    }
    const flags = readFlags(scanner.raw(letters));
    if (is<PatternMistake>(flags)) {
        const start = letters.start();
        const span = scanner.range(start + flags.start, start + flags.end);
        reports.report(Finding.unavailable(issueREG02, span, scanner.raw(span), flags.reason));
        return new PatternText(text, new PatternFlags(false, false, false));
    }
    return new PatternText(text, flags);
}
