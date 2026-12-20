import type { Reports } from "../model/issues.js";
import { Span } from "../model/span.js";
import type { mut } from "../platform/core.js";
import type { Completions } from "./events.js";
import { readExpression } from "./expressions.js";
import { failure } from "./grammar.js";
import type { Scanner } from "./scan.js";

function returned(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const keyword = scanner.span();
    const first = events.count();
    if (!reports.admitNodes("statement", 1, keyword) || !scanner.scan(reports)) return false;
    if (!scanner.lineBefore() && scanner.kind() !== "Semicolon" && scanner.kind() !== "RBrace" && scanner.kind() !== "End") {
        if (!readExpression(scanner, events, reports)) return false;
    }
    const explicit = scanner.kind() === "Semicolon";
    if (!explicit && !scanner.lineBefore() && scanner.kind() !== "RBrace" && scanner.kind() !== "End") {
        return failure(scanner, reports, "Semicolon", "Return", false);
    }
    const end = explicit ? scanner.end() : first === events.count() ? keyword.end() : events.at(events.count() - 1).span.end();
    events.close("Return", new Span(keyword.start(), end), first);
    return !explicit || scanner.scan(reports);
}

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const first = events.count();
    const start = scanner.start();
    if (!scanner.scan(reports)) return false;
    while (scanner.kind() !== "RBrace") {
        if (scanner.kind() !== "Word" || scanner.decodedName() !== null || !scanner.wordIs("return")) {
            return failure(scanner, reports, "RBrace", "Block", scanner.kind() !== "End");
        }
        if (!returned(scanner, events, reports)) return false;
    }
    events.close("Block", new Span(start, scanner.end()), first);
    return true;
}
