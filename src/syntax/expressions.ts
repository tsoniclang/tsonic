import { type Token, tokenAmp, tokenAnd, tokenArrow, tokenBang, tokenCoalesce, tokenColon, tokenComma, tokenDot,
    tokenEqual, tokenFloat, tokenGreater, tokenGreaterEqual, tokenInteger, tokenLBrace, tokenLBracket, tokenLParen,
    tokenLess, tokenLessEqual, tokenMinus, tokenNotEqual, tokenOr, tokenPercent, tokenPipe, tokenPlus, tokenQuestion,
    tokenRBracket, tokenRParen, tokenShiftLeft, tokenShiftRight, tokenSlash, tokenStar, tokenString, tokenTilde,
    tokenXor, tokenName } from "../model/token.js";
import { unreachable } from "../model/core.js";
import type { Reports } from "../model/issues.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { appendRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Completions, ExpressionForm, InfixForm } from "./events.js";
import { binding, failure, keyword, memberName, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { readType } from "./types.js";

function binary(kind: Token): InfixForm | null {
    if (kind.same(tokenPlus)) return "Add";
    if (kind.same(tokenMinus)) return "Subtract";
    if (kind.same(tokenStar)) return "Multiply";
    if (kind.same(tokenSlash)) return "Divide";
    if (kind.same(tokenPercent)) return "Remainder";
    if (kind.same(tokenPipe)) return "BitOr";
    if (kind.same(tokenAmp)) return "BitAnd";
    if (kind.same(tokenXor)) return "BitXor";
    if (kind.same(tokenShiftLeft)) return "ShiftLeft";
    if (kind.same(tokenShiftRight)) return "ShiftRight";
    if (kind.same(tokenLess)) return "Less";
    if (kind.same(tokenLessEqual)) return "LessEqual";
    if (kind.same(tokenGreater)) return "Greater";
    if (kind.same(tokenGreaterEqual)) return "GreaterEqual";
    if (kind.same(tokenEqual)) return "StrictEqual";
    if (kind.same(tokenNotEqual)) return "StrictNotEqual";
    if (kind.same(tokenAnd)) return "LogicalAnd";
    if (kind.same(tokenOr)) return "LogicalOr";
    if (kind.same(tokenCoalesce)) return "Coalesce";
    return null;
}

function priority(form: ExpressionForm): uint32 {
    if (form === "Construct" || form === "Call" || form === "Index" || form === "GroupedExpression") return 0;
    if (form === "Arrow" || form === "Conditional") return 1;
    if (form === "Coalesce" || form === "LogicalOr") return 2;
    if (form === "LogicalAnd") return 3;
    if (form === "BitOr") return 4;
    if (form === "BitXor") return 5;
    if (form === "BitAnd") return 6;
    if (form === "StrictEqual" || form === "StrictNotEqual") return 7;
    if (form === "Less" || form === "LessEqual" || form === "Greater" || form === "GreaterEqual") return 8;
    if (form === "ShiftLeft" || form === "ShiftRight") return 9;
    if (form === "Add" || form === "Subtract") return 10;
    if (form === "Multiply" || form === "Divide" || form === "Remainder") return 11;
    if (form === "Complement" || form === "UnaryPlus" || form === "UnaryMinus" || form === "Await" || form === "LogicalNot") return 12;
    return unreachable(form);
}

export class Operator implements ImplicitlyCopyable {
    readonly form: ExpressionForm | null;
    readonly first: uint32;
    readonly start: uint32;

    readonly underQuestion: boolean;

    constructor(form: ExpressionForm | null, first: uint32, start: uint32, underQuestion: boolean) {
        this.underQuestion = underQuestion;
        this.form = form;
        this.first = first;
        this.start = start;
    }
}

function prefix(scanner: Scanner): ExpressionForm | null {
    if (keyword(scanner, "await")) return "Await";
    const kind = scanner.kind();
    if (kind.same(tokenLParen)) return "GroupedExpression";
    if (kind.same(tokenBang)) return "LogicalNot";
    if (kind.same(tokenTilde)) return "Complement";
    if (kind.same(tokenPlus)) return "UnaryPlus";
    if (kind.same(tokenMinus)) return "UnaryMinus";
    return null;
}

function literal(kind: Token): boolean {
    return kind.same(tokenString) || kind.same(tokenInteger) || kind.same(tokenFloat);
}

export function startsExpression(scanner: Scanner): boolean {
    const kind = scanner.kind();
    if (prefix(scanner) !== null || literal(kind)) return true;
    return word(kind) && (!reserved(scanner) || keyword(scanner, "this") || keyword(scanner, "new") || keyword(scanner, "true") || keyword(scanner, "false") || keyword(scanner, "null"));
}

function operand(scanner: mut<Scanner>, events: mut<Completions>, arrow: boolean, reports: mut<Reports>): boolean {
    const span = scanner.span();
    const kind = scanner.kind();
    if (!literal(kind) && !word(kind)) return failure(scanner, reports, "Expression", "Expression", false);
    if (!reports.admitNodes("expression", 1, span)) return false;
    if (kind.same(tokenInteger)) events.leaf("IntegerLiteral", span);
    else if (kind.same(tokenFloat)) events.leaf("FloatLiteral", span);
    else if (kind.same(tokenString)) events.text("StringLiteral", span, scanner.stringValue());
    else if (scanner.decodedName() === null && scanner.wordIs("true")) events.leaf("TrueLiteral", span);
    else if (scanner.decodedName() === null && scanner.wordIs("false")) events.leaf("FalseLiteral", span);
    else if (scanner.decodedName() === null && scanner.wordIs("null")) events.leaf("NullLiteral", span);
    else if (keyword(scanner, "this")) events.leaf("This", span);
    else if (reserved(scanner)) return failure(scanner, reports, "Expression", "Expression", true);
    else {
        const decoded = scanner.decodedName();
        if (!scanner.scan(reports)) return false;
        if (arrow && scanner.kind().same(tokenArrow) && !scanner.lineBefore()) {
            events.text("BindingName", span, decoded);
            return true;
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
        if (!scanner.kind().same(tokenComma)) break;
        if (!scanner.scan(reports)) return null;
        if (scanner.kind().same(tokenGreater)) break;
        if (!reports.admitNodes("type", 1, scanner.span())) return null;
    }
    if (!scanner.kind().same(tokenGreater)) {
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
    const commit = closer !== null && scanner.kind().same(tokenLParen);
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
    if (scanner.kind().same(tokenLess)) {
        const closer = typeArguments(scanner, events, outer + rowCount(pending) + 1, reports);
        if (closer === null) return false;
        end = closer;
    }
    events.close("ConstructorTarget", scanner.range(name.start(), end), first);
    if (!scanner.kind().same(tokenLParen)) return failure(scanner, reports, "LParen", "Expression", false);
    appendRow(pending, new Operator("Construct", first, start, false));
    return scanner.scan(reports);
}

function arrowInputs(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, reports: mut<Reports>): boolean {
    if (!scanner.scan(reports)) return false;
    while (!scanner.kind().same(tokenRParen)) {
        const first = events.count();
        const name = scanner.span();
        if (!reports.admitNodes("parameter", 2, name) || !binding(scanner, events, reports)) return false;
        if (scanner.kind().same(tokenColon)) {
            if (!reports.admitNodes("type", 1, scanner.span()) || !scanner.scan(reports)
                || !readType(scanner, events, reports, "Parameters", depth)) return false;
        }
        const end = events.lastEnd();
        events.close("ArrowParameter", scanner.range(name.start(), end), first);
        if (!scanner.kind().same(tokenComma)) break;
        if (!scanner.scan(reports)) return false;
    }
    if (!scanner.kind().same(tokenRParen)) return failure(scanner, reports, "RParen", "Parameters", false);
    if (!scanner.scan(reports)) return false;
    if (scanner.kind().same(tokenColon)) {
        if (!reports.admitNodes("type", 1, scanner.span()) || !scanner.scan(reports)
            || !readType(scanner, events, reports, "Result", depth)) return false;
    }
    const arrow = scanner.kind().same(tokenArrow);
    if (!arrow || scanner.lineBefore()) return failure(scanner, reports, "Arrow", "Expression", arrow);
    return scanner.scan(reports);
}

function underQuestion(pending: List<Operator>): boolean {
    if (rowCount(pending) === 0) return false;
    const top = rowAt(pending, rowCount(pending) - 1);
    return top.form === null || top.underQuestion;
}

export function readExpression(scanner: mut<Scanner>, events: mut<Completions>, outer: uint32,
    pending: mut<List<Operator>>, reports: mut<Reports>): boolean {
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
            if (kind.same(tokenRParen) && (open === "Call" || open === "Construct")) {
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
                const arrow = kind.same(tokenLParen) && allowsArrow;
                const nested = arrow && underQuestion(pending);
                if (arrow && scanner.beginsArrow(nested)) {
                    appendRow(pending, new Operator("Arrow", events.count(), scanner.start(), nested));
                    if (!arrowInputs(scanner, events, outer + rowCount(pending), reports)) return false;
                    if (scanner.kind().same(tokenLBrace)) return true;
                } else {
                    appendRow(pending, new Operator(form, events.count(), scanner.start(), false));
                    if (!scanner.scan(reports)) return false;
                }
                continue;
            }
            if (!operand(scanner, events, allowsArrow, reports)) return false;
            if (scanner.kind().same(tokenArrow) && events.at(events.count() - 1).form === "BindingName") {
                const first = events.count() - 1;
                const name = events.at(first).span;
                if (!reports.enter("expression", outer + rowCount(pending), name)
                    || !reports.admitNodes("parameter", 1, name)) return false;
                const nested = underQuestion(pending);
                appendRow(pending, new Operator("Arrow", first, name.start(), nested));
                events.close("ArrowParameter", name, first);
                if (!scanner.scan(reports)) return false;
                if (scanner.kind().same(tokenLBrace)) return true;
                continue;
            }
            needOperand = false;
        }
        const token = scanner.infixKind();
        if (token.same(tokenArrow)) return failure(scanner, reports, "Expression", "Expression", true);
        if (!blockEnd && token.same(tokenDot)) {
            const receiver = events.at(events.count() - 1);
            const first = events.count() - receiver.width;
            if (!reports.admitNodes("expression", 2, scanner.span()) || !scanner.scan(reports)) return false;
            const finish = scanner.end();
            if (!memberName(scanner, events, reports)) return false;
            events.close("Member", scanner.range(receiver.span.start(), finish), first);
            continue;
        }
        const end = events.count();
        const applied = !blockEnd && token.same(tokenLess) && callAngles(scanner, events, outer + rowCount(pending), reports);
        if (reports.stopped()) return false;
        if (!blockEnd && (token.same(tokenLParen) || token.same(tokenLBracket) || applied)) {
            if (!reports.enter("expression", outer + rowCount(pending), scanner.span())) return false;
            const base = events.at(end - 1);
            appendRow(pending, new Operator(token.same(tokenLBracket) ? "Index" : "Call", end - base.width, base.span.start(),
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
            if ((top === "Call" || top === "Construct") && token.same(tokenComma)) {
                if (!scanner.scan(reports)) return false;
                blockEnd = false;
                needOperand = true;
                continue;
            }
            if (top !== "GroupedExpression" && top !== null && top !== "Call" && top !== "Construct" && top !== "Index"
                && (infix === null || priority(top) >= priority(infix))
                && (blockEnd || !((top === "Conditional" || top === "Arrow") && token.same(tokenQuestion)))) {
                const operator = popRow(pending);
                const end = events.lastEnd();
                events.close(top, scanner.range(operator.start, end), operator.first);
                continue;
            }
        }
        if (!blockEnd && (infix !== null || token.same(tokenQuestion))) {
            if (!reports.enter("expression", outer + rowCount(pending), scanner.span())) return false;
            const left = events.at(events.count() - 1);
            appendRow(pending, new Operator(infix, events.count() - left.width, left.span.start(), false));
            if (!scanner.scan(reports)) return false;
            needOperand = true;
            continue;
        }
        if (rowCount(pending) === 0) return true;
        blockEnd = false;
        const operator = popRow(pending);
        if (operator.form === null) {
            if (!token.same(tokenColon)) return failure(scanner, reports, "Colon", "Expression", false);
            const nested = underQuestion(pending);
            appendRow(pending, new Operator("Conditional", operator.first, operator.start, nested));
            needOperand = true;
        } else {
            const closer = operator.form === "Index" ? tokenRBracket : tokenRParen;
            if (!token.same(closer)) return failure(scanner, reports, tokenName(closer), "Expression", false);
            events.close(operator.form, scanner.range(operator.start, scanner.end()), operator.first);
        }
        if (!scanner.scan(reports)) return false;
    }
}
