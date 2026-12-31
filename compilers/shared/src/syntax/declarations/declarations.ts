import {
    routineFunction,
    contractClass,
    contractExternalClass,
    contractInterface,
    moduleImport,
    moduleTypeImport,
    moduleExportList,
    moduleTypeExport,
    sequenceImplements,
} from "../tokens/declaration-roles.js";
import { sequence } from "../events/type-data.js";
import { plain } from "../events/declaration-data.js";
import { TypeAlias, Contract, ContractHeader } from "../nodes/declaration.js";
import { Members, Opening } from "./members.js";
import { Call } from "../nodes/expression.js";
import { issueATTR01, issueBIND01, issueSYN05 } from "../../diagnostics/codes.js";
import { chargeClass, chargeModule, chargeType } from "../../diagnostics/dimensions.js";
import {
    tokenAssign,
    tokenAt,
    tokenComma,
    tokenLParen,
    tokenDot,
    tokenEnd,
    tokenExport,
    tokenFunction,
    tokenLBrace,
    tokenLBracket,
    tokenLess,
    tokenRBrace,
    tokenSemicolon,
    tokenStar,
    tokenWord,
} from "../tokens/terminals.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { SourceCursor } from "../../source/cursor.js";
import type { UnitSource } from "../../source/project.js";
import { Span } from "../../source/span.js";
import { is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Child } from "../nodes/children.js";
import { Children, Completions } from "../events/events.js";
import { binding, failure, unsupported, keyword, reserved, word } from "../grammar/grammar.js";
import { readModuleList } from "../grammar/modules.js";
import { builtin, readBound, readType, typeParameters } from "../grammar/types.js";
import { createList } from "../../platform/list.js";
import { type Lexeme, Scanner } from "../tokens/scan.js";
import { Skim } from "../grammar/skim.js";
import { readConstant, readDirective } from "./statements.js";
import { SyntaxBuilder } from "../events/builder.js";
import type { FileTree } from "../events/file-tree.js";
import { FunctionModifier } from "../tokens/modifier.js";
import { ParsedFile } from "../events/file.js";

class Parser {
    private scanner: Scanner;
    // Only the headers of this file count.
    private readonly headers: boolean;

    constructor(unit: UnitSource, cursor: mut<SourceCursor>) {
        this.headers = unit.form();
        this.scanner = new Scanner(unit.key(), unit.text(), cursor);
    }

    parse(this: owned<Parser>, unit: owned<UnitSource>, reports: mut<Reports>): FileTree | null {
        let builder = new SyntaxBuilder();
        this.scanner.comments = createList<Span>();
        if (reports.inspecting) {
            this.scanner.lexemes = createList<Lexeme>();
        }
        let complete = true;
        if (!this.scanner.scan(reports)) {
            return null;
        }
        while (!this.scanner.kind().same(tokenEnd)) {
            if (!this.declaration(builder, reports)) {
                if (reports.stopped()) {
                    return null;
                }
                complete = false;
                if (!this.recover(reports)) {
                    break;
                }
            }
        }
        if (reports.stopped()) {
            return null;
        }
        let tree = builder.finish(move(unit), complete, reports);
        if (tree !== null) {
            tree.comments = move(this.scanner.comments);
            this.scanner.comments = null;
        }
        if (tree !== null && reports.inspecting) {
            this.scanner.finishTokens();
            tree.lexemes = move(this.scanner.lexemes);
            this.scanner.lexemes = null;
        }
        return move(tree);
    }

    private typeHead(this: mut<Parser>, events: mut<Completions>, reports: mut<Reports>): boolean {
        if (builtin(this.scanner) !== null) {
            const issue = Finding.expectedName(
                issueSYN05,
                this.scanner.span(),
                null,
                "BindingName",
                this.scanner.spelling(),
            );
            if (reports.report(move(issue))) {
                this.scanner.scan(reports);
            }
            return false;
        }
        return binding(this.scanner, events, reports);
    }

