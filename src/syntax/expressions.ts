import type { Reports } from "../model/issues.js";
import type { TokenKind } from "../model/token.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Completions, ExpressionForm, InfixForm } from "./events.js";
import { failure, keyword, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { readType } from "./types.js";

function binary(kind: TokenKind): InfixForm | null {
    switch (kind) {
        case "Plus": return "Add";
        case "Minus": return "Subtract";
        case "Star": return "Multiply";
        case "Slash": return "Divide";
        case "Percent": return "Remainder";
        case "Pipe": return "BitOr";
        case "Amp": return "BitAnd";
        case "Xor": return "BitXor";
        case "ShiftLeft":
        case "ShiftRight":
        case "Less":
        case "LessEqual":
        case "Greater":
        case "GreaterEqual": return kind;
        case "Equal": return "StrictEqual";
        case "NotEqual": return "StrictNotEqual";
        case "And": return "LogicalAnd";
        case "Or": return "LogicalOr";
        case "Coalesce": return kind;
        default: return null;
    }
}

type Pending = ExpressionForm | "Consequent";

function priority(form: Pending): uint32 {
    switch (form) {
        case "Construct":
        case "Call":
        case "Index":
        case "GroupedExpression":
        case "Consequent": return 0;
        case "Conditional": return 1;
        case "Coalesce":
        case "LogicalOr": return 2;
        case "LogicalAnd": return 3;
        case "BitOr": return 4;
        case "BitXor": return 5;
        case "BitAnd": return 6;
        case "StrictEqual":
        case "StrictNotEqual": return 7;
        case "Less":
        case "LessEqual":
        case "Greater":
        case "GreaterEqual": return 8;
        case "ShiftLeft":
        case "ShiftRight": return 9;
        case "Add":
        case "Subtract": return 10;
        case "Multiply":
        case "Divide":
        case "Remainder": return 11;
        case "Complement":
        case "UnaryPlus":
        case "UnaryMinus":
        case "LogicalNot": return 12;
    }
}

class Operator {
    readonly form: Pending;
    readonly first: uint32;
    readonly start: uint32;

    constructor(form: Pending, first: uint32, start: uint32) {
        this.form = form;
        this.first = first;
        this.start = start;
    }
}

function prefix(kind: TokenKind): ExpressionForm | null {
    switch (kind) {
        case "LParen": return "GroupedExpression";
        case "Bang": return "LogicalNot";
        case "Tilde": return "Complement";
        case "Plus": return "UnaryPlus";
        case "Minus": return "UnaryMinus";
        default: return null;
    }
}

function literal(kind: TokenKind): boolean {
    return kind === "String" || kind === "Integer" || kind === "Float";
}

export function startsExpression(scanner: Scanner): boolean {
    const kind = scanner.kind();
    if (prefix(kind) !== null || literal(kind)) return true;
    return word(kind) && (!reserved(scanner) || keyword(scanner, "this") || keyword(scanner, "new") || keyword(scanner, "true") || keyword(scanner, "false") || keyword(scanner, "null"));
}

function operand(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const span = scanner.span();
    const kind = scanner.kind();
    if (!literal(kind) && !word(kind)) return failure(scanner, reports, "Expression", "Expression", false);
    if (!reports.admitNodes("expression", 1, span)) return false;
    if (kind === "Integer") events.leaf("IntegerLiteral", span);
    else if (kind === "Float") events.leaf("FloatLiteral", span);
    else if (kind === "String") events.text("StringLiteral", span, scanner.stringValue());
    else if (scanner.decodedName() === null && scanner.wordIs("true")) events.leaf("TrueLiteral", span);
    else if (scanner.decodedName() === null && scanner.wordIs("false")) events.leaf("FalseLiteral", span);
    else if (scanner.decodedName() === null && scanner.wordIs("null")) events.leaf("NullLiteral", span);
    else if (keyword(scanner, "this")) events.leaf("This", span);
    else if (!reserved(scanner)) events.text("ValueName", span, scanner.decodedName());
    else return failure(scanner, reports, "Expression", "Expression", true);
    return scanner.scan(reports);
}

function typeArguments(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32,
    reports: mut<Reports>): uint32 | null {
    if (!reports.enter("type", depth, scanner.span()) || !scanner.scan(reports)) return null;
    while (true) {
        if (!readType(scanner, events, reports, "Expression", depth + 1)) return null;
        if (scanner.kind() !== "Comma") break;
        if (!scanner.scan(reports)) return null;
        if (scanner.kind() === "Greater") break;
        if (!reports.admitNodes("type", 1, scanner.span())) return null;
    }
    if (scanner.kind() !== "Greater") {
        failure(scanner, reports, "Greater", "Expression", false);
        return null;
    }
    const end = scanner.end();
    return scanner.scan(reports) ? end : null;
}

function callAngles(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, reports: mut<Reports>): boolean {
    if (!scanner.beginCallAngles()) return false;
    const start = scanner.start();
    const first = events.count();
    const text = events.textCount();
    reports.beginSyntaxTrial();
    const closer = reports.admitNodes("type", 1, scanner.span()) ? typeArguments(scanner, events, depth, reports) : null;
    const commit = closer !== null && scanner.kind() === "LParen";
    reports.settleSyntaxTrial(commit);
    scanner.settleAngle(commit);
    if (commit) events.close("TypeArguments", scanner.range(start, closer), first);
    else events.discard(first, text);
    return commit;
}

function construction(scanner: mut<Scanner>, events: mut<Completions>, pending: mut<List<Operator>>, outer: uint32,
    reports: mut<Reports>): boolean {
    const start = scanner.start();
    const first = events.count();
    if (!reports.enter("expression", outer + pending.count(), scanner.span()) || !scanner.scan(reports)) return false;
    if (!word(scanner.kind()) || reserved(scanner)) return failure(scanner, reports, "BindingName", "Expression", false);
    const name = scanner.span();
    if (!reports.admitNodes("expression", 2, name)) return false;
    events.text("ConstructorName", name, scanner.decodedName());
    if (!scanner.scan(reports)) return false;
    let end = name.end();
    if (scanner.kind() === "Less") {
        const closer = typeArguments(scanner, events, outer + pending.count() + 1, reports);
        if (closer === null) return false;
        end = closer;
    }
    events.close("ConstructorTarget", scanner.range(name.start(), end), first);
    if (scanner.kind() !== "LParen") return failure(scanner, reports, "LParen", "Expression", false);
    pending.append(new Operator("Construct", first, start));
    return scanner.scan(reports);
}

export function readExpression(scanner: mut<Scanner>, events: mut<Completions>, outer: uint32, reports: mut<Reports>): boolean {
    const pending = new List<Operator>();
    let needOperand = true;
    while (true) {
        if (needOperand) {
            const kind = scanner.kind();
            if (keyword(scanner, "new")) {
                if (!construction(scanner, events, pending, outer, reports)) return false;
                continue;
            }
            const open = pending.count() === 0 ? null : pending.at(pending.count() - 1).form;
            if (kind === "RParen" && (open === "Call" || open === "Construct")) {
                const call = pending.pop();
                events.close(open, scanner.range(call.start, scanner.end()), call.first);
                if (!scanner.scan(reports)) return false;
                needOperand = false;
                continue;
            }
            const form = prefix(kind);
            if (form !== null) {
                if (!reports.enter("expression", outer + pending.count(), scanner.span())) return false;
                pending.append(new Operator(form, events.count(), scanner.start()));
                if (!scanner.scan(reports)) return false;
                continue;
            }
            if (!operand(scanner, events, reports)) return false;
            needOperand = false;
        }
        const token = scanner.infixKind();
        if (token === "Dot") {
            const receiver = events.at(events.count() - 1);
            const first = events.count() - receiver.width;
            if (!reports.admitNodes("expression", 2, scanner.span()) || !scanner.scan(reports)) return false;
            if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "Expression", false);
            events.text("MemberName", scanner.span(), scanner.decodedName());
            events.close("Member", scanner.range(receiver.span.start(), scanner.end()), first);
            if (!scanner.scan(reports)) return false;
            continue;
        }
        const end = events.count();
        const applied = token === "Less" && callAngles(scanner, events, outer + pending.count(), reports);
        if (reports.stopped()) return false;
        if (token === "LParen" || token === "LBracket" || applied) {
            if (!reports.enter("expression", outer + pending.count(), scanner.span())) return false;
            const base = events.at(end - 1);
            pending.append(new Operator(token === "LBracket" ? "Index" : "Call", end - base.width, base.span.start()));
            if (!scanner.scan(reports)) return false;
            needOperand = true;
            continue;
        }
        const infix = binary(token);
        if (pending.count() !== 0) {
            const top = pending.at(pending.count() - 1).form;
            if ((top === "Coalesce" && (infix === "LogicalOr" || infix === "LogicalAnd"))
                || (infix === "Coalesce" && (top === "LogicalOr" || top === "LogicalAnd"))) {
                return failure(scanner, reports, "Expression", "Expression", true);
            }
            if ((top === "Call" || top === "Construct") && token === "Comma") {
                if (!scanner.scan(reports)) return false;
                needOperand = true;
                continue;
            }
            if (top !== "GroupedExpression" && top !== "Consequent" && top !== "Call" && top !== "Construct" && top !== "Index"
                && (infix === null || priority(top) >= priority(infix))
                && !(top === "Conditional" && token === "Question")) {
                const operator = pending.pop();
                const end = events.at(events.count() - 1).span.end();
                events.close(top, scanner.range(operator.start, end), operator.first);
                continue;
            }
        }
        if (infix !== null || token === "Question") {
            if (!reports.enter("expression", outer + pending.count(), scanner.span())) return false;
            const left = events.at(events.count() - 1);
            pending.append(new Operator(infix ?? "Consequent", events.count() - left.width, left.span.start()));
            if (!scanner.scan(reports)) return false;
            needOperand = true;
            continue;
        }
        if (pending.count() === 0) return true;
        const operator = pending.pop();
        if (operator.form === "Consequent") {
            if (token !== "Colon") return failure(scanner, reports, "Colon", "Expression", false);
            pending.append(new Operator("Conditional", operator.first, operator.start));
            needOperand = true;
        } else {
            const closer = operator.form === "Index" ? "RBracket" : "RParen";
            if (token !== closer) return failure(scanner, reports, closer, "Expression", false);
            events.close(operator.form, scanner.range(operator.start, scanner.end()), operator.first);
        }
        if (!scanner.scan(reports)) return false;
    }
}
