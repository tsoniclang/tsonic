import { issueSYN03, issueSYN05 } from "../diagnostics/codes.js";
import { chargeParameter, chargeType } from "../diagnostics/charges.js";
import { type SyntaxForm, formBindingName, formBooleanType, formFalseArgument, formFunctionType, formGroupedType,
    formIntegerArgument, formMagnitude, formNegativeArgument, formNeverType, formNullType, formOriginField,
    formOriginMap, formSelfType, formSignatureInput, formStringType, formTrueArgument, formTypeApplication,
    formTypeHead, formTypeName, formTypeParameter, formTypeParameters, formUndefinedType, formUnionType,
    formVoidType } from "./forms.js";
import { type TypeProduction } from "../platform/vocabulary.js";
import { tokenName, tokenAmp, tokenArrow, tokenBooleanType, tokenColon, tokenComma, tokenGreater, tokenInteger,
    tokenLBrace, tokenLParen, tokenLess, tokenMinus, tokenPipe, tokenRBrace, tokenRParen, tokenSemicolon,
    tokenVoid, tokenWord } from "./terminals.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { editLast } from "../base/stack.js";
import { appendRow, createList, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Completions } from "./events.js";
import { binding, failure, keyword, memberBinding, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";

export function builtin(scanner: Scanner): SyntaxForm | null {
    if (scanner.kind().same(tokenVoid)) return formVoidType;
    if (scanner.kind().same(tokenBooleanType)) return formBooleanType;
    if (!scanner.kind().same(tokenWord) || scanner.decodedName() !== null) return null;
    if (scanner.wordIs("this")) return formSelfType;
    if (scanner.wordIs("string")) return formStringType;
    if (scanner.wordIs("never")) return formNeverType;
    if (scanner.wordIs("null")) return formNullType;
    if (scanner.wordIs("undefined")) return formUndefinedType;
    return null;
}

class Container implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 5) throw new Error("Unknown type container");
        this.code = code;
    }

    same(other: Container): boolean { return this.code === other.code; }
}

const outerType = new Container(0);
const groupedType = new Container(1);
const inputType = new Container(2);
const outputType = new Container(3);
const argumentType = new Container(4);
const fieldType = new Container(5);

class TypeFrame {
    readonly first: uint32;
    readonly start: uint32;
    container: Container;
    typeFirst: uint32;
    typeStart: uint32;
    union: boolean;

    constructor(container: Container, first: uint32, start: uint32) {
        this.union = false;
        this.container = container;
        this.first = first;
        this.start = start;
        this.typeFirst = first;
        this.typeStart = start;
    }

    begin(this: mut<TypeFrame>, container: Container, events: Completions, scanner: Scanner): void {
        this.container = container;
        this.typeFirst = events.count();
        this.typeStart = scanner.start();
        this.union = false;
    }
}

function output(frame: mut<TypeFrame>, scanner: mut<Scanner>, events: Completions, reports: mut<Reports>): boolean {
    if (!scanner.kind().same(tokenRParen)) return failure(scanner, reports, "RParen", "Parameters", false);
    if (!scanner.scan(reports)) return false;
    if (!scanner.kind().same(tokenArrow)) return failure(scanner, reports, "Arrow", "Result", false);
    if (!scanner.scan(reports)) return false;
    frame.begin(outputType, events, scanner);
    return true;
}

function input(frame: mut<TypeFrame>, scanner: mut<Scanner>, events: Completions, reports: mut<Reports>): boolean {
    if (!scanner.kind().same(tokenColon)) return failure(scanner, reports, "Colon", "Parameters", false);
    if (!scanner.scan(reports)) return false;
    frame.begin(inputType, events, scanner);
    return true;
}

function field(frame: mut<TypeFrame>, scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!reports.admitNodes(chargeType, 3, scanner.span()) || !memberBinding(scanner, events, reports)) return false;
    if (!scanner.kind().same(tokenColon)) return failure(scanner, reports, "Colon", "BindingName", false);
    if (!scanner.scan(reports)) return false;
    frame.begin(fieldType, events, scanner);
    return true;
}

