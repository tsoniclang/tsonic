import { chargeAlias, chargeClass, chargeFunction, chargeInterface } from "../diagnostics/charges.js";
import { type SyntaxForm, formArrow, formAwait, formBlock, formCatch, formClass, formExportList, formExternalFunction,
    formFinally, formFor, formFunction, formIf, formImport, formInterface, formModule, formModuleConstant,
    formModulePath, formStringLiteral, formTry, formTypeAlias, formTypeExport, formTypeImport, formWhile, formYield } from "./forms.js";
import type { Reports } from "../diagnostics/reports.js";
import type { UnitSource } from "../source/project.js";
import { Span } from "../source/span.js";
import { move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowCount, type List } from "../platform/list.js";
import { TextIndex } from "../base/text-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Completions } from "./events.js";

export class FunctionModifier implements ImplicitlyCopyable {
    readonly generator: boolean;
    readonly span: Span;
    readonly exported: boolean;

    private constructor(generator: boolean, span: Span, exported: boolean) {
        this.generator = generator;
        this.span = span;
        this.exported = exported;
    }

    static asynchronous(span: Span, exported: boolean): FunctionModifier {
        return new FunctionModifier(false, span, exported);
    }

    static starred(span: Span, exported: boolean): FunctionModifier {
        return new FunctionModifier(true, span, exported);
    }

    permits(form: SyntaxForm): boolean { return this.generator ? form.same(formYield) : form.same(formAwait); }
}

export const firstModifier: uint32 = 2;

export class TreeRows {
    readonly source: UnitSource;
    complete: boolean;
    kinds: List<SyntaxForm>;
    starts: Uint32Vector;
    ends: Uint32Vector;
    payloads: Uint32Vector;
    childStarts: Uint32Vector;
    children: Uint32Vector;
    items: Uint32Vector;
    paths: Uint32Vector;
    words: TextIndex;
    strings: List<string>;
    modifiers: List<FunctionModifier>;

    constructor(source: owned<UnitSource>) {
        this.kinds = createList<SyntaxForm>();
        this.strings = createList<string>();
        this.modifiers = createList<FunctionModifier>();
        const extent = new Span(source.key(), 0, source.text().length);
        const limit = extent.end() + 1;
        this.complete = false;
        this.source = move(source);
        this.starts = new Uint32Vector(limit);
        this.ends = new Uint32Vector(limit);
        this.payloads = new Uint32Vector(limit);
        this.childStarts = new Uint32Vector(limit);
        this.children = new Uint32Vector(limit);
        this.items = new Uint32Vector(limit);
        this.paths = new Uint32Vector(limit);
        this.words = new TextIndex(limit);
        this.append(formModule, extent, 0);
    }

    append(this: mut<TreeRows>, kind: SyntaxForm, span: Span, payload: uint32): void {
        if (span.key().compare(this.source.key()) !== 0 || !span.within(this.source.text().length)) throw new Error("Invalid node span");
        appendRow(this.kinds, kind);
        this.starts.append(span.start());
        this.ends.append(span.end());
        this.payloads.append(payload);
        this.childStarts.append(this.children.count());
    }

    appendChildren(this: mut<TreeRows>, events: Completions, end: uint32, pending: mut<Uint32Vector>): void {
        const width = events.at(end).width;
        const start = end + 1 - width;
        const mark = pending.count();
        let childEnd = end;
        while (childEnd > start) {
            const position = childEnd - 1;
            const childWidth = events.at(position).width;
            if (childWidth > childEnd - start) throw new Error("Overlapping child ranges");
            pending.append(position);
            childEnd -= childWidth;
        }
        let ordinal = rowCount(this.kinds);
        for (let index = pending.count(); index > mark; index -= 1) {
            this.children.append(ordinal);
            ordinal += events.at(pending.at(index - 1)).width;
        }
    }
}

export class SyntaxBuilder {
    private rows: TreeRows | null;
    private pending: Uint32Vector;

    constructor(unit: owned<UnitSource>) {
        const limit = unit.text().length + 1;
        this.rows = new TreeRows(move(unit));
        this.pending = new Uint32Vector(limit);
    }

    appendItem(this: mut<SyntaxBuilder>, exported: boolean, events: Completions, reports: mut<Reports>,
        modifier: FunctionModifier | null): boolean {
        let rows: mut<TreeRows | null> = this.rows;
        if (rows === null) throw new Error("Closed syntax");
        const last = events.count() - 1;
        const root = events.at(last);
        if (root.width !== events.count()) throw new Error("Incomplete declaration");
        if (root.form.same(formFunction)) {
            if (!reports.admitNodes(chargeFunction, 4, root.span)) return false;
        } else if (root.form.same(formExternalFunction)) {
            if (!reports.admitNodes(chargeFunction, 3, root.span)) return false;
        } else if (root.form.same(formClass) || root.form.same(formInterface)) {
            if (!reports.admitNodes(root.form.same(formClass) ? chargeClass : chargeInterface, 2, root.span)) return false;
        } else if (root.form.same(formTypeAlias)) {
            if (!reports.admitNodes(chargeAlias, 3, root.span)) return false;
        } else if (!root.form.same(formModuleConstant) && !root.form.same(formImport)
            && !root.form.same(formTypeImport) && !root.form.same(formExportList)
            && !root.form.same(formTypeExport)) throw new Error("Unexpected module item");
        rows.items.append(rowCount(rows.kinds));
        this.pending.append(last);
        let text: uint32 = 0;
        while (this.pending.count() !== 0) {
            const position = this.pending.pop();
            const event = events.at(position);
            let payload: uint32 = 0;
            if (event.form.same(formStringLiteral) || event.form.same(formModulePath)) {
                if (event.form.same(formModulePath)) rows.paths.append(rowCount(rows.kinds));
                const decoded = events.decodedText(text);
                text += 1;
                if (decoded === null) throw new Error("Missing decoded literal");
                payload = rowCount(rows.strings);
                appendRow(rows.strings, decoded);
            } else if (event.form.name()) {
                const span = event.span;
                const word = events.decodedText(text) ?? rows.source.text().slice(span.start(), span.end());
                text += 1;
                if (word === null) throw new Error("Invalid name range");
                const index = rows.words.intern(word);
                if (index === null) return reports.capacity(span);
                payload = index;
            } else if (event.form.same(formFunction) && modifier !== null) {
                payload = firstModifier + rowCount(rows.modifiers);
                appendRow(rows.modifiers, modifier);
            } else if (event.form.same(formArrow) || event.form.same(formBlock)
                || event.form.same(formIf) || event.form.same(formWhile) || event.form.same(formFor)
                || event.form.same(formTry) || event.form.same(formCatch) || event.form.same(formFinally)) {
                payload = event.width;
            } else if (event.literalOnly || (position === last && exported)) {
                payload = 1;
            }
            rows.append(event.form, event.span, payload);
            if (event.width > 1) rows.appendChildren(events, position, this.pending);
        }
        return true;
    }

    finish(this: owned<SyntaxBuilder>, complete: boolean): TreeRows {
        let rows = move(this.rows);
        this.rows = null;
        if (rows === null) throw new Error("Closed syntax");
        rows.complete = complete;
        return move(rows);
    }
}
