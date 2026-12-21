import type { Reports } from "../model/issues.js";
import type { TokenKind } from "../model/token.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Completions, ExpressionForm, InfixForm } from "./events.js";
import { binding, failure, keyword, memberName, reserved, word } from "./grammar.js";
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
        case "Arrow":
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
        case "Await":
        case "LogicalNot": return 12;
    }
}

export class Operator {
    readonly form: Pending;
    readonly first: uint32;
    readonly start: uint32;

    readonly underQuestion: boolean;

    constructor(form: Pending, first: uint32, start: uint32, underQuestion: boolean) {
        this.underQuestion = underQuestion;
        this.form = form;
        this.first = first;
        this.start = start;
    }
}

function prefix(scanner: Scanner): ExpressionForm | null {
    if (keyword(scanner, "await")) return "Await";
    const kind = scanner.kind();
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
    if (prefix(scanner) !== null || literal(kind)) return true;
    return word(kind) && (!reserved(scanner) || keyword(scanner, "this") || keyword(scanner, "new") || keyword(scanner, "true") || keyword(scanner, "false") || keyword(scanner, "null"));
}

function operand(scanner: mut<Scanner>, events: mut<Completions>, arrow: boolean, reports: mut<Reports>): "Parameter" | boolean {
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
    else if (reserved(scanner)) return failure(scanner, reports, "Expression", "Expression", true);
    else {
        const decoded = scanner.decodedName();
        if (!scanner.scan(reports)) return false;
        if (arrow && scanner.kind() === "Arrow" && !scanner.lineBefore()) {
            events.text("BindingName", span, decoded);
            return "Parameter";
        }
        events.text("ValueName", span, decoded);
        return true;
    }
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
    if (!reports.enter("expression", outer + rowCount(pending), scanner.span()) || !scanner.scan(reports)) return false;
    if (!word(scanner.kind()) || reserved(scanner)) return failure(scanner, reports, "BindingName", "Expression", false);
    const name = scanner.span();
    if (!reports.admitNodes("expression", 2, name)) return false;
    events.text("ConstructorName", name, scanner.decodedName());
    if (!scanner.scan(reports)) return false;
    let end = name.end();
    if (scanner.kind() === "Less") {
        const closer = typeArguments(scanner, events, outer + rowCount(pending) + 1, reports);
        if (closer === null) return false;
        end = closer;
    }
    events.close("ConstructorTarget", scanner.range(name.start(), end), first);
    if (scanner.kind() !== "LParen") return failure(scanner, reports, "LParen", "Expression", false);
    appendRow(pending, new Operator("Construct", first, start, false));
    return scanner.scan(reports);
}

function arrowInputs(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, reports: mut<Reports>): boolean {
    if (!scanner.scan(reports)) return false;
    while (scanner.kind() !== "RParen") {
        const first = events.count();
        const name = scanner.span();
        if (!reports.admitNodes("parameter", 2, name) || !binding(scanner, events, reports)) return false;
        if (scanner.kind() === "Colon") {
            if (!reports.admitNodes("type", 1, scanner.span()) || !scanner.scan(reports)
                || !readType(scanner, events, reports, "Parameters", depth)) return false;
        }
        events.close("ArrowParameter", scanner.range(name.start(), events.at(events.count() - 1).span.end()), first);
        if (scanner.kind() !== "Comma") break;
        if (!scanner.scan(reports)) return false;
    }
    if (scanner.kind() !== "RParen") return failure(scanner, reports, "RParen", "Parameters", false);
    if (!scanner.scan(reports)) return false;
    if (scanner.kind() === "Colon") {
        if (!reports.admitNodes("type", 1, scanner.span()) || !scanner.scan(reports)
            || !readType(scanner, events, reports, "Result", depth)) return false;
    }
    if (scanner.kind() !== "Arrow" || scanner.lineBefore()) return failure(scanner, reports, "Arrow", "Expression", scanner.kind() === "Arrow");
    return scanner.scan(reports);
}

function underQuestion(pending: List<Operator>): boolean {
    if (rowCount(pending) === 0) return false;
    const top = rowAt(pending, rowCount(pending) - 1);
    return top.form === "Consequent" || top.underQuestion;
}