    private alias(
        this: mut<Parser>,
        builder: mut<SyntaxBuilder>,
        start: uint32,
        exported: boolean,
        reports: mut<Reports>,
    ): boolean {
        let events = new Completions();
        const name = events.nextChild(0);
        if (!this.typeHead(events, reports)) {
            return false;
        }
        const types = this.scanner.kind().same(tokenLess) ? events.nextChild(0) : null;
        if (types !== null && !typeParameters(this.scanner, events, true, reports)) {
            return false;
        }
        if (!this.scanner.kind().same(tokenAssign)) {
            return failure(this.scanner, reports, "Assign", "TypeAlias");
        }
        if (!this.scanner.scan(reports) || !readType(this.scanner, events, reports, "TypeAlias", 0)) {
            return false;
        }
        const terminated = this.scanner.kind().same(tokenSemicolon);
        if (!terminated && !this.scanner.kind().same(tokenEnd) && !this.scanner.lineBefore()) {
            return failure(this.scanner, reports, "Semicolon", "TypeAlias");
        }
        const end = terminated ? this.scanner.end() : events.lastEnd();
        const data = new TypeAlias(name, types, new Children(events, 0).last(), exported);
        events.close(move(data), this.scanner.range(start, end), 0);
        if (!builder.appendItem(move(events), reports)) {
            return false;
        }
        return !terminated || this.scanner.scan(reports);
    }

    private implementations(this: mut<Parser>, events: mut<Completions>, reports: mut<Reports>): boolean {
        const first = events.count();
        const start = this.scanner.start();
        if (!reports.admitNodes(chargeClass, 1, this.scanner.span())) {
            return false;
        }
        while (true) {
            if (!this.scanner.scan(reports)) {
                return false;
            }
            if (!this.scanner.kind().same(tokenWord) || reserved(this.scanner) || builtin(this.scanner) !== null) {
                return failure(this.scanner, reports, "Type", "Class");
            }
            if (!reports.admitNodes(chargeType, 1, this.scanner.span())) {
                return false;
            }
            if (!readBound(this.scanner, events, reports, "Constraint", 0)) {
                return false;
            }
            if (!this.scanner.kind().same(tokenComma)) {
                break;
            }
        }
        const end = events.lastEnd();
        const data = sequence(new Children(events, first), sequenceImplements);
        events.close(move(data), this.scanner.range(start, end), first);
        return true;
    }

    private aggregate(
        this: mut<Parser>,
        builder: mut<SyntaxBuilder>,
        start: uint32,
        leadingExport: boolean,
        external: boolean,
        reports: mut<Reports>,
    ): boolean {
        let exported = leadingExport;
        let events = new Completions();
        const contract = keyword(this.scanner, "interface");
        const form = contract ? "Interface" : "Class";
        let decorator: Child | null = null;
        if (this.scanner.kind().same(tokenAt)) {
            decorator = events.nextChild(0);
            let reader = new Members(this.scanner, false, this.headers);
            const site = reader.decorator(events, reports);
            if (site === null) {
                return false;
            }
            if (!exported && this.scanner.kind().same(tokenExport)) {
                exported = true;
                if (!this.scanner.scan(reports)) {
                    return false;
                }
            }
            if (this.scanner.kind().same(tokenAt)) {
                reports.report(Finding.plain(issueBIND01, this.scanner.span(), site));
                return false;
            }
            if (!keyword(this.scanner, "class")) {
                return unsupported(this.scanner, reports, "Decorator");
            }
        }
        if (!this.scanner.scan(reports)) {
            return false;
        }
        if (contract && this.scanner.lineBefore()) {
            return failure(this.scanner, reports, "BindingName", "Interface");
        }
        const name = events.nextChild(0);
        if (!this.typeHead(events, reports)) {
            return false;
        }
        const types = this.scanner.kind().same(tokenLess) ? events.nextChild(0) : null;
        if (types !== null && !typeParameters(this.scanner, events, true, reports)) {
            return false;
        }
        const claims = !contract && keyword(this.scanner, "implements") ? events.nextChild(0) : null;
        if (claims !== null && !this.implementations(events, reports)) {
            return false;
        }
        const head = new ContractHeader(decorator, name, types, claims);
        const first = events.rootCount();
        if (!this.scanner.kind().same(tokenLBrace)) {
            return failure(this.scanner, reports, "LBrace", form);
        }
        if (!this.scanner.scan(reports)) {
            return false;
        }
        while (!this.scanner.kind().same(tokenRBrace)) {
            const token = this.scanner.kind();
            const marked = token.same(tokenLBracket) || (!contract && (token.same(tokenAt) || token.same(tokenStar)));
            if (!marked && !word(token)) {
                if (!this.scanner.kind().same(tokenEnd)) {
                    return unsupported(this.scanner, reports, form);
                }
                return failure(this.scanner, reports, "RBrace", form);
            }
            let members = new Members(this.scanner, external, this.headers);
            if (contract) {
                if (!members.requirement(events, reports)) {
                    return false;
                }
            } else if (!members.member(events, reports)) {
                return false;
            }
        }
        const members = new Children(events, 0).from(first);
        const data = new Contract(
            contract ? contractInterface : external ? contractExternalClass : contractClass,
            head,
            members,
            exported,
            false,
        );
        events.close(move(data), this.scanner.range(start, this.scanner.end()), 0);
        return builder.appendItem(move(events), reports) && this.scanner.scan(reports);
    }

