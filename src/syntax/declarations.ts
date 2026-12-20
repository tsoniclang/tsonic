import { Finding, type Reports } from "../model/issues.js";
import type { UnitSource } from "../model/project.js";
import { Span } from "../model/span.js";
import type { Expectation, Production, TokenKind } from "../model/token.js";
import type { mut, uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";
import { Scanner } from "./scan.js";
import { SyntaxBuilder, type Syntax } from "./tree.js";

function reserved(text: SourceText, start: uint32, end: uint32): boolean {
    switch (end - start) {
        case 2: return text.matches(start, end, "do")
            || text.matches(start, end, "if")
            || text.matches(start, end, "in");
        case 3: return text.matches(start, end, "for")
            || text.matches(start, end, "let")
            || text.matches(start, end, "new")
            || text.matches(start, end, "try")
            || text.matches(start, end, "var");
        case 4: return text.matches(start, end, "case")
            || text.matches(start, end, "else")
            || text.matches(start, end, "enum")
            || text.matches(start, end, "eval")
            || text.matches(start, end, "null")
            || text.matches(start, end, "this")
            || text.matches(start, end, "true")
            || text.matches(start, end, "void")
            || text.matches(start, end, "with");
        case 5: return text.matches(start, end, "await")
            || text.matches(start, end, "break")
            || text.matches(start, end, "catch")
            || text.matches(start, end, "class")
            || text.matches(start, end, "const")
            || text.matches(start, end, "false")
            || text.matches(start, end, "super")
            || text.matches(start, end, "throw")
            || text.matches(start, end, "while")
            || text.matches(start, end, "yield");
        case 6: return text.matches(start, end, "delete")
            || text.matches(start, end, "export")
            || text.matches(start, end, "import")
            || text.matches(start, end, "public")
            || text.matches(start, end, "return")
            || text.matches(start, end, "static")
            || text.matches(start, end, "switch")
            || text.matches(start, end, "typeof");
        case 7: return text.matches(start, end, "default")
            || text.matches(start, end, "extends")
            || text.matches(start, end, "finally")
            || text.matches(start, end, "package")
            || text.matches(start, end, "private");
        case 8: return text.matches(start, end, "continue")
            || text.matches(start, end, "debugger")
            || text.matches(start, end, "function");
        case 9: return text.matches(start, end, "arguments")
            || text.matches(start, end, "interface")
            || text.matches(start, end, "protected");
        case 10: return text.matches(start, end, "implements")
            || text.matches(start, end, "instanceof");
        default: return false;
    }
}

function word(kind: TokenKind): boolean {
    return kind === "Word" || kind === "Function" || kind === "Export" || kind === "Void" || kind === "BooleanType";
}

class Parser {
    private readonly text: SourceText;
    private scanner: Scanner;
    private builder: SyntaxBuilder;
    private complete = true;
    private inside = false;

    constructor(unit: UnitSource) {
        this.text = unit.text();
        this.scanner = new Scanner(this.text);
        this.builder = new SyntaxBuilder(unit);
    }

    parse(this: mut<Parser>, reports: mut<Reports>): Syntax | null {
        if (!this.scanner.scan(reports)) return null;
        while (this.scanner.kind() !== "End") {
            this.inside = false;
            if (this.declaration(reports)) {
                if (!this.scanner.scan(reports)) return null;
            } else {
                if (reports.stopped()) return null;
                this.complete = false;
                if (!this.recover(reports)) break;
            }
        }
        if (reports.stopped()) return null;
        return this.builder.finish(this.scanner.finish(), this.complete);
    }

    private span(): Span { return new Span(this.scanner.start(), this.scanner.end()); }

    private failure(reports: mut<Reports>, expected: Expectation, production: Production, unsupported: boolean): false {
        const kind = this.scanner.kind();
        if (kind !== "Error") {
            const finding = unsupported || kind === "Other"
                ? Finding.unsupported(this.span(), production, kind)
                : Finding.token(this.span(), expected, kind);
            reports.report(finding);
        }
        return false;
    }

    private declaration(this: mut<Parser>, reports: mut<Reports>): boolean {
        const scanner = this.scanner;
        const start = scanner.start();
        const exported = scanner.kind() === "Export";
        if (exported && !scanner.scan(reports)) return false;
        if (scanner.kind() !== "Function") {
            return this.failure(reports, "Function", "Declaration", scanner.kind() !== "End");
        }
        if (!scanner.scan(reports)) return false;
        if (!word(scanner.kind())) return this.failure(reports, "BindingName", "BindingName", false);
        const name = this.span();
        if (reserved(this.text, name.start(), name.end())) {
            const spelling = this.text.slice(name.start(), name.end());
            if (spelling === null) throw new Error("Invalid reserved name");
            reports.report(Finding.reserved(name, spelling));
            return false;
        }
        if (!scanner.scan(reports)) return false;
        if (scanner.kind() !== "LParen") {
            const prefix = scanner.kind() === "Other" && scanner.start() === name.end()
                && !this.text.matches(scanner.start(), scanner.end(), "<");
            return this.failure(reports, "LParen", prefix ? "BindingName" : "Parameters", false);
        }
        if (!scanner.scan(reports)) return false;
        if (scanner.kind() !== "RParen") {
            return this.failure(reports, "RParen", "Parameters", word(scanner.kind()) || scanner.kind() === "LBrace");
        }
        if (!scanner.scan(reports)) return false;
        if (scanner.kind() !== "Colon") return this.failure(reports, "Colon", "Result", false);
        if (!scanner.scan(reports)) return false;
        const resultKind = scanner.kind();
        if (resultKind !== "Void" && resultKind !== "BooleanType") {
            return this.failure(reports, "Result", "Result", word(resultKind) || resultKind === "LParen");
        }
        const result = this.span();
        if (!scanner.scan(reports)) return false;
        if (scanner.kind() === "Semicolon" || scanner.kind() === "End") {
            reports.report(Finding.missingBody(this.span(), name));
            return false;
        }
        if (scanner.kind() !== "LBrace") return this.failure(reports, "LBrace", "Block", false);
        this.inside = true;
        const blockStart = scanner.start();
        if (!scanner.scan(reports)) return false;
        if (scanner.kind() !== "RBrace") return this.failure(reports, "RBrace", "Block", scanner.kind() !== "End");
        return this.builder.appendFunction(exported, new Span(start, scanner.end()), name, result,
            resultKind === "Void" ? "VoidType" : "BooleanType", new Span(blockStart, scanner.end()), reports);
    }

    private recover(this: mut<Parser>, reports: mut<Reports>): boolean {
        let depth: uint32 = this.inside ? 1 : 0;
        while (true) {
            const kind = this.scanner.kind();
            if (kind === "End" || kind === "Other") return false;
            if (depth === 0 && (kind === "Export" || kind === "Function")) return true;
            if (depth === 0 && kind === "Semicolon") return this.scanner.scan(reports);
            if (kind === "LBrace") depth++;
            if (kind === "RBrace") {
                if (depth > 0) depth--;
                if (depth === 0) return this.scanner.scan(reports);
            }
            if (!this.scanner.scan(reports)) return false;
        }
    }
}

export function parseModule(unit: UnitSource, reports: mut<Reports>): Syntax | null {
    if (!reports.admitNodes(1, new Span(0, 0))) return null;
    return new Parser(unit).parse(reports);
}
