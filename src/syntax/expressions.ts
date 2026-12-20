import type { Reports } from "../model/issues.js";
import type { TokenKind } from "../model/token.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Completions, ExpressionForm, InfixForm } from "./events.js";
import { failure, keyword, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";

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
        default: return null;
    }
}

type Pending = ExpressionForm | "Consequent";

function priority(form: Pending): uint32 {
    switch (form) {
        case "Call":
        case "GroupedExpression":
        case "Consequent": return 0;
        case "Conditional": return 1;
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
    return word(kind) && (!reserved(scanner) || keyword(scanner, "true") || keyword(scanner, "false") || keyword(scanner, "null"));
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
    else if (!reserved(scanner)) events.text("ValueName", span, scanner.decodedName());
    else return failure(scanner, reports, "Expression", "Expression", true);
    return scanner.scan(reports);
}

export function readExpression(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const pending = new List<Operator>();
    let needOperand = true;
    while (true) {
        if (needOperand) {
            const kind = scanner.kind();
            if (kind === "RParen" && pending.count() !== 0 && pending.at(pending.count() - 1).form === "Call") {
                const call = pending.pop();
                events.close("Call", scanner.range(call.start, scanner.end()), call.first);
                if (!scanner.scan(reports)) return false;
                needOperand = false;
                continue;
            }
            const form = prefix(kind);
            if (form !== null) {
                if (!reports.enter("expression", pending.count(), scanner.span())) return false;
                pending.append(new Operator(form, events.count(), scanner.start()));
                if (!scanner.scan(reports)) return false;
                continue;
            }
            if (!operand(scanner, events, reports)) return false;
            needOperand = false;
        }
        const token = scanner.infixKind();
        if (token === "LParen") {
            if (!reports.enter("expression", pending.count(), scanner.span())) return false;
            const callee = events.at(events.count() - 1);
            pending.append(new Operator("Call", events.count() - callee.width, callee.span.start()));
            if (!scanner.scan(reports)) return false;
            needOperand = true;
            continue;
        }
        const infix = binary(token);
        if (pending.count() !== 0) {
            const top = pending.at(pending.count() - 1).form;
            if (top === "Call" && token === "Comma") {
                if (!scanner.scan(reports)) return false;
                needOperand = true;
                continue;
            }
            if (top !== "GroupedExpression" && top !== "Consequent" && top !== "Call"
                && (infix === null || priority(top) >= priority(infix))
                && !(top === "Conditional" && token === "Question")) {
                const operator = pending.pop();
                const end = events.at(events.count() - 1).span.end();
                events.close(top, scanner.range(operator.start, end), operator.first);
                continue;
            }
        }
        if (infix !== null || token === "Question") {
            if (!reports.enter("expression", pending.count(), scanner.span())) return false;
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
            if (token !== "RParen") return failure(scanner, reports, "RParen", "Expression", false);
            events.close(operator.form, scanner.range(operator.start, scanner.end()), operator.first);
        }
        if (!scanner.scan(reports)) return false;
    }
}
