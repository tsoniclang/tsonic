import { issueSYN05 } from "../diagnostics/codes.js";
import { chargeLink } from "../diagnostics/charges.js";
import { type SyntaxForm, formImport, formLink, formLinkName, formModulePath, formTypeExport, formTypeImport,
    formTypeLink } from "./forms.js";
import { tokenComma, tokenEnd, tokenLBrace, tokenRBrace, tokenSemicolon, tokenString } from "./terminals.js";
import type { Span } from "../source/span.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { Completions } from "./events.js";
import { failure, unsupported, keyword, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";
import type { SyntaxBuilder } from "./builder.js";

function imports(form: SyntaxForm): boolean {
    return form.same(formImport) || form.same(formTypeImport);
}

class LinkWord implements ImplicitlyCopyable {
    readonly span: Span;
    readonly text: string | null;
    readonly forbidden: boolean;

    constructor(scanner: Scanner) {
        this.span = scanner.span();
        this.text = scanner.decodedName();
        this.forbidden = reserved(scanner);
    }
}

function readAlias(scanner: mut<Scanner>, events: mut<Completions>, form: SyntaxForm, reports: mut<Reports>): uint32 | null {
    if (!word(scanner.kind())) {
        failure(scanner, reports, "BindingName", "ModuleList");
        return null;
    }
    if (scanner.wordIs("default")) {
        unsupported(scanner, reports, "ModuleList");
        return null;
    }
    if (imports(form) && reserved(scanner)) {
        reports.report(Finding.expectedName(issueSYN05, scanner.span(), null, "BindingName", scanner.spelling()));
        return null;
    }
    if (!reports.admitNodes(chargeLink, 1, scanner.span())) return null;
    events.text(formLinkName, scanner.span(), scanner.decodedName());
    const end = scanner.end();
    return scanner.scan(reports) ? end : null;
}

function item(scanner: mut<Scanner>, events: mut<Completions>, form: SyntaxForm, reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "ModuleList");
    const first = events.count();
    const start = scanner.start();
    if (!reports.admitNodes(chargeLink, 2, scanner.span())) return false;
    if (scanner.wordIs("default")) return unsupported(scanner, reports, "ModuleList");
    let name = new LinkWord(scanner);
    const maybeType = keyword(scanner, "type");
    if (!scanner.scan(reports)) return false;
    let link = formLink;
    let alias = false;
    let earlierAlias: Span | null = null;
    if (maybeType && word(scanner.kind())) {
        const marker = keyword(scanner, "as");
        const second = new LinkWord(scanner);
        if (scanner.wordIs("default")) return unsupported(scanner, reports, "ModuleList");
        if (!scanner.scan(reports)) return false;
        if (marker && word(scanner.kind())) {
            alias = true;
            // In "type as as" the third word is the alias unless a fourth name follows.
            if (keyword(scanner, "as")) {
                const third = scanner.span();
                if (!scanner.scan(reports)) return false;
                if (word(scanner.kind())) link = formTypeLink;
                else earlierAlias = third;
            }
        } else link = formTypeLink;
        if (link.same(formTypeLink)) {
            if (form.same(formTypeImport) || form.same(formTypeExport)) return failure(scanner, reports, "Comma", "ModuleList");
            name = second;
        }
    }
    events.text(formLinkName, name.span, name.text);
    let end = name.span.end();
    if (earlierAlias !== null) {
        if (!reports.admitNodes(chargeLink, 1, earlierAlias)) return false;
        events.text(formLinkName, earlierAlias, null);
        end = earlierAlias.end();
    } else if (alias || keyword(scanner, "as")) {
        if (!alias && !scanner.scan(reports)) return false;
        const finish = readAlias(scanner, events, form, reports);
        if (finish === null) return false;
        end = finish;
    } else if (imports(form) && name.forbidden) {
        const text = name.text ?? scanner.raw(name.span);
        reports.report(Finding.expectedName(issueSYN05, name.span, null, "BindingName", text));
        return false;
    }
    events.close(link, scanner.range(start, end), first);
    return true;
}

export function readModuleList(scanner: mut<Scanner>, builder: mut<SyntaxBuilder>, start: uint32,
    form: SyntaxForm, reports: mut<Reports>): boolean {
    if (!scanner.kind().same(tokenLBrace)) return unsupported(scanner, reports, "ModuleList");
    if (!reports.admitNodes(chargeLink, 1, scanner.range(start, scanner.end()))) return false;
    if (!scanner.scan(reports)) return false;
    let events = new Completions();
    while (true) {
        if (!item(scanner, events, form, reports)) return false;
        if (!scanner.kind().same(tokenComma)) break;
        if (!scanner.scan(reports)) return false;
        if (scanner.kind().same(tokenRBrace)) break;
    }
    if (!scanner.kind().same(tokenRBrace)) return failure(scanner, reports, "RBrace", "ModuleList");
    let end = scanner.end();
    if (!scanner.scan(reports)) return false;
    if (keyword(scanner, "from")) {
        if (!scanner.scan(reports)) return false;
        if (!scanner.kind().same(tokenString)) return failure(scanner, reports, "String", "ModuleList");
        if (!reports.admitNodes(chargeLink, 1, scanner.span())) return false;
        events.text(formModulePath, scanner.span(), scanner.stringValue());
        end = scanner.end();
        if (!scanner.scan(reports)) return false;
    } else if (imports(form)) return failure(scanner, reports, "From", "ModuleList");
    const semicolon = scanner.kind().same(tokenSemicolon);
    if (!semicolon && !scanner.kind().same(tokenEnd) && !scanner.lineBefore()) {
        return failure(scanner, reports, "Semicolon", "ModuleList");
    }
    events.close(form, scanner.range(start, semicolon ? scanner.end() : end), 0);
    if (!builder.appendItem(false, move(events), reports, null)) return false;
    return !semicolon || scanner.scan(reports);
}
