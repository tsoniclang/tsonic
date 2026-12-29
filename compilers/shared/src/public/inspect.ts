import { length16 } from "../platform/text.js";
import { Id } from "../base/identity/id.js";
import type { Node } from "../syntax/nodes/node.js";
import type { Lexeme } from "../syntax/tokens/scan.js";
import type { Types } from "../types/formation/formation.js";
import type { Inspection } from "../project/check.js";
import type { Check } from "./check.js";
import type { Units } from "../base/text/units.js";
import { SiteRow } from "./diagnostic.js";
import { Grammar, describeNode } from "./grammar.js";
import type { ParsedFile, SyntaxFile } from "../syntax/events/file.js";
import { move, type borrow, type uint32, type owned } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";

export class InspectionView {
    readonly accepted: boolean;
    source: Inspection;
    readonly check: Check | null;
    offsets: List<Units>;

    constructor(source: owned<Inspection>, check: owned<Check | null>) {
        const syntax = source.syntax();
        const pending = check !== null && check.assembly !== null;
        this.offsets = syntax === null || pending ? createList<Units>() : syntax.offsets();
        this.accepted = check === null && source.evidence.types !== null;
        this.source = move(source);
        this.check = move(check);
    }
}

export type { Types };

export class FileRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;
    readonly logical: string;
    readonly category: string;
    readonly length: uint32;
    readonly complete: boolean;
    readonly root: uint32;
    readonly end: uint32;

    constructor(file: SyntaxFile) {
        const unit = file.parsed.unit();
        const key = unit.key();
        this.instance = key.instance;
        this.module = key.module;
        this.path = unit.diagnosticPath();
        this.logical = unit.logicalPath();
        this.category = key.language()
            ? "language"
            : key.text() !== null
              ? "generated"
              : unit.described()
                ? "description"
                : unit.form()
                  ? "form"
                  : "source";
        this.length = length16(unit.text().content());
        this.complete = file.parsed.complete();
        this.root = file.start;
        this.end = file.end();
    }
}

export class TokenRow {
    readonly terminal: string;
    readonly site: SiteRow;
    readonly lineBefore: boolean;

    constructor(terminal: string, site: owned<SiteRow>, lineBefore: boolean) {
        this.terminal = terminal;
        this.site = move(site);
        this.lineBefore = lineBefore;
    }
}

export class NodeRow {
    readonly file: uint32;
    readonly site: SiteRow;
    readonly grammar: Grammar;

    constructor(file: uint32, site: owned<SiteRow>, grammar: owned<Grammar>) {
        this.file = file;
        this.site = move(site);
        this.grammar = move(grammar);
    }
}

export function inspectionFiles(view: InspectionView): List<FileRow> {
    const syntax = view.source.syntax();
    let files = createList<FileRow>();
    if (syntax !== null) {
        for (let i: uint32 = 0; i < syntax.fileCount(); i += 1) {
            appendRow(files, new FileRow(syntax.file(i)));
        }
    }
    return move(files);
}

export function inspectionText(view: InspectionView, file: uint32): string | null {
    const syntax = view.source.syntax();
    if (syntax === null || file >= syntax.fileCount()) {
        return null;
    }
    return syntax.file(file).parsed.unit().text().content();
}

export function inspectionTokens(view: InspectionView, file: uint32): List<TokenRow> | null {
    const syntax = view.source.syntax();
    if (syntax === null || file >= syntax.fileCount()) {
        return null;
    }
    const parsed: borrow<ParsedFile> = syntax.file(file).parsed;
    const tokens: borrow<List<Lexeme> | null> = parsed.rows.lexemes;
    if (tokens === null) {
        return null;
    }
    let rows = createList<TokenRow>();
    const units = rowAt(view.offsets, file);
    for (let i: uint32 = 0; i < rowCount(tokens); i += 1) {
        const token = rowAt(tokens, i);
        const site = new SiteRow(parsed.location(token.span, units));
        appendRow(rows, new TokenRow(token.terminal, move(site), token.lineBefore));
    }
    return move(rows);
}

export function inspectionNode(view: InspectionView, node: uint32): NodeRow | null {
    const syntax = view.source.syntax();
    if (syntax === null || node >= syntax.count()) {
        return null;
    }
    const id = new Id<Node>(node);
    const file = syntax.unitOf(id);
    const parsed: borrow<ParsedFile> = syntax.file(file).parsed;
    const site = new SiteRow(parsed.location(syntax.span(id), rowAt(view.offsets, file)));
    return new NodeRow(file, move(site), describeNode(syntax, id));
}
