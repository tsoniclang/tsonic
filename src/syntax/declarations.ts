import { Finding, type Reports } from "../model/issues.js";
import type { UnitSource } from "../model/project.js";
import { Span } from "../model/span.js";
import type { Expectation, Production, TokenKind } from "../model/token.js";
import type { mut, uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import { Completions } from "./events.js";
import { Scanner } from "./scan.js";
import { SyntaxBuilder, type Syntax } from "./tree.js";

function reserved(scanner: Scanner): boolean {
    switch (scanner.wordLength()) {
        case 2: return scanner.wordIs("do")
            || scanner.wordIs("if")
            || scanner.wordIs("in");
        case 3: return scanner.wordIs("for")
            || scanner.wordIs("let")
            || scanner.wordIs("new")
            || scanner.wordIs("try")
            || scanner.wordIs("var");
        case 4: return scanner.wordIs("case")
            || scanner.wordIs("else")
            || scanner.wordIs("enum")
            || scanner.wordIs("eval")
            || scanner.wordIs("null")
            || scanner.wordIs("this")
            || scanner.wordIs("true")
            || scanner.wordIs("void")
            || scanner.wordIs("with");
        case 5: return scanner.wordIs("await")
            || scanner.wordIs("break")
            || scanner.wordIs("catch")
            || scanner.wordIs("class")
            || scanner.wordIs("const")
            || scanner.wordIs("false")
            || scanner.wordIs("super")
            || scanner.wordIs("throw")
            || scanner.wordIs("while")
            || scanner.wordIs("yield");
        case 6: return scanner.wordIs("delete")
            || scanner.wordIs("export")
            || scanner.wordIs("import")
            || scanner.wordIs("public")
            || scanner.wordIs("return")
            || scanner.wordIs("static")
            || scanner.wordIs("switch")
            || scanner.wordIs("typeof");
        case 7: return scanner.wordIs("default")
            || scanner.wordIs("extends")
            || scanner.wordIs("finally")
            || scanner.wordIs("package")
            || scanner.wordIs("private");
        case 8: return scanner.wordIs("continue")
            || scanner.wordIs("debugger")
            || scanner.wordIs("function");
        case 9: return scanner.wordIs("arguments")
            || scanner.wordIs("interface")
            || scanner.wordIs("protected");
        case 10: return scanner.wordIs("implements")
            || scanner.wordIs("instanceof");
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
    private groups: Uint32Vector;
    private complete = true;
    private inside = false;

    constructor(unit: UnitSource) {
        this.text = unit.text();
        this.scanner = new Scanner(this.text);
        this.builder = new SyntaxBuilder(unit);
        this.groups = new Uint32Vector(this.text.length);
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
        const start = this.scanner.start();
        const exported = this.scanner.kind() === "Export";
        if (exported && !this.scanner.scan(reports)) return false;
        if (this.scanner.kind() !== "Function") {
            return this.failure(reports, "Function", "Declaration", this.scanner.kind() !== "End");
        }
        if (!this.scanner.scan(reports)) return false;
        if (!word(this.scanner.kind())) return this.failure(reports, "BindingName", "BindingName", false);
        const name = this.span();
        const decoded = this.scanner.decodedName();
        if (reserved(this.scanner)) {
            const spelling = decoded ?? this.text.slice(name.start(), name.end());
            if (spelling === null) throw new Error("Invalid reserved name");
            if (reports.report(Finding.reserved(name, spelling))) this.scanner.scan(reports);
            return false;
        }
        if (!this.scanner.scan(reports)) return false;
        if (this.scanner.kind() !== "LParen") {
            const prefix = this.scanner.kind() === "Other" && this.scanner.start() === name.end();
            return this.failure(reports, "LParen", prefix ? "BindingName" : "Parameters", this.scanner.kind() === "Less");
        }
        if (!this.scanner.scan(reports)) return false;
        if (this.scanner.kind() !== "RParen") {
            return this.failure(reports, "RParen", "Parameters", word(this.scanner.kind()) || this.scanner.kind() === "LBrace");
        }
        if (!this.scanner.scan(reports)) return false;
        if (this.scanner.kind() !== "Colon") return this.failure(reports, "Colon", "Result", false);
        if (!this.scanner.scan(reports)) return false;
        const events = new Completions();
        events.name(name, decoded);
        if (!this.result(events, reports)) return false;
        if (this.scanner.kind() === "Semicolon" || this.scanner.kind() === "End") {
            reports.report(Finding.missingBody(this.span(), name));
            return false;
        }
        if (this.scanner.kind() !== "LBrace") return this.failure(reports, "LBrace", "Block", false);
        this.inside = true;
        const blockStart = this.scanner.start();
        if (!this.scanner.scan(reports)) return false;
        if (this.scanner.kind() !== "RBrace") return this.failure(reports, "RBrace", "Block", this.scanner.kind() !== "End");
        events.leaf("Block", new Span(blockStart, this.scanner.end()));
        events.close("Function", new Span(start, this.scanner.end()), 0);
        return this.builder.appendFunction(exported, events, reports);
    }

    private result(this: mut<Parser>, events: mut<Completions>, reports: mut<Reports>): boolean {
        const first = events.count();
        this.groups.clear();
        while (this.scanner.kind() === "LParen") {
            if (!reports.enterType(this.groups.count(), this.span())) return false;
            this.groups.append(this.scanner.start());
            if (!this.scanner.scan(reports)) return false;
        }
        const kind = this.scanner.kind();
        if (kind !== "Void" && kind !== "BooleanType") {
            return this.failure(reports, "Result", "Result", word(kind));
        }
        events.leaf(kind === "Void" ? "VoidType" : "BooleanType", this.span());
        if (!this.scanner.scan(reports)) return false;
        while (this.groups.count() !== 0) {
            if (this.scanner.kind() !== "RParen") return this.failure(reports, "RParen", "Result", false);
            events.close("GroupedType", new Span(this.groups.pop(), this.scanner.end()), first);
            if (!this.scanner.scan(reports)) return false;
        }
        return true;
    }

    private recover(this: mut<Parser>, reports: mut<Reports>): boolean {
        let depth: uint32 = this.inside ? 1 : 0;
        while (true) {
            const kind = this.scanner.kind();
            if (kind === "End" || kind === "Other") return false;
            if (depth === 0 && (kind === "Export" || kind === "Function")) return true;
            if (depth === 0 && kind === "Semicolon") return this.scanner.scan(reports);
            if (kind === "LBrace") depth += 1;
            if (kind === "RBrace") {
                if (depth > 0) depth -= 1;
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
