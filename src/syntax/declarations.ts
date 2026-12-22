import { issueBIND01, issueSYN04, issueSYN05 } from "../diagnostics/codes.js";
import { chargeClass, chargeDecorator, chargeInterface, chargeModule, chargeParameter, chargeType } from "../diagnostics/charges.js";
import { type SyntaxForm, formClass, formConstructor, formDecorator, formDecoratorName, formExportList,
    formExternalFunction, formField, formFunction, formImplements, formImport, formInterface, formMethod,
    formOperatorBase, formOperatorKey, formParameter, formPrivate, formPublic, formReadonly, formReceiverName,
    formReceiverParameter, formRequirement, formStatic, formStaticMethod, formTypeAlias, formTypeExport,
    formTypeImport } from "./forms.js";
import { tokenAssign, tokenAt, tokenColon, tokenComma, tokenDot, tokenEnd, tokenExport, tokenFunction, tokenLBrace,
    tokenLBracket, tokenLParen, tokenLess, tokenOther, tokenRBrace, tokenRBracket, tokenRParen, tokenSemicolon,
    tokenStar, tokenWord } from "./terminals.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { SourceCursor } from "../source/cursor.js";
import type { SourceText } from "../platform/text.js";
import type { ModuleKey, UnitSource } from "../source/project.js";
import { Span } from "../source/span.js";
import { move, type mut, type owned, type uint32 } from "../platform/core.js";
import { Completions } from "./events.js";
import { binding, failure, keyword, memberBinding, reserved, word } from "./grammar.js";
import { readModuleList } from "./modules.js";
import { builtin, readBound, readResult, readType, typeParameters } from "./types.js";
import { Scanner } from "./scan.js";
import { readBlock, readConstant } from "./statements.js";
import { SyntaxBuilder } from "./builder.js";
import type { FileTree } from "./file-tree.js";
import { FunctionModifier } from "./modifier.js";
import { ParsedFile } from "./file.js";

function sameLineMember(scanner: mut<Scanner>): boolean {
    const next = scanner.followingWord();
    return next !== null && !next.lineBefore && (word(next.terminal) || next.terminal.same(tokenLBracket));
}

function staticMember(scanner: mut<Scanner>): boolean {
    const next = scanner.followingWord();
    return next !== null && (word(next.terminal) || next.terminal.same(tokenLBracket));
}

class Parser {
    private scanner: Scanner;
    private depth: uint32;

    constructor(key: ModuleKey, source: SourceText, cursor: mut<SourceCursor>) {
        this.depth = 0;
        this.scanner = new Scanner(key, source, cursor);
    }

    parse(this: owned<Parser>, builder: owned<SyntaxBuilder>, reports: mut<Reports>): FileTree | null {
        let complete = true;
        if (!this.scanner.scan(reports)) return null;
        while (!this.scanner.kind().same(tokenEnd)) {
            this.depth = 0;
            if (!this.declaration(builder, reports)) {
                if (reports.stopped()) return null;
                complete = false;
                if (!this.recover(reports)) break;
            }
        }
        if (reports.stopped()) return null;
        return move(builder).finish(complete, reports);
    }

    private parameters(this: mut<Parser>, events: mut<Completions>, receiver: boolean, reports: mut<Reports>): boolean {
        let firstSlot = true;
        while (!this.scanner.kind().same(tokenRParen)) {
            if (!word(this.scanner.kind())) {
                return failure(this.scanner, reports, "RParen", "Parameters", this.scanner.kind().same(tokenLBrace));
            }
            const first = events.count();
            const name = this.scanner.span();
            if (!reports.admitNodes(chargeParameter, 3, name)) return false;
            const self = firstSlot && receiver && keyword(this.scanner, "this");
            if (self) {
                events.text(formReceiverName, name, null);
                if (!this.scanner.scan(reports)) return false;
            } else if (!binding(this.scanner, events, reports)) return false;
            if (!this.scanner.kind().same(tokenColon)) return failure(this.scanner, reports, "Colon", "Parameters", false);
            if (!this.scanner.scan(reports) || !readType(this.scanner, events, reports, "Parameters", 0)) return false;
            const end = events.lastEnd();
            events.close(self ? formReceiverParameter : formParameter, this.scanner.range(name.start(), end), first);
            firstSlot = false;
            if (!this.scanner.kind().same(tokenComma)) break;
            if (!this.scanner.scan(reports)) return false;
        }
        if (!this.scanner.kind().same(tokenRParen)) return failure(this.scanner, reports, "RParen", "Parameters", false);
        return this.scanner.scan(reports);
    }

