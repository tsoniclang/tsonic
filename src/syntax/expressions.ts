import { arrowBeforeAlternative, beginsArrow } from "./arrow-lookahead.js";
import { chargeExpression, chargeParameter, chargeType } from "../diagnostics/charges.js";
import { type SyntaxForm, formAdd, formArrow, formArrowParameter, formAwait, formBindingName, formBitAnd, formBitOr,
    formBitXor, formCall, formCoalesce, formComplement, formConditional, formConstruct, formConstructorName,
    formConstructorTarget, formDivide, formFalseLiteral, formFloatLiteral, formGreater, formGreaterEqual,
    formGroupedExpression, formIndex, formIntegerLiteral, formLess, formLessEqual, formLogicalAnd, formLogicalNot,
    formLogicalOr, formMember, formMultiply, formNullLiteral, formRemainder, formShiftLeft, formShiftRight,
    formStrictEqual, formStrictNotEqual, formStringLiteral, formSubtract, formThis, formTrueLiteral,
    formTypeArguments, formUnaryMinus, formUnaryPlus, formValueName } from "./forms.js";
import { type Terminal, tokenAmp, tokenAnd, tokenArrow, tokenBang, tokenCoalesce, tokenColon, tokenComma, tokenDot,
    tokenEqual, tokenFloat, tokenGreater, tokenGreaterEqual, tokenInteger, tokenLBrace, tokenLBracket, tokenLParen,
    tokenLess, tokenLessEqual, tokenMinus, tokenNotEqual, tokenOr, tokenPercent, tokenPipe, tokenPlus, tokenQuestion,
    tokenRBracket, tokenRParen, tokenShiftLeft, tokenShiftRight, tokenSlash, tokenStar, tokenString, tokenTilde,
    tokenXor, tokenName } from "./terminals.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Completions } from "./events.js";