export function readExpression(scanner: mut<Scanner>, events: mut<Completions>, outer: uint32,
    pending: mut<List<Operator>>, reports: mut<Reports>): "Done" | "Block" | false {
    let needOperand = rowCount(pending) === 0;
    let blockEnd = !needOperand;
    while (true) {
        if (needOperand) {
            const kind = scanner.kind();
            if (keyword(scanner, "new")) {
                if (!construction(scanner, events, pending, outer, reports)) return false;
                continue;
            }
            const open = rowCount(pending) === 0 ? null : rowAt(pending, rowCount(pending) - 1).form;
            if (kind === "RParen" && (open === "Call" || open === "Construct")) {
                const call = popRow(pending);
                events.close(open, scanner.range(call.start, scanner.end()), call.first);
                if (!scanner.scan(reports)) return false;
                needOperand = false;
                continue;
            }
            const allowsArrow = open === null || priority(open) <= 1;
            const form = prefix(scanner);
            if (form !== null) {
                if (!reports.enter("expression", outer + rowCount(pending), scanner.span())) return false;
                const arrow = kind === "LParen" && allowsArrow;
                const nested = arrow && underQuestion(pending);
                if (arrow && scanner.beginsArrow(nested)) {
                    appendRow(pending, new Operator("Arrow", events.count(), scanner.start(), nested));
                    if (!arrowInputs(scanner, events, outer + rowCount(pending), reports)) return false;
                    if (scanner.kind() === "LBrace") return "Block";
                } else {
                    appendRow(pending, new Operator(form, events.count(), scanner.start(), false));
                    if (!scanner.scan(reports)) return false;
                }
                continue;
            }
            const value = operand(scanner, events, allowsArrow, reports);
            if (!value) return false;
            if (value === "Parameter") {
                const first = events.count() - 1;
                const name = events.at(first).span;
                if (!reports.enter("expression", outer + rowCount(pending), name)
                    || !reports.admitNodes("parameter", 1, name)) return false;
                const nested = underQuestion(pending);
                appendRow(pending, new Operator("Arrow", first, name.start(), nested));
                events.close("ArrowParameter", name, first);
                if (!scanner.scan(reports)) return false;
                if (scanner.kind() === "LBrace") return "Block";
                continue;
            }
            needOperand = false;
        }
        const token = scanner.infixKind();
        if (token === "Arrow") return failure(scanner, reports, "Expression", "Expression", true);
        if (!blockEnd && token === "Dot") {
            const receiver = events.at(events.count() - 1);
            const first = events.count() - receiver.width;
            if (!reports.admitNodes("expression", 2, scanner.span()) || !scanner.scan(reports)) return false;
            const finish = scanner.end();
            if (!memberName(scanner, events, reports, "MemberName")) return false;
            events.close("Member", scanner.range(receiver.span.start(), finish), first);
            continue;
        }
        const end = events.count();
        const applied = !blockEnd && token === "Less" && callAngles(scanner, events, outer + rowCount(pending), reports);
        if (reports.stopped()) return false;
        if (!blockEnd && (token === "LParen" || token === "LBracket" || applied)) {
            if (!reports.enter("expression", outer + rowCount(pending), scanner.span())) return false;
            const base = events.at(end - 1);
            appendRow(pending, new Operator(token === "LBracket" ? "Index" : "Call", end - base.width, base.span.start(),
                false));
            if (!scanner.scan(reports)) return false;
            needOperand = true;
            continue;
        }
        const infix = blockEnd ? null : binary(token);
        if (rowCount(pending) !== 0) {
            const top = rowAt(pending, rowCount(pending) - 1).form;
            if ((top === "Coalesce" && (infix === "LogicalOr" || infix === "LogicalAnd"))
                || (infix === "Coalesce" && (top === "LogicalOr" || top === "LogicalAnd"))) {
                return failure(scanner, reports, "Expression", "Expression", true);
            }
            if ((top === "Call" || top === "Construct") && token === "Comma") {
                if (!scanner.scan(reports)) return false;
                blockEnd = false;
                needOperand = true;
                continue;
            }
            if (top !== "GroupedExpression" && top !== "Consequent" && top !== "Call" && top !== "Construct" && top !== "Index"
                && (infix === null || priority(top) >= priority(infix))
                && (blockEnd || !((top === "Conditional" || top === "Arrow") && token === "Question"))) {
                const operator = popRow(pending);
                const end = events.at(events.count() - 1).span.end();
                events.close(top, scanner.range(operator.start, end), operator.first);
                continue;
            }
        }
        if (!blockEnd && (infix !== null || token === "Question")) {
            if (!reports.enter("expression", outer + rowCount(pending), scanner.span())) return false;
            const left = events.at(events.count() - 1);
            appendRow(pending, new Operator(infix ?? "Consequent", events.count() - left.width, left.span.start(), false));
            if (!scanner.scan(reports)) return false;
            needOperand = true;
            continue;
        }
        if (rowCount(pending) === 0) return "Done";
        blockEnd = false;
        const operator = popRow(pending);
        if (operator.form === "Consequent") {
            if (token !== "Colon") return failure(scanner, reports, "Colon", "Expression", false);
            const nested = underQuestion(pending);
            appendRow(pending, new Operator("Conditional", operator.first, operator.start, nested));
            needOperand = true;
        } else {
            const closer = operator.form === "Index" ? "RBracket" : "RParen";
            if (token !== closer) return failure(scanner, reports, closer, "Expression", false);
            events.close(operator.form, scanner.range(operator.start, scanner.end()), operator.first);
        }
        if (!scanner.scan(reports)) return false;
    }
}
