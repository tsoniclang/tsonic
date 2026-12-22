import { chargeExpression, chargeParameter, chargeType } from "../diagnostics/charges.js";
import { type SyntaxForm, formArrowParameter, formBindingName, formConstructorName, formConstructorTarget,
    formFalseLiteral, formFloatLiteral, formIntegerLiteral, formNullLiteral, formStringLiteral, formThis,
    formTrueLiteral, formTypeArguments, formValueName } from "./forms.js";
import { type Terminal, tokenArrow, tokenColon, tokenComma, tokenFloat, tokenGreater, tokenInteger,
    tokenLParen, tokenLess, tokenRParen, tokenString } from "./terminals.js";
import type { Reports } from "../diagnostics/reports.js";
import { type mut, type uint32 } from "../platform/core.js";
import type { Completions } from "./events.js";
import { binding, failure, unsupported, keyword, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { readResult, readType, readTypeArgument } from "./types.js";
import { allowsArrow, prefix } from "./precedence.js";

function literal(kind: Terminal): boolean {
    return kind.same(tokenString) || kind.same(tokenInteger) || kind.same(tokenFloat);
}

export function startsExpression(scanner: Scanner): boolean {
    const kind = scanner.kind();
    if (prefix(scanner) !== null || literal(kind)) return true;
    return word(kind) && (!reserved(scanner) || keyword(scanner, "this") || keyword(scanner, "new")
        || keyword(scanner, "true") || keyword(scanner, "false") || keyword(scanner, "null"));
}

export function operand(scanner: mut<Scanner>, events: mut<Completions>, open: SyntaxForm | null, reports: mut<Reports>): boolean {
    const span = scanner.span();
    const kind = scanner.kind();
    if (!literal(kind) && !word(kind)) return failure(scanner, reports, "Expression", "Expression");
    if (!reports.admitNodes(chargeExpression, 1, span)) return false;
    if (kind.same(tokenInteger)) events.leaf(formIntegerLiteral, span);
    else if (kind.same(tokenFloat)) events.leaf(formFloatLiteral, span);
    else if (kind.same(tokenString)) events.text(formStringLiteral, span, scanner.stringValue());
    else if (scanner.decodedName() === null && scanner.wordIs("true")) events.leaf(formTrueLiteral, span);
    else if (scanner.decodedName() === null && scanner.wordIs("false")) events.leaf(formFalseLiteral, span);
    else if (scanner.decodedName() === null && scanner.wordIs("null")) events.leaf(formNullLiteral, span);
    else if (keyword(scanner, "this")) events.leaf(formThis, span);
    else if (reserved(scanner)) return unsupported(scanner, reports, "Expression");
    else {
        const decoded = scanner.decodedName();
        if (!scanner.scan(reports)) return false;
        if (allowsArrow(open) && scanner.kind().same(tokenArrow) && !scanner.lineBefore()) {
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
        if (!readTypeArgument(scanner, events, reports, depth + 1)) return null;
        if (!scanner.kind().same(tokenComma)) break;
        if (!scanner.scan(reports)) return null;
        if (scanner.kind().same(tokenGreater)) break;
        if (!reports.admitNodes(chargeType, 1, scanner.span())) return null;
    }
    if (!scanner.kind().same(tokenGreater)) {
        failure(scanner, reports, "Greater", "Expression");
        return null;
    }
    const end = scanner.end();
    return scanner.scan(reports) ? end : null;
}

export function callAngles(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, reports: mut<Reports>): boolean {
    if (!scanner.beginCallAngles()) return false;
    const saved = scanner.bookmark();
    const start = scanner.start();
    const first = events.count();
    reports.beginSyntaxTrial();
    const closer = reports.admitNodes(chargeType, 1, scanner.span()) ? typeArguments(scanner, events, depth, reports) : null;
    const commit = closer !== null && scanner.kind().same(tokenLParen);
    if (commit) reports.commitSyntaxTrial();
    else {
        reports.discardSyntaxTrial();
        scanner.restore(saved);
    }
    if (closer !== null && commit) events.close(formTypeArguments, scanner.range(start, closer), first);
    else events.discard(first);
    return commit;
}

export function construction(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32,
    reports: mut<Reports>): boolean {
    const first = events.count();
    if (!reports.enter(chargeExpression, depth, scanner.span()) || !scanner.scan(reports)) return false;
    if (!word(scanner.kind()) || reserved(scanner)) return failure(scanner, reports, "BindingName", "Expression");
    const name = scanner.span();
    if (!reports.admitNodes(chargeExpression, 2, name)) return false;
    events.text(formConstructorName, name, scanner.decodedName());
    if (!scanner.scan(reports)) return false;
    let end = name.end();
    if (scanner.kind().same(tokenLess)) {
        const closer = typeArguments(scanner, events, depth + 1, reports);
        if (closer === null) return false;
        end = closer;
    }
    events.close(formConstructorTarget, scanner.range(name.start(), end), first);
    if (!scanner.kind().same(tokenLParen)) return failure(scanner, reports, "LParen", "Expression");
    return scanner.scan(reports);
}

export function arrowInputs(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, reports: mut<Reports>): boolean {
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
    if (!scanner.kind().same(tokenRParen)) return failure(scanner, reports, "RParen", "Parameters");
    if (!scanner.scan(reports)) return false;
    if (scanner.kind().same(tokenColon)) {
        if (!reports.admitNodes(chargeType, 1, scanner.span()) || !scanner.scan(reports)
            || !readResult(scanner, events, reports, depth)) return false;
    }
    const arrow = scanner.kind().same(tokenArrow);
    if (!arrow) return failure(scanner, reports, "Arrow", "Expression");
    if (scanner.lineBefore()) return unsupported(scanner, reports, "Expression");
    return scanner.scan(reports);
}
