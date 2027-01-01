import { chargeExpression } from "../../diagnostics/dimensions.js";
import { Member } from "../nodes/expression.js";
import { memberNameRole, bindingNameRole } from "../tokens/leaves.js";
import { issueSYN03, issueSYN05 } from "../../diagnostics/codes.js";
import { type Actual, Advice, Term } from "../../diagnostics/detail.js";
import { type Expectation, type Production } from "../../platform/vocabulary.js";
import {
    type Terminal,
    tokenName,
    tokenBooleanType,
    tokenEnd,
    tokenError,
    tokenDot,
    tokenExport,
    tokenFloat,
    tokenFunction,
    tokenInteger,
    tokenOther,
    tokenPattern,
    tokenString,
    tokenTemplate,
    tokenVoid,
    tokenWord,
} from "../tokens/terminals.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type owned, move, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { Children, type Completions } from "../events/events.js";
import { otherForm, refusedForm } from "./left-out.js";
import type { Scanner } from "../tokens/scan.js";

export function keyword(scanner: Scanner, name: string): boolean {
    return scanner.kind().same(tokenWord) && scanner.decodedName() === null && scanner.wordIs(name);
}

export function reserved(scanner: Scanner): boolean {
    const length = scanner.wordLength();
    if (length === 2) {
        return scanner.wordIs("do") || scanner.wordIs("if") || scanner.wordIs("in");
    }
    if (length === 3) {
        return (
            scanner.wordIs("for") ||
            scanner.wordIs("let") ||
            scanner.wordIs("new") ||
            scanner.wordIs("try") ||
            scanner.wordIs("var")
        );
    }
    if (length === 4) {
        return (
            scanner.wordIs("case") ||
            scanner.wordIs("else") ||
            scanner.wordIs("enum") ||
            scanner.wordIs("eval") ||
            scanner.wordIs("null") ||
            scanner.wordIs("this") ||
            scanner.wordIs("true") ||
            scanner.wordIs("void") ||
            scanner.wordIs("with")
        );
    }
    if (length === 5) {
        return (
            scanner.wordIs("await") ||
            scanner.wordIs("break") ||
            scanner.wordIs("catch") ||
            scanner.wordIs("class") ||
            scanner.wordIs("const") ||
            scanner.wordIs("false") ||
            scanner.wordIs("super") ||
            scanner.wordIs("throw") ||
            scanner.wordIs("while") ||
            scanner.wordIs("yield")
        );
    }
    if (length === 6) {
        return (
            scanner.wordIs("delete") ||
            scanner.wordIs("export") ||
            scanner.wordIs("import") ||
            scanner.wordIs("public") ||
            scanner.wordIs("return") ||
            scanner.wordIs("static") ||
            scanner.wordIs("switch") ||
            scanner.wordIs("typeof")
        );
    }
    if (length === 7) {
        return (
            scanner.wordIs("default") ||
            scanner.wordIs("extends") ||
            scanner.wordIs("finally") ||
            scanner.wordIs("package") ||
            scanner.wordIs("private")
        );
    }
    if (length === 8) {
        return scanner.wordIs("continue") || scanner.wordIs("debugger") || scanner.wordIs("function");
    }
    if (length === 9) {
        return scanner.wordIs("arguments") || scanner.wordIs("interface") || scanner.wordIs("protected");
    }
    if (length === 10) {
        return scanner.wordIs("implements") || scanner.wordIs("instanceof");
    }
    return false;
}

export function word(kind: Terminal): boolean {
    return (
        kind.same(tokenWord) ||
        kind.same(tokenFunction) ||
        kind.same(tokenExport) ||
        kind.same(tokenVoid) ||
        kind.same(tokenBooleanType)
    );
}

// A name, or a name behind the name of a module: `n.File`. The text is null if it is written in the source in this form.
class WrittenName implements ImplicitlyCopyable {
    readonly span: Span;
    readonly text: string | null;

