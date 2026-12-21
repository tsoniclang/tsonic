import { Finding, type Reports } from "../model/issues.js";
import type { Expectation, Production, TokenKind } from "../model/token.js";
import type { mut } from "../platform/core.js";
import type { Completions } from "./events.js";
import type { Scanner } from "./scan.js";

export function keyword(scanner: Scanner, name: string): boolean {
    return scanner.kind() === "Word" && scanner.decodedName() === null && scanner.wordIs(name);
}

export function reserved(scanner: Scanner): boolean {
    const length = scanner.wordLength();
    if (length === 2) {
        return scanner.wordIs("do")
            || scanner.wordIs("if")
            || scanner.wordIs("in");
    }
    if (length === 3) {
        return scanner.wordIs("for")
            || scanner.wordIs("let")
            || scanner.wordIs("new")
            || scanner.wordIs("try")
            || scanner.wordIs("var");
    }
    if (length === 4) {
        return scanner.wordIs("case")
            || scanner.wordIs("else")
            || scanner.wordIs("enum")
            || scanner.wordIs("eval")
            || scanner.wordIs("null")
            || scanner.wordIs("this")
            || scanner.wordIs("true")
            || scanner.wordIs("void")
            || scanner.wordIs("with");
    }
    if (length === 5) {
        return scanner.wordIs("await")
            || scanner.wordIs("break")
            || scanner.wordIs("catch")
            || scanner.wordIs("class")
            || scanner.wordIs("const")
            || scanner.wordIs("false")
            || scanner.wordIs("super")
            || scanner.wordIs("throw")
            || scanner.wordIs("while")
            || scanner.wordIs("yield");
    }
    if (length === 6) {
        return scanner.wordIs("delete")
            || scanner.wordIs("export")
            || scanner.wordIs("import")
            || scanner.wordIs("public")
            || scanner.wordIs("return")
            || scanner.wordIs("static")
            || scanner.wordIs("switch")
            || scanner.wordIs("typeof");
    }
    if (length === 7) {
        return scanner.wordIs("default")
            || scanner.wordIs("extends")
            || scanner.wordIs("finally")
            || scanner.wordIs("package")
            || scanner.wordIs("private");
    }
    if (length === 8) {
        return scanner.wordIs("continue")
            || scanner.wordIs("debugger")
            || scanner.wordIs("function");
    }
    if (length === 9) {
        return scanner.wordIs("arguments")
            || scanner.wordIs("interface")
            || scanner.wordIs("protected");
    }
    if (length === 10) {
        return scanner.wordIs("implements")
            || scanner.wordIs("instanceof");
    }
    return false;
}

export function word(kind: TokenKind): boolean {
    return kind === "Word" || kind === "Function" || kind === "Export" || kind === "Void" || kind === "BooleanType";
}

export function memberBinding(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "BindingName", false);
    events.text("BindingName", scanner.span(), scanner.decodedName());
    return scanner.scan(reports);
}

export function memberName(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "Expression", false);
    events.text("MemberName", scanner.span(), scanner.decodedName());
    return scanner.scan(reports);
}

export function failure(scanner: Scanner, reports: mut<Reports>, expected: Expectation, production: Production,
    unsupported: boolean): boolean {
    const kind = scanner.kind();
    if (kind !== "Error") {
        const finding = unsupported || kind === "Other"
            ? Finding.unsupported(scanner.span(), production, kind)
            : Finding.token(scanner.span(), expected, kind);
        reports.report(finding);
    }
    return false;
}

export function binding(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "BindingName", false);
    const name = scanner.span();
    if (reserved(scanner)) {
        if (reports.report(Finding.reserved(name, scanner.spelling()))) scanner.scan(reports);
        return false;
    }
    events.text("BindingName", name, scanner.decodedName());
    return scanner.scan(reports);
}
