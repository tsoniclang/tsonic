import { chargeType } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { mut, uint32 } from "../platform/core.js";
import { Child } from "./children.js";
import type { Completions } from "./events.js";
import { failure, keyword } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { CaseTest } from "./statement.js";
import { tokenGreater, tokenLess } from "./terminals.js";
import { readTypeArgument } from "./types.js";

export function beginsCase(scanner: Scanner): boolean { return keyword(scanner, "case") || keyword(scanner, "default"); }

// Whether the case asks for a type. Here the words always mean the names of the language.
export function beginsTest(scanner: Scanner): boolean { return keyword(scanner, "is") || keyword(scanner, "has"); }

// `is<T>` or `has<{ name: T }>`.
export function readTest(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>, depth: uint32): boolean {
    const shape = keyword(scanner, "has");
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
