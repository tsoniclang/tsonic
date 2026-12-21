import { assignment } from "../model/token.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Completions } from "./events.js";
import { readExpression, startsExpression } from "./expressions.js";
import { binding, failure, keyword } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { readType } from "./types.js";

type Container = "Block" | "If" | "For" | "While";
type Part = "Statement" | "Initializer" | "Update";
type Form = "Break" | "Continue" | "ForUpdate" | "Return" | "ExpressionStatement" | "Let" | "Const" | "UninitializedLet";

function declaration(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, constant: boolean,
    reports: mut<Reports>): "Const" | "Let" | "UninitializedLet" | null {
    const site = scanner.span();
    if (!reports.admitNodes("statement", 2, site) || !scanner.scan(reports)) return null;
    if (!binding(scanner, events, reports)) return null;
    const annotated = scanner.kind() === "Colon";
    if (annotated) {
        if (!reports.admitNodes("type", 1, scanner.span()) || !scanner.scan(reports)) return null;
        if (!readType(scanner, events, reports, "Local", depth)) return null;
    }
    if (scanner.kind() === "Assign") {
        if (!scanner.scan(reports) || !readExpression(scanner, events, depth, reports)) return null;
        return constant ? "Const" : "Let";
    } else {
        if (constant || !annotated) {
            failure(scanner, reports, "Assign", "Local", false);
            return null;
        }
        return "UninitializedLet";
    }
}

export function readConstant(scanner: mut<Scanner>, events: mut<Completions>, start: uint32, reports: mut<Reports>): boolean {
    if (declaration(scanner, events, 0, true, reports) === null) return false;
    const terminated = scanner.kind() === "Semicolon";
    if (!terminated && scanner.kind() !== "End" && !scanner.lineBefore()) return failure(scanner, reports, "Semicolon", "Local", false);
    const end = terminated ? scanner.end() : events.at(events.count() - 1).span.end();
    events.close("ModuleConstant", scanner.range(start, end), 0);
    return !terminated || scanner.scan(reports);
}

function statement(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, part: Part, reports: mut<Reports>): boolean {
    const site = scanner.span();
    const first = events.count();
    const constant = keyword(scanner, "const");
    let form: Form;
    if (part !== "Update" && (constant || keyword(scanner, "let"))) {
        const local = declaration(scanner, events, depth, constant, reports);
        if (local === null) return false;
        form = local;
    } else if (part === "Statement" && (keyword(scanner, "break") || keyword(scanner, "continue"))) {
        form = keyword(scanner, "break") ? "Break" : "Continue";
        if (!reports.admitNodes("statement", 1, site) || !scanner.scan(reports)) return false;
    } else {
        const returned = part === "Statement" && keyword(scanner, "return");
        if (!returned && !startsExpression(scanner)) {
            if (part !== "Statement") return failure(scanner, reports, "Expression", "For", false);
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
        form = returned ? "Return" : part === "Update" ? "ForUpdate" : "ExpressionStatement";
    }
    if (part === "Update") {
        events.close(form, scanner.range(site.start(), events.at(events.count() - 1).span.end()), first);
        return true;
    }
    const explicit = scanner.kind() === "Semicolon";
    if (!explicit && part === "Initializer") return failure(scanner, reports, "Semicolon", "For", false);
    if (!explicit && !scanner.lineBefore() && scanner.kind() !== "RBrace" && scanner.kind() !== "End") {
        return failure(scanner, reports, "Semicolon", form === "Return" || form === "ExpressionStatement" || form === "Break" || form === "Continue" ? form : "Local", false);
    }
    const end = explicit ? scanner.end() : first === events.count() ? site.end() : events.at(events.count() - 1).span.end();
    events.close(form, scanner.range(site.start(), end), first);
    return !explicit || scanner.scan(reports);
}

class Enclosing {
    readonly kind: Container;
    readonly first: uint32;
    readonly start: uint32;
    alternative = false;

    constructor(kind: Container, first: uint32, start: uint32) {
        this.kind = kind;
        this.first = first;
        this.start = start;
    }
}

function header(scanner: mut<Scanner>, events: mut<Completions>, kind: "If" | "While" | "For",
    depth: uint32, reports: mut<Reports>): boolean {
    if (!scanner.scan(reports)) return false;
    if (scanner.kind() !== "LParen") return failure(scanner, reports, "LParen", kind, false);
    if (!scanner.scan(reports)) return false;
    if (kind === "For") {
        if (scanner.kind() === "Semicolon") {
            if (!scanner.scan(reports)) return false;
        } else if (!statement(scanner, events, depth, "Initializer", reports)) return false;
        if (scanner.kind() !== "Semicolon" && !readExpression(scanner, events, depth, reports)) return false;
        if (scanner.kind() !== "Semicolon") return failure(scanner, reports, "Semicolon", kind, false);
        if (!scanner.scan(reports)) return false;
        if (scanner.kind() !== "RParen" && !statement(scanner, events, depth, "Update", reports)) return false;
    } else if (!readExpression(scanner, events, depth, reports)) return false;
    if (scanner.kind() !== "RParen") return failure(scanner, reports, "RParen", kind, false);
    return scanner.scan(reports);
}

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): uint32 {
    const pending = new List<Enclosing>();
    pending.append(new Enclosing("Block", events.count(), scanner.start()));
    let braces: uint32 = 1;
    if (!scanner.scan(reports)) return braces;
    while (true) {
        const depth = pending.count() - 1;
        const inside = pending.at(depth);
        if (inside.kind === "Block" && scanner.kind() === "RBrace") {
            pending.pop();
            events.close("Block", scanner.range(inside.start, scanner.end()), inside.first);
            braces -= 1;
            if (braces === 0) return 0;
            if (!scanner.scan(reports)) return braces;
        } else if (scanner.kind() === "LBrace") {
            if (!reports.enter("statement", depth, scanner.span())) return braces;
            pending.append(new Enclosing("Block", events.count(), scanner.start()));
            braces += 1;
            if (!scanner.scan(reports)) return braces;
            continue;
        } else if (keyword(scanner, "if") || keyword(scanner, "while") || keyword(scanner, "for")) {
            const kind = keyword(scanner, "if") ? "If" : keyword(scanner, "while") ? "While" : "For";
            if (!reports.enter("statement", depth, scanner.span())) return braces;
            pending.append(new Enclosing(kind, events.count(), scanner.start()));
            if (!header(scanner, events, kind, depth + 1, reports)) return braces;
            continue;
        } else {
            if (inside.kind !== "Block" && (scanner.kind() === "RBrace" || scanner.kind() === "End" || keyword(scanner, "else"))) {
                failure(scanner, reports, "Statement", inside.kind, false);
                return braces;
            }
            if (inside.kind !== "Block" && (keyword(scanner, "let") || keyword(scanner, "const"))) {
                failure(scanner, reports, "LBrace", inside.kind, false);
                return braces;
            }
            if (!statement(scanner, events, depth, "Statement", reports)) return braces;
        }
        while (pending.at(pending.count() - 1).kind !== "Block") {
            const branch = pending.at(pending.count() - 1);
            if (branch.kind === "If" && !branch.alternative && keyword(scanner, "else")) {
                branch.alternative = true;
                if (!scanner.scan(reports)) return braces;
                break;
            }
            pending.pop();
            events.close(branch.kind, scanner.range(branch.start, events.at(events.count() - 1).span.end()), branch.first);
        }
    }
}
