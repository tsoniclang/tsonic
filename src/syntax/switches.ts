import { chargeStatement, chargeType } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { mut, uint32 } from "../platform/core.js";
import { Child } from "./children.js";
import type { Completions } from "./events.js";
import { failure, keyword } from "./grammar.js";
import { caseAbsent, caseOther } from "./leaves.js";
import type { Scanner } from "./scan.js";
import { CaseTest } from "./statement.js";
import { tokenColon, tokenGreater, tokenLess } from "./terminals.js";
import { readTypeArgument } from "./types.js";

export function beginsCase(scanner: Scanner): boolean { return keyword(scanner, "case") || keyword(scanner, "default"); }

// `is<T>` or `has<{ name: T }>`. Here the words always mean the names of the language.
function test(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>, depth: uint32): boolean {
    const shape = keyword(scanner, "has");
    if (!shape && !keyword(scanner, "is")) return failure(scanner, reports, "CaseTest", "Switch");
    const first = events.count();
    const start = scanner.start();
    if (!scanner.scan(reports)) return false;
    if (!scanner.kind().same(tokenLess)) return failure(scanner, reports, "Less", "Switch");
    if (!reports.admitNodes(chargeType, 1, scanner.span()) || !scanner.scan(reports)) return false;
    if (!readTypeArgument(scanner, events, reports, depth)) return false;
    if (!scanner.kind().same(tokenGreater)) return failure(scanner, reports, "Greater", "Switch");
    events.close(new CaseTest(shape, new Child(1)), scanner.range(start, scanner.end()), first);
    return scanner.scan(reports);
}

// `case is<T>:`, `case null:` or `default:`.
export function readCase(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>, depth: uint32): boolean {
    const other = keyword(scanner, "default");
    if (!reports.admitNodes(chargeStatement, 1, scanner.span())) return false;
    if (other) events.leaf(caseOther, scanner.span());
    if (!scanner.scan(reports)) return false;
    if (!other) {
        if (keyword(scanner, "null") || keyword(scanner, "undefined")) {
            events.leaf(caseAbsent, scanner.span());
            if (!scanner.scan(reports)) return false;
        } else if (!test(scanner, events, reports, depth)) return false;
    }
    if (!scanner.kind().same(tokenColon)) return failure(scanner, reports, "Colon", "Switch");
    return scanner.scan(reports);
}