    constructor(span: Span, text: owned<string | null>) {
        this.span = span;
        this.text = text;
    }
}

export function readPointedName(
    scanner: mut<Scanner>,
    reports: mut<Reports>,
    production: Production,
): WrittenName | null {
    const span = scanner.span();
    const decoded = scanner.decodedName();
    const space = scanner.spelling();
    if (!scanner.scan(reports)) {
        return null;
    }
    if (!scanner.kind().same(tokenDot)) {
        return new WrittenName(span, decoded);
    }
    if (!scanner.scan(reports)) {
        return null;
    }
    if (!word(scanner.kind())) {
        failure(scanner, reports, "BindingName", production);
        return null;
    }
    let text = createText();
    appendText(text, space);
    appendText(text, ".");
    appendText(text, scanner.spelling());
    const whole = scanner.range(span.start(), scanner.end());
    return scanner.scan(reports) ? new WrittenName(whole, finishText(text)) : null;
}

export function memberBinding(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) {
        return failure(scanner, reports, "BindingName", "BindingName");
    }
    events.text(bindingNameRole, scanner.span(), scanner.decodedName());
    return scanner.scan(reports);
}

// A selection in an expression or a qualified static input.
export function selection(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const receiver = events.at(events.count() - 1);
    const first = events.count() - receiver.width;
    if (!reports.admitNodes(chargeExpression, 2, scanner.span()) || !scanner.scan(reports)) {
        return false;
    }
    const finish = scanner.end();
    if (!word(scanner.kind())) {
        return failure(scanner, reports, "BindingName", "Expression");
    }
    events.text(memberNameRole, scanner.span(), scanner.decodedName());
    if (!scanner.scan(reports)) {
        return false;
    }
    const parts = new Children(events, first);
    const data = new Member(parts.at(0), parts.at(1));
    events.close(move(data), scanner.range(receiver.span.start(), finish), first);
    return true;
}

// The token there. A text, a number or the end of the file is not repeated.
function found(scanner: Scanner): Actual {
    const kind = scanner.kind();
    const name = tokenName(kind);
    const outside =
        kind.same(tokenString) ||
        kind.same(tokenInteger) ||
        kind.same(tokenFloat) ||
        kind.same(tokenTemplate) ||
        kind.same(tokenPattern) ||
        kind.same(tokenEnd);
    return outside ? name : new Term(name, scanner.raw(scanner.span()));
}

export function unsupported(scanner: Scanner, reports: mut<Reports>, production: Production): boolean {
    return rejected(scanner, reports, production, null);
}

function rejected(
    scanner: Scanner,
    reports: mut<Reports>,
    production: Production,
    expected: Expectation | null,
): boolean {
    if (!scanner.kind().same(tokenError)) {
        reports.report(
            Finding.unsupported(scanner.span(), production, found(scanner), refusedForm(scanner, production, expected)),
        );
    }
    return false;
}

export function failure(
    scanner: Scanner,
    reports: mut<Reports>,
    expected: Expectation,
    production: Production,
): boolean {
    const kind = scanner.kind();
    if (kind.same(tokenOther)) {
        return rejected(scanner, reports, production, expected);
    }
    if (!kind.same(tokenError)) {
        const instead = otherForm(scanner, expected, production);
        reports.report(
            instead === null
                ? Finding.difference(issueSYN03, scanner.span(), null, expected, found(scanner))
                : Finding.advised(
                      new Advice(issueSYN03.diagnostic, expected, found(scanner), instead),
                      scanner.span(),
                      null,
                  ),
        );
    }
    return false;
}

export function binding(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) {
        return failure(scanner, reports, "BindingName", "BindingName");
    }
    const name = scanner.span();
    if (reserved(scanner)) {
        if (reports.report(Finding.expectedName(issueSYN05, name, null, "BindingName", scanner.spelling()))) {
            scanner.scan(reports);
        }
        return false;
    }
    events.text(bindingNameRole, name, scanner.decodedName());
    return scanner.scan(reports);
}