    private typeHead(this: mut<Parser>, events: mut<Completions>, reports: mut<Reports>): boolean {
        if (builtin(this.scanner) !== null) {
            const issue = Finding.expectedName(issueSYN05, this.scanner.span(), null, "BindingName", this.scanner.spelling());
            if (reports.report(move(issue))) this.scanner.scan(reports);
            return false;
        }
        if (!binding(this.scanner, events, reports)) return false;
        return !this.scanner.kind().same(tokenLess) || typeParameters(this.scanner, events, reports);
    }

    private alias(this: mut<Parser>, builder: mut<SyntaxBuilder>, start: uint32, exported: boolean, reports: mut<Reports>): boolean {
        let events = new Completions();
        if (!this.typeHead(events, reports)) return false;
        if (!this.scanner.kind().same(tokenAssign)) return failure(this.scanner, reports, "Assign", "TypeAlias", false);
        if (!this.scanner.scan(reports) || !readType(this.scanner, events, reports, "TypeAlias", 0)) return false;
        const terminated = this.scanner.kind().same(tokenSemicolon);
        if (!terminated && !this.scanner.kind().same(tokenEnd) && !this.scanner.lineBefore()) {
            return failure(this.scanner, reports, "Semicolon", "TypeAlias", false);
        }
        const end = terminated ? this.scanner.end() : events.lastEnd();
        events.close(formTypeAlias, this.scanner.range(start, end), 0);
        if (!builder.appendItem(exported, move(events), reports, null)) return false;
        return !terminated || this.scanner.scan(reports);
    }

    private body(this: mut<Parser>, events: mut<Completions>, reports: mut<Reports>): boolean {
        const open = readBlock(this.scanner, events, reports);
        this.depth += open;
        return open === 0;
    }

    private callable(this: mut<Parser>, form: SyntaxForm, start: uint32,
        first: uint32, name: Span, events: mut<Completions>, reports: mut<Reports>): boolean {
        if (this.scanner.kind().same(tokenLess) && !typeParameters(this.scanner, events, reports)) return false;
        if (!this.scanner.kind().same(tokenLParen)) {
            const prefix = this.scanner.kind().same(tokenOther) && this.scanner.start() === name.end();
            return failure(this.scanner, reports, "LParen", prefix ? "BindingName" : "Parameters", false);
        }
        if (!this.scanner.scan(reports) || !this.parameters(events, form.same(formMethod) || form.same(formRequirement), reports)) return false;
        if (!this.scanner.kind().same(tokenColon)) return failure(this.scanner, reports, "Colon", "Result", false);
        if (!this.scanner.scan(reports)) return false;
        if (!readResult(this.scanner, events, reports, 0)) return false;
        if (form.same(formExternalFunction)) {
            if (!this.scanner.kind().same(tokenSemicolon) && !this.scanner.kind().same(tokenEnd) && !this.scanner.lineBefore()) {
                return failure(this.scanner, reports, "Semicolon", "Declaration", false);
            }
            const end = this.scanner.kind().same(tokenSemicolon) ? this.scanner.end() : events.lastEnd();
            events.close(form, this.scanner.range(start, end), first);
            return true;
        }
        if (form.same(formRequirement)) {
            const terminated = this.scanner.kind().same(tokenSemicolon);
            if (!terminated && !this.scanner.kind().same(tokenRBrace) && !this.scanner.lineBefore()) {
                return failure(this.scanner, reports, "Semicolon", "Interface", false);
            }
            const end = terminated ? this.scanner.end() : events.lastEnd();
            events.close(form, this.scanner.range(start, end), first);
            return !terminated || this.scanner.scan(reports);
        }
        if (this.scanner.kind().same(tokenSemicolon) || this.scanner.kind().same(tokenEnd)) {
            reports.report(Finding.expected(issueSYN04, this.scanner.span(), name, "LBrace"));
            return false;
        }
        if (!this.scanner.kind().same(tokenLBrace)) return failure(this.scanner, reports, "LBrace", "Block", false);
        if (!this.body(events, reports)) return false;
        events.close(form, this.scanner.range(start, this.scanner.end()), first);
        return true;
    }

