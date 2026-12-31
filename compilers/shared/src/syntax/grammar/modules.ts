import { linkNameRole } from "../tokens/leaves.js";
import {
    ModuleAction,
    moduleImport,
    moduleTypeImport,
    moduleTypeExport,
    namespaceLink,
    ordinaryLink,
    typeOnlyLink,
} from "../tokens/declaration-roles.js";
import { ModulePath } from "../nodes/production.js";
import { moduleList, moduleLink } from "../events/declaration-data.js";
import { issueSYN05 } from "../../diagnostics/codes.js";
import { chargeLink } from "../../diagnostics/dimensions.js";
import {
    tokenComma,
    tokenEnd,
    tokenLBrace,
    tokenRBrace,
    tokenSemicolon,
    tokenStar,
    tokenString,
} from "../tokens/terminals.js";
import type { Span } from "../../source/span.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { Children, Completions } from "../events/events.js";
import { failure, unsupported, keyword, reserved, word } from "./grammar.js";
import type { Scanner } from "../tokens/scan.js";
import type { SyntaxBuilder } from "../events/builder.js";

function imports(form: ModuleAction): boolean {
    return form.same(moduleImport) || form.same(moduleTypeImport);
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

function readAlias(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    form: ModuleAction,
    reports: mut<Reports>,
): uint32 | null {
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
    if (!reports.admitNodes(chargeLink, 1, scanner.span())) {
        return null;
    }
    events.text(linkNameRole, scanner.span(), scanner.decodedName());
    const end = scanner.end();
    return scanner.scan(reports) ? end : null;
}

function item(scanner: mut<Scanner>, events: mut<Completions>, form: ModuleAction, reports: mut<Reports>): boolean {
    if (!word(scanner.kind())) {
        return failure(scanner, reports, "BindingName", "ModuleList");
    }
    const first = events.count();
    const start = scanner.start();
    if (!reports.admitNodes(chargeLink, 2, scanner.span())) {
        return false;
    }
    if (scanner.wordIs("default")) {
        return unsupported(scanner, reports, "ModuleList");
    }
    let name = new LinkWord(scanner);
    const maybeType = keyword(scanner, "type");
    if (!scanner.scan(reports)) {
        return false;
    }
    let link = ordinaryLink;
    let alias = false;
    let earlierAlias: Span | null = null;
    if (maybeType && word(scanner.kind())) {
        const marker = keyword(scanner, "as");
        const second = new LinkWord(scanner);
        if (scanner.wordIs("default")) {
            return unsupported(scanner, reports, "ModuleList");
        }
        if (!scanner.scan(reports)) {
            return false;
        }
        if (marker && word(scanner.kind())) {
            alias = true;
            // In "type as as" the third word is the alias unless a fourth name follows.
            if (keyword(scanner, "as")) {
                const third = scanner.span();
                if (!scanner.scan(reports)) {
                    return false;
                }
                if (word(scanner.kind())) {
                    link = typeOnlyLink;
                } else {
                    earlierAlias = third;
                }
            }
        } else {
            link = typeOnlyLink;
        }
        if (link.same(typeOnlyLink)) {
            if (form.same(moduleTypeImport) || form.same(moduleTypeExport)) {
                return failure(scanner, reports, "Comma", "ModuleList");
            }
            name = second;
        }
    }
    events.text(linkNameRole, name.span, name.text);
    let end = name.span.end();
    if (earlierAlias !== null) {
        if (!reports.admitNodes(chargeLink, 1, earlierAlias)) {
            return false;
        }
        events.text(linkNameRole, earlierAlias, null);
        end = earlierAlias.end();
    } else if (alias || keyword(scanner, "as")) {
        if (!alias && !scanner.scan(reports)) {
            return false;
        }
        const finish = readAlias(scanner, events, form, reports);
        if (finish === null) {
            return false;
        }
        end = finish;
    } else if (imports(form) && name.forbidden) {
        const text = name.text ?? scanner.raw(name.span);
        reports.report(Finding.expectedName(issueSYN05, name.span, null, "BindingName", text));
        return false;
    }
    const data = moduleLink(new Children(events, first), link);
    events.close(move(data), scanner.range(start, end), first);
    return true;
}

// `* as name`
function namespace(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    form: ModuleAction,
    reports: mut<Reports>,
): boolean {
    const start = scanner.start();
    if (!reports.admitNodes(chargeLink, 1, scanner.span()) || !scanner.scan(reports)) {
        return false;
    }
    if (!keyword(scanner, "as")) {
        return failure(scanner, reports, "As", "ModuleList");
    }
    if (!scanner.scan(reports)) {
        return false;
    }
    const end = readAlias(scanner, events, form, reports);
    if (end === null) {
        return false;
    }
    const data = moduleLink(new Children(events, 0), namespaceLink);
    events.close(move(data), scanner.range(start, end), 0);
    return true;
}

// `{ name, name as other }`. The answer is the end of the closing brace.
function names(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    form: ModuleAction,
    reports: mut<Reports>,
): uint32 | null {
    if (!scanner.scan(reports)) {
        return null;
    }
    while (true) {
        if (!item(scanner, events, form, reports)) {
            return null;
        }
        if (!scanner.kind().same(tokenComma)) {
            break;
        }
        if (!scanner.scan(reports)) {
            return null;
        }
        if (scanner.kind().same(tokenRBrace)) {
            break;
        }
    }
    if (!scanner.kind().same(tokenRBrace)) {
        failure(scanner, reports, "RBrace", "ModuleList");
        return null;
    }
    const end = scanner.end();
    return scanner.scan(reports) ? end : null;
}

export function readModuleList(
    scanner: mut<Scanner>,
    builder: mut<SyntaxBuilder>,
    start: uint32,
    form: ModuleAction,
    reports: mut<Reports>,
): boolean {
    const star = scanner.kind().same(tokenStar);
    if (!star && !scanner.kind().same(tokenLBrace)) {
        return unsupported(scanner, reports, "ModuleList");
    }
    if (!reports.admitNodes(chargeLink, 1, scanner.range(start, scanner.end()))) {
        return false;
    }
    let events = new Completions();
    let end = start;
    if (star && !imports(form)) {
        if (!scanner.scan(reports)) {
            return false;
        }
        if (keyword(scanner, "as")) {
            return unsupported(scanner, reports, "ModuleList");
        }
        if (!keyword(scanner, "from")) {
            return failure(scanner, reports, "From", "ModuleList");
        }
    } else if (star) {
        if (!namespace(scanner, events, form, reports)) {
            return false;
        }
    } else {
        const closed = names(scanner, events, form, reports);
        if (closed === null) {
            return false;
        }
        end = closed;
    }
    const path = keyword(scanner, "from") ? events.nextChild(0) : null;
    if (path !== null) {
        if (!scanner.scan(reports)) {
            return false;
        }
        if (!scanner.kind().same(tokenString)) {
            return failure(scanner, reports, "String", "ModuleList");
        }
        if (!reports.admitNodes(chargeLink, 1, scanner.span())) {
            return false;
        }
        events.leaf(new ModulePath(scanner.stringValue()), scanner.span());
        end = scanner.end();
        if (!scanner.scan(reports)) {
            return false;
        }
    } else if (imports(form)) {
        return failure(scanner, reports, "From", "ModuleList");
    }
    const semicolon = scanner.kind().same(tokenSemicolon);
    if (!semicolon && !scanner.kind().same(tokenEnd) && !scanner.lineBefore()) {
        return failure(scanner, reports, "Semicolon", "ModuleList");
    }
    const data = moduleList(new Children(events, 0), form, path, star && !imports(form));
    events.close(move(data), scanner.range(start, semicolon ? scanner.end() : end), 0);
    // The builder can refuse a declaration when charging its header. A module list paid above for all its nodes.
    if (!builder.appendItem(move(events), reports)) {
        return false;
    }
    return !semicolon || scanner.scan(reports);
}