    // The name of the module directive can be imported under another name.
    private directive(this: mut<Parser>): boolean {
        if (!this.scanner.kind().same(tokenWord)) {
            return false;
        }
        const start = this.scanner.bookmark();
        const call =
            this.scanner.preview() && (this.scanner.kind().same(tokenLParen) || this.scanner.kind().same(tokenDot));
        this.scanner.restore(start);
        return call;
    }

    private declaration(this: mut<Parser>, builder: mut<SyntaxBuilder>, reports: mut<Reports>): boolean {
        const start = this.scanner.start();
        if (keyword(this.scanner, "import")) {
            if (!this.scanner.scan(reports)) {
                return false;
            }
            const types = keyword(this.scanner, "type");
            if (types && !this.scanner.scan(reports)) {
                return false;
            }
            return readModuleList(this.scanner, builder, start, types ? moduleTypeImport : moduleImport, reports);
        }
        if (this.directive()) {
            let events = new Completions();
            if (!readDirective(this.scanner, events, reports)) {
                return false;
            }
            const root = events.at(events.count() - 1);
            if (!is<Call>(root.data)) {
                reports.report(Finding.plain(issueATTR01, root.span, null));
                return false;
            }
            if (!builder.appendItem(move(events), reports)) {
                return false;
            }
            if (this.scanner.kind().same(tokenSemicolon)) {
                return this.scanner.scan(reports);
            }
            return (
                this.scanner.lineBefore() ||
                this.scanner.kind().same(tokenEnd) ||
                failure(this.scanner, reports, "Semicolon", "Declaration")
            );
        }
        const exported = this.scanner.kind().same(tokenExport);
        if (exported && !this.scanner.scan(reports)) {
            return false;
        }
        if (keyword(this.scanner, "interface") || keyword(this.scanner, "class") || this.scanner.kind().same(tokenAt)) {
            return this.aggregate(builder, start, exported, false, reports);
        }
        if (keyword(this.scanner, "const")) {
            let events = new Completions();
            return (
                readConstant(this.scanner, events, start, exported, reports) &&
                builder.appendItem(move(events), reports)
            );
        }
        const types = keyword(this.scanner, "type");
        if (types && !this.scanner.scan(reports)) {
            return false;
        }
        if (exported && (this.scanner.kind().same(tokenLBrace) || this.scanner.kind().same(tokenStar))) {
            return readModuleList(this.scanner, builder, start, types ? moduleTypeExport : moduleExportList, reports);
        }
        if (types) {
            if (this.scanner.lineBefore()) {
                return failure(this.scanner, reports, "BindingName", "Declaration");
            }
            return this.alias(builder, start, exported, reports);
        }
        return this.functionItem(builder, start, exported, reports);
    }