import { binding, failure, keyword, memberName, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { readType } from "./types.js";

function binary(kind: Terminal): SyntaxForm | null {
    if (kind.same(tokenPlus)) return formAdd;
    if (kind.same(tokenMinus)) return formSubtract;
    if (kind.same(tokenStar)) return formMultiply;
    if (kind.same(tokenSlash)) return formDivide;
    if (kind.same(tokenPercent)) return formRemainder;
    if (kind.same(tokenPipe)) return formBitOr;
    if (kind.same(tokenAmp)) return formBitAnd;
    if (kind.same(tokenXor)) return formBitXor;
    if (kind.same(tokenShiftLeft)) return formShiftLeft;
    if (kind.same(tokenShiftRight)) return formShiftRight;
    if (kind.same(tokenLess)) return formLess;
    if (kind.same(tokenLessEqual)) return formLessEqual;
    if (kind.same(tokenGreater)) return formGreater;
    if (kind.same(tokenGreaterEqual)) return formGreaterEqual;
    if (kind.same(tokenEqual)) return formStrictEqual;
    if (kind.same(tokenNotEqual)) return formStrictNotEqual;
    if (kind.same(tokenAnd)) return formLogicalAnd;
    if (kind.same(tokenOr)) return formLogicalOr;
    if (kind.same(tokenCoalesce)) return formCoalesce;
    return null;
}

function priority(form: SyntaxForm): uint32 {
    if (form.same(formConstruct) || form.same(formCall) || form.same(formIndex) || form.same(formGroupedExpression)) return 0;
    if (form.same(formArrow) || form.same(formConditional)) return 1;
    if (form.same(formCoalesce) || form.same(formLogicalOr)) return 2;
    if (form.same(formLogicalAnd)) return 3;
    if (form.same(formBitOr)) return 4;
    if (form.same(formBitXor)) return 5;
    if (form.same(formBitAnd)) return 6;
    if (form.same(formStrictEqual) || form.same(formStrictNotEqual)) return 7;
    if (form.same(formLess) || form.same(formLessEqual) || form.same(formGreater) || form.same(formGreaterEqual)) return 8;
    if (form.same(formShiftLeft) || form.same(formShiftRight)) return 9;
    if (form.same(formAdd) || form.same(formSubtract)) return 10;
    if (form.same(formMultiply) || form.same(formDivide) || form.same(formRemainder)) return 11;
    if (form.same(formComplement) || form.same(formUnaryPlus) || form.same(formUnaryMinus)
        || form.same(formAwait) || form.same(formLogicalNot)) return 12;
    throw new Error("Expected expression operator");
}

export class Operator implements ImplicitlyCopyable {
    readonly form: SyntaxForm | null;
    readonly first: uint32;
    readonly start: uint32;

    readonly underQuestion: boolean;

    constructor(form: SyntaxForm | null, first: uint32, start: uint32, underQuestion: boolean) {
        this.underQuestion = underQuestion;
        this.form = form;
        this.first = first;
        this.start = start;
    }
}

function prefix(scanner: Scanner): SyntaxForm | null {
    if (keyword(scanner, "await")) return formAwait;
    const kind = scanner.kind();
    if (kind.same(tokenLParen)) return formGroupedExpression;
    if (kind.same(tokenBang)) return formLogicalNot;
    if (kind.same(tokenTilde)) return formComplement;
    if (kind.same(tokenPlus)) return formUnaryPlus;
    if (kind.same(tokenMinus)) return formUnaryMinus;
    return null;
}

function literal(kind: Terminal): boolean {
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
    if (!reports.admitNodes(chargeExpression, 1, span)) return false;
    if (kind.same(tokenInteger)) events.leaf(formIntegerLiteral, span);
    else if (kind.same(tokenFloat)) events.leaf(formFloatLiteral, span);
    else if (kind.same(tokenString)) events.text(formStringLiteral, span, scanner.stringValue());
    else if (scanner.decodedName() === null && scanner.wordIs("true")) events.leaf(formTrueLiteral, span);
    else if (scanner.decodedName() === null && scanner.wordIs("false")) events.leaf(formFalseLiteral, span);
    else if (scanner.decodedName() === null && scanner.wordIs("null")) events.leaf(formNullLiteral, span);
    else if (keyword(scanner, "this")) events.leaf(formThis, span);
    else if (reserved(scanner)) return failure(scanner, reports, "Expression", "Expression", true);
    else {
        const decoded = scanner.decodedName();
        if (!scanner.scan(reports)) return false;
        if (arrow && scanner.kind().same(tokenArrow) && !scanner.lineBefore()) {
            events.text(formBindingName, span, decoded);
            return true;
        }
        events.text(formValueName, span, decoded);
        return true;
    }
    return scanner.scan(reports);
}

function typeArguments(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32,
    reports: mut<Reports>): uint32 | null {
    if (!reports.enter(chargeType, depth, scanner.span()) || !scanner.scan(reports)) return null;
    while (true) {
        if (!readType(scanner, events, reports, "Expression", depth + 1)) return null;
        if (!scanner.kind().same(tokenComma)) break;
        if (!scanner.scan(reports)) return null;
        if (scanner.kind().same(tokenGreater)) break;
        if (!reports.admitNodes(chargeType, 1, scanner.span())) return null;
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
    const saved = scanner.bookmark();
    const start = scanner.start();
    const first = events.count();
    const text = events.textCount();
    reports.beginSyntaxTrial();
    const closer = reports.admitNodes(chargeType, 1, scanner.span()) ? typeArguments(scanner, events, depth, reports) : null;
    const commit = closer !== null && scanner.kind().same(tokenLParen);
    if (commit) reports.commitSyntaxTrial();
    else {
        reports.discardSyntaxTrial();
        scanner.restore(saved);
    }
    if (closer !== null && commit) events.close(formTypeArguments, scanner.range(start, closer), first);
    else events.discard(first, text);
    return commit;
}

function construction(scanner: mut<Scanner>, events: mut<Completions>, pending: mut<List<Operator>>, outer: uint32,
    reports: mut<Reports>): boolean {
    const start = scanner.start();
    const first = events.count();
    if (!reports.enter(chargeExpression, outer + rowCount(pending), scanner.span()) || !scanner.scan(reports)) return false;
    if (!word(scanner.kind()) || reserved(scanner)) return failure(scanner, reports, "BindingName", "Expression", false);
    const name = scanner.span();
    if (!reports.admitNodes(chargeExpression, 2, name)) return false;
    events.text(formConstructorName, name, scanner.decodedName());
    if (!scanner.scan(reports)) return false;
    let end = name.end();
    if (scanner.kind().same(tokenLess)) {
        const closer = typeArguments(scanner, events, outer + rowCount(pending) + 1, reports);
        if (closer === null) return false;
        end = closer;
    }
    events.close(formConstructorTarget, scanner.range(name.start(), end), first);
    if (!scanner.kind().same(tokenLParen)) return failure(scanner, reports, "LParen", "Expression", false);
    appendRow(pending, new Operator(formConstruct, first, start, false));
    return scanner.scan(reports);
}

function arrowInputs(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, reports: mut<Reports>): boolean {
    if (!scanner.scan(reports)) return false;
    while (!scanner.kind().same(tokenRParen)) {
        const first = events.count();
        const name = scanner.span();
        if (!reports.admitNodes(chargeParameter, 2, name) || !binding(scanner, events, reports)) return false;
        if (scanner.kind().same(tokenColon)) {
            if (!reports.admitNodes(chargeType, 1, scanner.span()) || !scanner.scan(reports)
                || !readType(scanner, events, reports, "Parameters", depth)) return false;
        }
        const end = events.lastEnd();
        events.close(formArrowParameter, scanner.range(name.start(), end), first);
        if (!scanner.kind().same(tokenComma)) break;
        if (!scanner.scan(reports)) return false;
    }
    if (!scanner.kind().same(tokenRParen)) return failure(scanner, reports, "RParen", "Parameters", false);
    if (!scanner.scan(reports)) return false;
    if (scanner.kind().same(tokenColon)) {
        if (!reports.admitNodes(chargeType, 1, scanner.span()) || !scanner.scan(reports)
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
            if (kind.same(tokenRParen) && open !== null && (open.same(formCall) || open.same(formConstruct))) {
                const call = popRow(pending);
                events.close(open, scanner.range(call.start, scanner.end()), call.first);
                if (!scanner.scan(reports)) return false;
                needOperand = false;
                continue;
            }
            const allowsArrow = open === null || priority(open) <= 1;
            const form = prefix(scanner);
            if (form !== null) {
                if (!reports.enter(chargeExpression, outer + rowCount(pending), scanner.span())) return false;
                const arrow = kind.same(tokenLParen) && allowsArrow;
                const nested = arrow && underQuestion(pending);
                if (arrow && (nested ? arrowBeforeAlternative(scanner) : beginsArrow(scanner))) {
                    appendRow(pending, new Operator(formArrow, events.count(), scanner.start(), nested));
                    if (!arrowInputs(scanner, events, outer + rowCount(pending), reports)) return false;
                    if (scanner.kind().same(tokenLBrace)) return true;
                } else {
                    appendRow(pending, new Operator(form, events.count(), scanner.start(), false));
                    if (!scanner.scan(reports)) return false;
                }
                continue;
            }
            if (!operand(scanner, events, allowsArrow, reports)) return false;
            if (scanner.kind().same(tokenArrow) && events.at(events.count() - 1).form.same(formBindingName)) {
                const first = events.count() - 1;
                const name = events.at(first).span;
                if (!reports.enter(chargeExpression, outer + rowCount(pending), name)
                    || !reports.admitNodes(chargeParameter, 1, name)) return false;
                const nested = underQuestion(pending);
                appendRow(pending, new Operator(formArrow, first, name.start(), nested));
                events.close(formArrowParameter, name, first);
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
            if (!reports.admitNodes(chargeExpression, 2, scanner.span()) || !scanner.scan(reports)) return false;
            const finish = scanner.end();
            if (!memberName(scanner, events, reports)) return false;
            events.close(formMember, scanner.range(receiver.span.start(), finish), first);
            continue;
        }
        const end = events.count();
        const applied = !blockEnd && token.same(tokenLess) && callAngles(scanner, events, outer + rowCount(pending), reports);
        if (reports.stopped()) return false;
        if (!blockEnd && (token.same(tokenLParen) || token.same(tokenLBracket) || applied)) {
            if (!reports.enter(chargeExpression, outer + rowCount(pending), scanner.span())) return false;
            const base = events.at(end - 1);
            appendRow(pending, new Operator(token.same(tokenLBracket) ? formIndex : formCall, end - base.width, base.span.start(),
                false));
            if (!scanner.scan(reports)) return false;
            needOperand = true;
            continue;
        }
        const infix = blockEnd ? null : binary(token);
        if (rowCount(pending) !== 0) {
            const top = rowAt(pending, rowCount(pending) - 1).form;
            if (top !== null && infix !== null && ((top.same(formCoalesce) && (infix.same(formLogicalOr) || infix.same(formLogicalAnd)))
                || (infix.same(formCoalesce) && (top.same(formLogicalOr) || top.same(formLogicalAnd))))) {
                return failure(scanner, reports, "Expression", "Expression", true);
            }
            if (top !== null && (top.same(formCall) || top.same(formConstruct)) && token.same(tokenComma)) {
                if (!scanner.scan(reports)) return false;
                blockEnd = false;
                needOperand = true;
                continue;
            }
            if (top !== null && !top.same(formGroupedExpression) && !top.same(formCall) && !top.same(formConstruct) && !top.same(formIndex)
                && (infix === null || priority(top) >= priority(infix))
                && (blockEnd || !((top.same(formConditional) || top.same(formArrow)) && token.same(tokenQuestion)))) {
                const operator = popRow(pending);
                const end = events.lastEnd();
                events.close(top, scanner.range(operator.start, end), operator.first);
                continue;
            }
        }
        if (!blockEnd && (infix !== null || token.same(tokenQuestion))) {
            if (!reports.enter(chargeExpression, outer + rowCount(pending), scanner.span())) return false;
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
            appendRow(pending, new Operator(formConditional, operator.first, operator.start, nested));
            needOperand = true;
        } else {
            const closer = operator.form.same(formIndex) ? tokenRBracket : tokenRParen;
            if (!token.same(closer)) return failure(scanner, reports, tokenName(closer), "Expression", false);
            events.close(operator.form, scanner.range(operator.start, scanner.end()), operator.first);
        }
        if (!scanner.scan(reports)) return false;
    }
}