export function typeParameters(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const start = scanner.start();
    const first = events.count();
    if (!reports.enter(chargeType, 0, scanner.span()) || !scanner.scan(reports)) return false;
    while (true) {
        const name = scanner.span();
        if (builtin(scanner) !== null) {
            if (reports.report(Finding.expectedName(issueSYN05, name, null, "BindingName", scanner.spelling()))) scanner.scan(reports);
            return false;
        }
        if (!reports.admitNodes(chargeType, 2, name) || !binding(scanner, events, reports)) return false;
        const parameter = events.count() - 1;
        if (keyword(scanner, "extends")) {
            if (!scanner.scan(reports)) return false;
            if (scanner.kind().same(tokenAmp) && !scanner.scan(reports)) return false;
            while (true) {
                if (!scanner.kind().same(tokenWord) || reserved(scanner) || builtin(scanner) !== null) {
                    return failure(scanner, reports, "Type", "Constraint", false);
                }
                if (!reports.admitNodes(chargeType, 1, scanner.span()) || !readType(scanner, events, reports, "Bound", 1)) return false;
                if (!scanner.kind().same(tokenAmp)) break;
                if (!scanner.scan(reports)) return false;
            }
        }
        const end = events.lastEnd();
        events.close(formTypeParameter, scanner.range(name.start(), end), parameter);
        if (!scanner.kind().same(tokenComma)) break;
        if (!scanner.scan(reports)) return false;
        if (scanner.kind().same(tokenGreater)) break;
    }
    if (!scanner.kind().same(tokenGreater)) return failure(scanner, reports, "Greater", "Parameters", false);
    events.close(formTypeParameters, scanner.range(start, scanner.end()), first);
    return scanner.scan(reports);
}