    private functionItem(
        this: mut<Parser>,
        builder: mut<SyntaxBuilder>,
        start: uint32,
        exported: boolean,
        reports: mut<Reports>,
    ): boolean {
        const external = keyword(this.scanner, "declare");
        let mark: Span | null = null;
        if (external || keyword(this.scanner, "async")) {
            if (!external) {
                mark = this.scanner.span();
            }
            if (!this.scanner.scan(reports)) {
                return false;
            }
            if (this.scanner.lineBefore()) {
                return failure(this.scanner, reports, "Function", "Declaration");
            }
        }
        if (external && keyword(this.scanner, "class")) {
            return this.aggregate(builder, start, exported, true, reports);
        }
        if (!this.scanner.kind().same(tokenFunction)) {
            if (!this.scanner.kind().same(tokenEnd)) {
                return unsupported(this.scanner, reports, "Declaration");
            }
            return failure(this.scanner, reports, "Function", "Declaration");
        }
        if (!this.scanner.scan(reports)) {
            return false;
        }
        const star = !external && this.scanner.kind().same(tokenStar) ? this.scanner.span() : null;
        if (star !== null && !this.scanner.scan(reports)) {
            return false;
        }
        const modifier = mark === null && star === null ? null : new FunctionModifier(mark, star);
        let events = new Completions();
        const name = this.scanner.span();
        if (!binding(this.scanner, events, reports)) {
            return false;
        }
        let reader = new Members(this.scanner, external, this.headers);
        if (
            !reader.callable(routineFunction, new Opening(start, 0, plain, exported, modifier), name, events, reports)
        ) {
            return false;
        }
        if (!builder.appendItem(move(events), reports)) {
            return false;
        }
        return (external && !this.scanner.kind().same(tokenSemicolon)) || this.scanner.scan(reports);
    }

    // A contextual name in an input or type argument can look like a declaration keyword.
    private beginsItem(this: mut<Parser>): boolean {
        const kind = this.scanner.kind();
        if (
            kind.same(tokenExport) ||
            kind.same(tokenFunction) ||
            kind.same(tokenAt) ||
            keyword(this.scanner, "const") ||
            keyword(this.scanner, "import") ||
            keyword(this.scanner, "class")
        ) {
            return true;
        }
        if (
            !keyword(this.scanner, "type") &&
            !keyword(this.scanner, "interface") &&
            !keyword(this.scanner, "async") &&
            !keyword(this.scanner, "declare")
        ) {
            return false;
        }
        const next = this.scanner.followingWord();
        return next !== null && !next.lineBefore && word(next.terminal);
    }

    // A closing brace can still be followed by the path of an import or export.
    // Resume only at a declaration start or after a top-level semicolon.
    private recover(this: mut<Parser>, reports: mut<Reports>): boolean {
        this.scanner.leaveTemplates();
        let skim = new Skim(false);
        while (!this.scanner.kind().same(tokenEnd)) {
            if (this.scanner.braces === 0) {
                if (this.beginsItem()) {
                    return true;
                }
                if (this.scanner.kind().same(tokenSemicolon)) {
                    return this.scanner.scan(reports);
                }
            }
            skim.pass(this.scanner);
            if (!this.scanner.scan(reports)) {
                return false;
            }
        }
        return false;
    }
}

export function parseModule(unit: owned<UnitSource>, reports: mut<Reports>): ParsedFile | null {
    if (!reports.admitNodes(chargeModule, 1, new Span(unit.key(), 0, 0))) {
        return null;
    }
    let cursor = new SourceCursor(unit.text());
    const rows = new Parser(unit, cursor).parse(move(unit), reports);
    if (rows === null) {
        return null;
    }
    while (cursor.read() !== null) {
        continue;
    }
    return new ParsedFile(move(rows), move(cursor));
}