    private decorator(this: mut<Parser>, events: mut<Completions>, reports: mut<Reports>): Span | null {
        const first = events.count();
        const start = this.scanner.start();
        if (!this.scanner.scan(reports)) return null;
        if (!word(this.scanner.kind()) || reserved(this.scanner)) {
            failure(this.scanner, reports, "BindingName", "Decorator", false);
            return null;
        }
        const name = this.scanner.span();
        if (!reports.admitNodes(chargeDecorator, 2, name)) return null;
        events.text(formDecoratorName, name, this.scanner.decodedName());
        events.close(formDecorator, this.scanner.range(start, name.end()), first);
        return this.scanner.scan(reports) ? name : null;
    }

    private member(this: mut<Parser>, events: mut<Completions>, reports: mut<Reports>): boolean {
        const first = events.count();
        const start = this.scanner.start();
        const decorated = this.scanner.kind().same(tokenAt);
        if (decorated) {
            const name = this.decorator(events, reports);
            if (name === null) return false;
            if (this.scanner.kind().same(tokenAt)) {
                reports.report(Finding.plain(issueBIND01, this.scanner.span(), name));
                return false;
            }
        }
        const restricted = keyword(this.scanner, "private") && sameLineMember(this.scanner);
        if (restricted || (keyword(this.scanner, "public") && sameLineMember(this.scanner))) {
            if (!reports.admitNodes(chargeClass, 1, this.scanner.span())) return false;
            events.leaf(restricted ? formPrivate : formPublic, this.scanner.span());
            if (!this.scanner.scan(reports)) return false;
        }
        const shared = keyword(this.scanner, "static") && staticMember(this.scanner);
        const frozen = keyword(this.scanner, "readonly") && sameLineMember(this.scanner);
        if (decorated && (shared || frozen)) {
            return failure(this.scanner, reports, "BindingName", "Decorator", true);
        }
        if (frozen || shared) {
            if (!reports.admitNodes(chargeClass, 1, this.scanner.span())) return false;
            events.leaf(frozen ? formReadonly : formStatic, this.scanner.span());
            if (!this.scanner.scan(reports)) return false;
        }
        if (shared && this.scanner.kind().same(tokenLBracket)) {
            const open = this.scanner.start();
            const key = events.count();
            if (!reports.admitNodes(chargeClass, 6, this.scanner.span()) || !this.scanner.scan(reports)) return false;
            if (!word(this.scanner.kind()) || reserved(this.scanner)) {
                return failure(this.scanner, reports, "BindingName", "Class", false);
            }
            events.text(formOperatorBase, this.scanner.span(), this.scanner.decodedName());
            if (!this.scanner.scan(reports)) return false;
            if (!this.scanner.kind().same(tokenDot)) return failure(this.scanner, reports, "Dot", "Class", false);
            if (!this.scanner.scan(reports)) return false;
            const selector = this.scanner.span();
            if (!memberBinding(this.scanner, events, reports)) return false;
            if (!this.scanner.kind().same(tokenRBracket)) return failure(this.scanner, reports, "RBracket", "Class", false);
            events.close(formOperatorKey, this.scanner.range(open, this.scanner.end()), key);
            if (!this.scanner.scan(reports) || !this.callable(formStaticMethod, start, first, selector, events, reports)) return false;
            return this.scanner.scan(reports);
        }
        const initializing = !shared && word(this.scanner.kind()) && this.scanner.wordIs("constructor");
        if (initializing && frozen) return failure(this.scanner, reports, "BindingName", "Class", true);
        const name = this.scanner.span();
        if (!reports.admitNodes(chargeClass, 3, this.scanner.span())) return false;
        if (!memberBinding(this.scanner, events, reports)) return false;
        if (decorated && (initializing || (!this.scanner.kind().same(tokenLParen) && !this.scanner.kind().same(tokenLess)))) {
            return failure(this.scanner, reports, "LParen", "Decorator", true);
        }
        if (initializing) {
            if (!this.scanner.kind().same(tokenLParen)) return failure(this.scanner, reports, "LParen", "Class", false);
            if (!this.scanner.scan(reports) || !this.parameters(events, false, reports)) return false;
            if (!this.scanner.kind().same(tokenLBrace)) return failure(this.scanner, reports, "LBrace", "Class", false);
            if (!this.body(events, reports)) return false;
            events.close(formConstructor, this.scanner.range(start, this.scanner.end()), first);
            return this.scanner.scan(reports);
        }
        if (!frozen && (shared || this.scanner.kind().same(tokenLParen) || this.scanner.kind().same(tokenLess))) {
            if (!reports.admitNodes(chargeClass, 1, name)) return false;
            if (!this.callable(shared ? formStaticMethod : formMethod, start, first, name, events, reports)) return false;
            return this.scanner.scan(reports);
        }
        if (!this.scanner.kind().same(tokenColon)) return failure(this.scanner, reports, "Colon", "Class", false);
        if (!this.scanner.scan(reports) || !readType(this.scanner, events, reports, "Class", 0)) return false;
        const terminated = this.scanner.kind().same(tokenSemicolon);
        if (!terminated && !this.scanner.kind().same(tokenRBrace) && !this.scanner.lineBefore()) {
            return failure(this.scanner, reports, "Semicolon", "Class", false);
        }
        const end = terminated ? this.scanner.end() : events.lastEnd();
        events.close(formField, this.scanner.range(start, end), first);
        return !terminated || this.scanner.scan(reports);
    }

