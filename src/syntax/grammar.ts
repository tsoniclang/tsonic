import { memberNameRole, bindingNameRole } from "./leaves.js";
import { issueSYN03, issueSYN05 } from "../diagnostics/codes.js";
import { type Expectation, type Production } from "../platform/vocabulary.js";
import { type Terminal, tokenName, tokenBooleanType, tokenError, tokenDot, tokenExport, tokenFunction, tokenOther,
    tokenVoid, tokenWord } from "./terminals.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { type ImplicitlyCopyable, type mut } from "../platform/core.js";
import { appendText, createText, finishText } from "../platform/unicode.js";
import { type Completions } from "./events.js";
import type { Scanner } from "./scan.js";

export function keyword(scanner: Scanner, name: string): boolean {
    return scanner.kind().same(tokenWord) && scanner.decodedName() === null && scanner.wordIs(name);
}

export function reserved(scanner: Scanner): boolean {
    const length = scanner.wordLength();
    if (length === 2) {
        return scanner.wordIs("do") || scanner.wordIs("if") || scanner.wordIs("in");
    }
    if (length === 3) {
        return scanner.wordIs("for") || scanner.wordIs("let") || scanner.wordIs("new")
            || scanner.wordIs("try") || scanner.wordIs("var");
    }
    if (length === 4) {
        return scanner.wordIs("case") || scanner.wordIs("else") || scanner.wordIs("enum")
            || scanner.wordIs("eval") || scanner.wordIs("null") || scanner.wordIs("this")
            || scanner.wordIs("true") || scanner.wordIs("void") || scanner.wordIs("with");
    }
    if (length === 5) {
        return scanner.wordIs("await") || scanner.wordIs("break") || scanner.wordIs("catch")
            || scanner.wordIs("class") || scanner.wordIs("const") || scanner.wordIs("false")
            || scanner.wordIs("super") || scanner.wordIs("throw") || scanner.wordIs("while")
            || scanner.wordIs("yield");
    }
    if (length === 6) {
        return scanner.wordIs("delete") || scanner.wordIs("export") || scanner.wordIs("import")
            || scanner.wordIs("public") || scanner.wordIs("return") || scanner.wordIs("static")
            || scanner.wordIs("switch") || scanner.wordIs("typeof");
    }
    if (length === 7) {
        return scanner.wordIs("default") || scanner.wordIs("extends") || scanner.wordIs("finally")
            || scanner.wordIs("package") || scanner.wordIs("private");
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
    return kind.same(tokenWord) || kind.same(tokenFunction) || kind.same(tokenExport)
        || kind.same(tokenVoid) || kind.same(tokenBooleanType);
}

// A name, or a name behind the name of a module: `n.File`. The text is null if it is written in the source in this form.
class WrittenName implements ImplicitlyCopyable {
    readonly span: Span;
    readonly text: string | null;

    constructor(span: Span, text: string | null) {
        this.span = span;
        this.text = text;
    }
}

export function readPointedName(scanner: mut<Scanner>, reports: mut<Reports>, production: Production): WrittenName | null {
    const span = scanner.span();
    const decoded = scanner.decodedName();
    const space = scanner.spelling();
    if (!scanner.scan(reports)) return null;
    if (!scanner.kind().same(tokenDot)) return new WrittenName(span, decoded);
    if (!scanner.scan(reports)) return null;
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
    if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "BindingName");
    events.text(bindingNameRole, scanner.span(), scanner.decodedName());
    return scanner.scan(reports);
}

export function memberName(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "Expression");
    events.text(memberNameRole, scanner.span(), scanner.decodedName());
    return scanner.scan(reports);
}

export function unsupported(scanner: Scanner, reports: mut<Reports>, production: Production): boolean {
    if (!scanner.kind().same(tokenError)) {
        reports.report(Finding.unsupported(scanner.span(), production, tokenName(scanner.kind())));
    }
    return false;
}

export function failure(scanner: Scanner, reports: mut<Reports>, expected: Expectation, production: Production): boolean {
    const kind = scanner.kind();
    if (kind.same(tokenOther)) return unsupported(scanner, reports, production);
    if (!kind.same(tokenError)) {
        reports.report(Finding.difference(issueSYN03, scanner.span(), null, expected, tokenName(kind)));
    }
    return false;
}

export function binding(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "BindingName");
    const name = scanner.span();
    if (reserved(scanner)) {
        if (reports.report(Finding.expectedName(issueSYN05, name, null, "BindingName", scanner.spelling()))) scanner.scan(reports);
        return false;
    }
    events.text(bindingNameRole, name, scanner.decodedName());
    return scanner.scan(reports);
}
