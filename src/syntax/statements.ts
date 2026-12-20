import { assignment } from "../model/token.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Completions } from "./events.js";
import { readExpression, startsExpression } from "./expressions.js";
import { binding, failure, keyword } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { readType } from "./types.js";

type Form = "Return" | "ExpressionStatement" | "Let" | "Const" | "UninitializedLet";

function statement(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, reports: mut<Reports>): boolean {
    const site = scanner.span();
    const first = events.count();
    const constant = keyword(scanner, "const");
    let form: Form;
    if (constant || keyword(scanner, "let")) {
        if (!reports.admitNodes("statement", 2, site) || !scanner.scan(reports)) return false;
        if (!binding(scanner, events, reports)) return false;
        const annotated = scanner.kind() === "Colon";
        if (annotated) {
            if (!reports.admitNodes("type", 1, scanner.span()) || !scanner.scan(reports)) return false;
            if (!readType(scanner, events, reports, "Local", depth)) return false;
        }
        if (scanner.kind() === "Assign") {
            if (!scanner.scan(reports) || !readExpression(scanner, events, depth, reports)) return false;
            form = constant ? "Const" : "Let";
        } else {
            if (constant || !annotated) return failure(scanner, reports, "Assign", "Local", false);
            form = "UninitializedLet";
        }
    } else {
        const returned = keyword(scanner, "return");
        if (!returned && !startsExpression(scanner)) {
            return failure(scanner, reports, "RBrace", "Block", scanner.kind() !== "End");
        }
        if (!reports.admitNodes("statement", 1, site)) return false;
        if (returned && !scanner.scan(reports)) return false;
        if (!returned || (!scanner.lineBefore() && scanner.kind() !== "Semicolon"
            && scanner.kind() !== "RBrace" && scanner.kind() !== "End")) {
            if (!readExpression(scanner, events, depth, reports)) return false;
            const token = scanner.kind();
            if (!returned && assignment(token)) {
                if (!reports.admitNodes("expression", 1, scanner.span()) || !scanner.scan(reports)) return false;
                if (!readExpression(scanner, events, depth, reports)) return false;
                events.close(token, scanner.range(site.start(), events.at(events.count() - 1).span.end()), first);
            }
        }
        form = returned ? "Return" : "ExpressionStatement";
    }
    const explicit = scanner.kind() === "Semicolon";
    if (!explicit && !scanner.lineBefore() && scanner.kind() !== "RBrace" && scanner.kind() !== "End") {
        return failure(scanner, reports, "Semicolon", form === "Return" || form === "ExpressionStatement" ? form : "Local", false);
    }
    const end = explicit ? scanner.end() : first === events.count() ? site.end() : events.at(events.count() - 1).span.end();
    events.close(form, scanner.range(site.start(), end), first);
    return !explicit || scanner.scan(reports);
}

class Block {
    readonly first: uint32;
    readonly start: uint32;

    constructor(first: uint32, start: uint32) {
        this.first = first;
        this.start = start;
    }
}

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): uint32 {
    const blocks = new List<Block>();
    blocks.append(new Block(events.count(), scanner.start()));
    if (!scanner.scan(reports)) return blocks.count();
    while (true) {
        if (scanner.kind() === "RBrace") {
            const block = blocks.pop();
            events.close("Block", scanner.range(block.start, scanner.end()), block.first);
            if (blocks.count() === 0) return 0;
            if (!scanner.scan(reports)) return blocks.count();
        } else if (scanner.kind() === "LBrace") {
            if (!reports.enter("statement", blocks.count() - 1, scanner.span())) return blocks.count();
            blocks.append(new Block(events.count(), scanner.start()));
            if (!scanner.scan(reports)) return blocks.count();
        } else if (!statement(scanner, events, blocks.count() - 1, reports)) return blocks.count();
    }
}