    private implementations(this: mut<Parser>, events: mut<Completions>, reports: mut<Reports>): boolean {
        const first = events.count();
        const start = this.scanner.start();
        if (!reports.admitNodes(chargeClass, 1, this.scanner.span())) return false;
        while (true) {
            if (!this.scanner.scan(reports)) return false;
            if (!this.scanner.kind().same(tokenWord) || reserved(this.scanner) || builtin(this.scanner) !== null) {
                return failure(this.scanner, reports, "Type", "Class", false);
            }
            if (!reports.admitNodes(chargeType, 1, this.scanner.span())) return false;
            if (!readBound(this.scanner, events, reports, "Constraint", 0)) return false;
            if (!this.scanner.kind().same(tokenComma)) break;
        }
        const end = events.lastEnd();
        events.close(formImplements, this.scanner.range(start, end), first);
        return true;
    }

    private requirement(this: mut<Parser>, events: mut<Completions>, reports: mut<Reports>): boolean {
        const first = events.count();
        const name = this.scanner.span();
        if (!reports.admitNodes(chargeInterface, 3, name) || !memberBinding(this.scanner, events, reports)) return false;
        return this.callable(formRequirement, name.start(), first, name, events, reports);
    }

    private aggregate(this: mut<Parser>, builder: mut<SyntaxBuilder>, start: uint32, leadingExport: boolean, reports: mut<Reports>): boolean {
        let exported = leadingExport;
        let events = new Completions();
        const contract = keyword(this.scanner, "interface");
        const form = contract ? "Interface" : "Class";
        if (this.scanner.kind().same(tokenAt)) {
            const site = this.decorator(events, reports);
            if (site === null) return false;
            if (!exported && this.scanner.kind().same(tokenExport)) {
                exported = true;
                if (!this.scanner.scan(reports)) return false;
            }
            if (this.scanner.kind().same(tokenAt)) {
                reports.report(Finding.plain(issueBIND01, this.scanner.span(), site));
                return false;
            }
            if (!keyword(this.scanner, "class")) return failure(this.scanner, reports, "Word", "Decorator", true);
        }
        if (!this.scanner.scan(reports)) return false;
        if (contract && this.scanner.lineBefore()) return failure(this.scanner, reports, "BindingName", "Interface", false);
        if (!this.typeHead(events, reports)) return false;
        if (!contract && keyword(this.scanner, "implements") && !this.implementations(events, reports)) return false;
        if (!this.scanner.kind().same(tokenLBrace)) return failure(this.scanner, reports, "LBrace", form, false);
        this.depth = 1;
        if (!this.scanner.scan(reports)) return false;
        while (!this.scanner.kind().same(tokenRBrace)) {
            if (!word(this.scanner.kind()) && (contract || !this.scanner.kind().same(tokenAt))) {
                return failure(this.scanner, reports, "RBrace", form, !this.scanner.kind().same(tokenEnd));
            }
            if (contract) {
                if (!this.requirement(events, reports)) return false;
            } else if (!this.member(events, reports)) return false;
        }
        events.close(contract ? formInterface : formClass, this.scanner.range(start, this.scanner.end()), 0);
        return builder.appendItem(exported, move(events), reports, null) && this.scanner.scan(reports);
    }

