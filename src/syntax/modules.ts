import { issueSYN05 } from "../diagnostics/codes.js";
import { chargeLink } from "../diagnostics/charges.js";
import { type SyntaxForm, formImport, formLink, formLinkName, formModulePath, formTypeExport, formTypeImport,
    formTypeLink } from "./forms.js";
import { tokenComma, tokenEnd, tokenLBrace, tokenRBrace, tokenSemicolon, tokenString } from "./terminals.js";
import type { Span } from "../source/span.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, type mut, type uint32 } from "../platform/core.js";
import { Completions } from "./events.js";
import { failure, keyword, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";
import type { SyntaxBuilder } from "./builder.js";

function item(scanner: mut<Scanner>, events: mut<Completions>, importing: boolean, allTypes: boolean,
    reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "ModuleList", false);
    const first = events.count();
    const start = scanner.start();
    if (!reports.admitNodes(chargeLink, 2, scanner.span())) return false;
    let name = scanner.span();
    let text = scanner.decodedName();
    let forbidden = reserved(scanner);
    if (scanner.wordIs("default")) return failure(scanner, reports, "BindingName", "ModuleList", true);
    const maybeType = keyword(scanner, "type");
    if (!scanner.scan(reports)) return false;
    let typeOnly = false;
    let alias = false;
    let earlierAlias: Span | null = null;
    if (maybeType && word(scanner.kind())) {
        const marker = keyword(scanner, "as");
        const second = scanner.span();
        const decoded = scanner.decodedName();
        const invalid = reserved(scanner);
        if (scanner.wordIs("default")) return failure(scanner, reports, "BindingName", "ModuleList", true);
        if (!scanner.scan(reports)) return false;
        if (marker && word(scanner.kind())) {
            alias = true;
            if (keyword(scanner, "as")) {
                const third = scanner.span();
                if (!scanner.scan(reports)) return false;
                if (word(scanner.kind())) typeOnly = true;
                else earlierAlias = third;
            }
        } else typeOnly = true;
        if (typeOnly) {
            if (allTypes) return failure(scanner, reports, "Comma", "ModuleList", false);
            name = second;
            text = decoded;
            forbidden = invalid;
        }
    }
    events.text(formLinkName, name, text);
    let end = name.end();
    if (earlierAlias !== null) {
        if (!reports.admitNodes(chargeLink, 1, earlierAlias)) return false;
        events.text(formLinkName, earlierAlias, null);
        end = earlierAlias.end();
    } else if (alias || keyword(scanner, "as")) {
        if (!alias && !scanner.scan(reports)) return false;
        if (!word(scanner.kind())) return failure(scanner, reports, "BindingName", "ModuleList", false);
        if (scanner.wordIs("default")) return failure(scanner, reports, "BindingName", "ModuleList", true);
        if (importing && reserved(scanner)) {
            reports.report(Finding.expectedName(issueSYN05, scanner.span(), null, "BindingName", scanner.spelling()));
            return false;
        }
        if (!reports.admitNodes(chargeLink, 1, scanner.span())) return false;
        events.text(formLinkName, scanner.span(), scanner.decodedName());
        end = scanner.end();
        if (!scanner.scan(reports)) return false;
    } else if (importing && forbidden) {
        reports.report(Finding.expectedName(issueSYN05, name, null, "BindingName", text ?? scanner.raw(name)));
        return false;
    }
    events.close(typeOnly ? formTypeLink : formLink, scanner.range(start, end), first);
    return true;
}

export function readModuleList(scanner: mut<Scanner>, builder: mut<SyntaxBuilder>, start: uint32,
    form: SyntaxForm, reports: mut<Reports>): boolean {
    const importing = form.same(formImport) || form.same(formTypeImport);
    const allTypes = form.same(formTypeImport) || form.same(formTypeExport);
    if (!scanner.kind().same(tokenLBrace)) return failure(scanner, reports, "LBrace", "ModuleList", true);
    if (!reports.admitNodes(chargeLink, 1, scanner.range(start, scanner.end()))) return false;
    if (!scanner.scan(reports)) return false;
    let events = new Completions();
    while (true) {
        if (!item(scanner, events, importing, allTypes, reports)) return false;
        if (!scanner.kind().same(tokenComma)) break;
        if (!scanner.scan(reports)) return false;
        if (scanner.kind().same(tokenRBrace)) break;
    }
    if (!scanner.kind().same(tokenRBrace)) return failure(scanner, reports, "RBrace", "ModuleList", false);
    let end = scanner.end();
    if (!scanner.scan(reports)) return false;
    if (keyword(scanner, "from")) {
        if (!scanner.scan(reports)) return false;
        if (!scanner.kind().same(tokenString)) return failure(scanner, reports, "String", "ModuleList", false);
        if (!reports.admitNodes(chargeLink, 1, scanner.span())) return false;
        events.text(formModulePath, scanner.span(), scanner.stringValue());
        end = scanner.end();
        if (!scanner.scan(reports)) return false;
    } else if (importing) return failure(scanner, reports, "From", "ModuleList", false);
    const semicolon = scanner.kind().same(tokenSemicolon);
    if (!semicolon && !scanner.kind().same(tokenEnd) && !scanner.lineBefore()) {
        return failure(scanner, reports, "Semicolon", "ModuleList", false);
    }
    events.close(form, scanner.range(start, semicolon ? scanner.end() : end), 0);
    if (!builder.appendItem(false, move(events), reports, null)) return false;
    return !semicolon || scanner.scan(reports);
}