export function readType(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>,
    production: TypeProduction, depth: uint32): boolean {
    let frames = createList<TypeFrame>();
    appendRow(frames, new TypeFrame(outerType, events.count(), scanner.start()));
    let needAtom = true;
    while (true) {
        const level = rowCount(frames) - 1;
        let frame = editLast(frames);
        if (needAtom) {
            if (!frame.union && scanner.kind().same(tokenPipe)) {
                if (!reports.admitNodes(chargeType, 1, scanner.span()) || !scanner.scan(reports)) return false;
                frame.union = true;
            }
            if (scanner.kind().same(tokenLBrace)) {
                // The containing argument or field already paid for the map itself.
                if (!reports.checkDepth(chargeType, depth + level, scanner.span())) return false;
                const start = scanner.start();
                const first = events.count();
                if (!scanner.scan(reports)) return false;
                if (scanner.kind().same(tokenRBrace)) {
                    events.close(formOriginMap, scanner.range(start, scanner.end()), first);
                    if (!scanner.scan(reports)) return false;
                    needAtom = false;
                } else {
                    appendRow(frames, new TypeFrame(fieldType, first, start));
                    if (!field(editLast(frames), scanner, events, reports)) return false;
                }
                continue;
            }
            if (scanner.kind().same(tokenLParen)) {
                if (!reports.enter(chargeType, depth + level, scanner.span())) return false;
                appendRow(frames, new TypeFrame(groupedType, events.count(), scanner.start()));
                if (!scanner.scan(reports)) return false;
                let group = editLast(frames);
                group.begin(groupedType, events, scanner);
                if (scanner.kind().same(tokenRParen) && !output(group, scanner, events, reports)) return false;
                continue;
            }
            const argument = frame.container.same(argumentType) || (frame.container.same(outerType) && production === "Expression");
            const form = argument && scanner.kind().same(tokenMinus) ? formNegativeArgument
                : argument && scanner.kind().same(tokenInteger) ? formIntegerArgument
                : argument && keyword(scanner, "true") ? formTrueArgument
                : argument && keyword(scanner, "false") ? formFalseArgument : builtin(scanner);
            const span = scanner.span();
            const decoded = scanner.decodedName();
            if (frame.container.same(groupedType) && !frame.union && frame.first === events.count() && word(scanner.kind())) {
                const illegal = reserved(scanner) ? scanner.spelling() : null;
                const kind = scanner.kind();
                if (!scanner.scan(reports)) return false;
                if (scanner.kind().same(tokenColon)) {
                    if (!reports.admitNodes(chargeParameter, 3, span)) return false;
                    if (illegal !== null) {
                        reports.report(Finding.expectedName(issueSYN05, span, null, "BindingName", illegal));
                        return false;
                    }
                    events.text(formBindingName, span, decoded);
                    if (!input(frame, scanner, events, reports)) return false;
                    continue;
                }
                if (form === null && illegal !== null) {
                    reports.report(Finding.unsupported(span, production, tokenName(kind)));
                    return false;
                }
            } else {
                if (form === null && (!scanner.kind().same(tokenWord) || reserved(scanner))) {
                    return failure(scanner, reports, production === "Result" ? "Result" : "Type", production, word(scanner.kind()));
                }
                if (form !== null && form.same(formNegativeArgument) && !reports.admitNodes(chargeType, 1, span)) return false;
                if (!scanner.scan(reports)) return false;
            }
            if (form !== null && form.same(formNegativeArgument)) {
                if (!scanner.kind().same(tokenInteger)) return failure(scanner, reports, "Type", production, false);
                const first = events.count();
                events.leaf(formMagnitude, scanner.span());
                events.close(form, scanner.range(span.start(), scanner.end()), first);
                if (!scanner.scan(reports)) return false;
            } else if (form !== null) events.leaf(form, span);
            else if (scanner.kind().same(tokenLess) && !scanner.lineBefore()) {
                if (!reports.enter(chargeType, depth + level, scanner.span())) return false;
                appendRow(frames, new TypeFrame(argumentType, events.count(), span.start()));
                events.text(formTypeHead, span, decoded);
                if (!scanner.scan(reports) || !reports.admitNodes(chargeType, 1, scanner.span())) return false;
                editLast(frames).begin(argumentType, events, scanner);
                continue;
            } else events.text((production === "Bound" || production === "Constraint") && frame.container.same(outerType) ? formTypeHead : formTypeName, span, decoded);
        }
        if ((production === "Bound" || production === "Constraint") && frame.container.same(outerType)) return true;
        if (scanner.kind().same(tokenPipe)) {
            if (!reports.admitNodes(chargeType, frame.union ? 1 : 2, scanner.span())) return false;
            frame.union = true;
            if (!scanner.scan(reports)) return false;
            needAtom = true;
            continue;
        }
        const end = events.lastEnd();
        if (frame.union) events.close(formUnionType, scanner.range(frame.typeStart, end), frame.typeFirst);
        if (frame.container.same(outerType)) return true;
        if (frame.container.same(inputType)) {
            const first = frame.typeFirst - 1;
            const start = events.at(first).span.start();
            events.close(formSignatureInput, scanner.range(start, end), first);
            if (scanner.kind().same(tokenComma)) {
                if (!scanner.scan(reports)) return false;
                if (!scanner.kind().same(tokenRParen)) {
                    if (!reports.admitNodes(chargeParameter, 3, scanner.span())) return false;
                    if (!binding(scanner, events, reports) || !input(frame, scanner, events, reports)) return false;
                    needAtom = true;
                    continue;
                }
            }
            if (!output(frame, scanner, events, reports)) return false;
            needAtom = true;
            continue;
        }
        if (frame.container.same(fieldType)) {
            const first = frame.typeFirst - 1;
            const start = events.at(first).span.start();
            events.close(formOriginField, scanner.range(start, end), first);
            if (scanner.kind().same(tokenComma) || scanner.kind().same(tokenSemicolon)) {
                if (!scanner.scan(reports)) return false;
            } else if (!scanner.kind().same(tokenRBrace) && !scanner.lineBefore()) {
                return failure(scanner, reports, "RBrace", production, false);
            }
            if (!scanner.kind().same(tokenRBrace)) {
                if (!field(frame, scanner, events, reports)) return false;
                needAtom = true;
                continue;
            }
            events.close(formOriginMap, scanner.range(frame.start, scanner.end()), frame.first);
            if (!scanner.scan(reports)) return false;
        } else if (frame.container.same(argumentType)) {
            if (scanner.kind().same(tokenComma)) {
                if (!scanner.scan(reports)) return false;
                if (!scanner.kind().same(tokenGreater)) {
                    if (!reports.admitNodes(chargeType, 1, scanner.span())) return false;
                    frame.begin(argumentType, events, scanner);
                    needAtom = true;
                    continue;
                }
            }
            if (!scanner.kind().same(tokenGreater)) return failure(scanner, reports, "Greater", production, false);
            events.close(formTypeApplication, scanner.range(frame.start, scanner.end()), frame.first);
            if (!scanner.scan(reports)) return false;
        } else if (frame.container.same(groupedType)) {
            if (!scanner.kind().same(tokenRParen)) return failure(scanner, reports, "RParen", production, false);
            const inside = events.at(frame.first).form();
            events.close(formGroupedType, scanner.range(frame.start, scanner.end()), frame.first);
            if (!scanner.scan(reports)) return false;
            if (scanner.kind().same(tokenArrow) && events.count() - frame.first === 2
                && !inside.same(formVoidType) && !inside.same(formNullType)) {
                return failure(scanner, reports, "Colon", "Parameters", false);
            }
        } else {
            if (!frame.container.same(outputType)) throw new Error("Missing type continuation");
            const start = frame.start;
            const first = frame.first;
            if (rowAt(frames, level - 1).union) {
                reports.report(Finding.difference(issueSYN03, scanner.range(start, start + 1), null, "Type", "LParen"));
                return false;
            }
            events.close(formFunctionType, scanner.range(start, end), first);
        }
        popRow(frames);
        needAtom = false;
    }
}