    private declaration(this: mut<Parser>, builder: mut<SyntaxBuilder>, reports: mut<Reports>): boolean {
        const start = this.scanner.start();
        if (keyword(this.scanner, "import")) {
            if (!this.scanner.scan(reports)) return false;
            const types = keyword(this.scanner, "type");
            if (types && !this.scanner.scan(reports)) return false;
            return readModuleList(this.scanner, builder, start, types ? formTypeImport : formImport, reports);
        }
        const exported = this.scanner.kind().same(tokenExport);
        if (exported && !this.scanner.scan(reports)) return false;
        if (keyword(this.scanner, "interface") || keyword(this.scanner, "class") || this.scanner.kind().same(tokenAt)) {
            return this.aggregate(builder, start, exported, reports);
        }
        if (keyword(this.scanner, "const")) {
            let events = new Completions();
            const unmatched = readConstant(this.scanner, events, start, reports);
            if (unmatched === null) return builder.appendItem(exported, move(events), reports, null);
            this.depth = unmatched;
            return false;
        }
        const types = keyword(this.scanner, "type");
        if (types && !this.scanner.scan(reports)) return false;
        if (exported && this.scanner.kind().same(tokenLBrace)) {
            return readModuleList(this.scanner, builder, start, types ? formTypeExport : formExportList, reports);
        }
        if (types) {
            if (this.scanner.lineBefore()) return failure(this.scanner, reports, "BindingName", "Declaration", false);
            return this.alias(builder, start, exported, reports);
        }
        const external = keyword(this.scanner, "declare");
        let modifier: FunctionModifier | null = null;
        if (external || keyword(this.scanner, "async")) {
            if (!external) modifier = FunctionModifier.asynchronous(this.scanner.span());
            if (!this.scanner.scan(reports)) return false;
            if (this.scanner.lineBefore()) return failure(this.scanner, reports, "Function", "Declaration", false);
        }
        if (!this.scanner.kind().same(tokenFunction)) {
            return failure(this.scanner, reports, "Function", "Declaration", !this.scanner.kind().same(tokenEnd));
        }
        if (!this.scanner.scan(reports)) return false;
        if (!external && this.scanner.kind().same(tokenStar) && modifier === null) {
            modifier = FunctionModifier.starred(this.scanner.span());
            if (!this.scanner.scan(reports)) return false;
        }
        let events = new Completions();
        const name = this.scanner.span();
        if (!binding(this.scanner, events, reports)) return false;
        if (!this.callable(external ? formExternalFunction : formFunction, start, 0, name, events, reports)) return false;
        if (!builder.appendItem(exported, move(events), reports, modifier)) return false;
        return (external && !this.scanner.kind().same(tokenSemicolon)) || this.scanner.scan(reports);
    }

    private recover(this: mut<Parser>, reports: mut<Reports>): boolean {
        let depth = this.depth;
        while (true) {
            const kind = this.scanner.kind();
            if (kind.same(tokenEnd) || kind.same(tokenOther)) return false;
            if (depth === 0 && (keyword(this.scanner, "const") || kind.same(tokenExport) || kind.same(tokenFunction)
                || keyword(this.scanner, "type")
                || kind.same(tokenAt) || keyword(this.scanner, "async") || keyword(this.scanner, "declare")
                || keyword(this.scanner, "import") || keyword(this.scanner, "class") || keyword(this.scanner, "interface"))) return true;
            if (depth === 0 && kind.same(tokenSemicolon)) return this.scanner.scan(reports);
            if (kind.same(tokenLBrace)) depth += 1;
            if (kind.same(tokenRBrace)) {
                if (depth > 0) depth -= 1;
                if (depth === 0) return this.scanner.scan(reports);
            }
            if (!this.scanner.scan(reports)) return false;
        }
    }
}

export function parseModule(unit: owned<UnitSource>, reports: mut<Reports>): ParsedFile | null {
    if (!reports.admitNodes(chargeModule, 1, new Span(unit.key(), 0, 0))) return null;
    let cursor = new SourceCursor(unit.text());
    const rows = new Parser(unit.key(), unit.text(), cursor).parse(new SyntaxBuilder(move(unit)), reports);
    if (rows === null) return null;
    while (cursor.read() !== null) continue;
    return new ParsedFile(move(rows), move(cursor));
}
