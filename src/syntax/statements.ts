import type { Reports } from "../model/issues.js";
import type { mut } from "../platform/core.js";
import type { Completions } from "./events.js";
import { readExpression } from "./expressions.js";
import { failure, keyword, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";

function statement(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const site = scanner.span();
    const first = events.count();
    const returned = keyword(scanner, "return");
    if (!reports.admitNodes("statement", 1, site)) return false;
    if (returned && !scanner.scan(reports)) return false;
    if (!returned || (!scanner.lineBefore() && scanner.kind() !== "Semicolon"
        && scanner.kind() !== "RBrace" && scanner.kind() !== "End")) {
        if (!readExpression(scanner, events, reports)) return false;
    }
    const form = returned ? "Return" : "ExpressionStatement";
    const explicit = scanner.kind() === "Semicolon";
    if (!explicit && !scanner.lineBefore() && scanner.kind() !== "RBrace" && scanner.kind() !== "End") {
        return failure(scanner, reports, "Semicolon", form, false);
    }
    const end = explicit ? scanner.end() : first === events.count() ? site.end() : events.at(events.count() - 1).span.end();
    events.close(form, scanner.range(site.start(), end), first);
    return !explicit || scanner.scan(reports);
}

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const first = events.count();
    const start = scanner.start();
    if (!scanner.scan(reports)) return false;
    while (scanner.kind() !== "RBrace") {
        const kind = scanner.kind();
        const name = word(kind) && (!reserved(scanner) || keyword(scanner, "return") || keyword(scanner, "true")
            || keyword(scanner, "false") || keyword(scanner, "null"));
        if (!name && kind !== "String" && kind !== "Bang" && kind !== "LParen") {
            return failure(scanner, reports, "RBrace", "Block", scanner.kind() !== "End");
        }
        if (!statement(scanner, events, reports)) return false;
    }
    events.close("Block", scanner.range(start, scanner.end()), first);
    return true;
}
