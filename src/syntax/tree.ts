import { NameId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { UnitSource } from "../model/project.js";
import type { SourceCursor } from "../model/source.js";
import { Span } from "../model/span.js";
import { isUint32, type mut, type uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { TextIndex } from "../platform/text-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Completions, Form } from "./events.js";

export type NodeKind = "Module" | Form;

class TreeRows {
    readonly source: UnitSource;
    kinds = new List<NodeKind>();
    starts: Uint32Vector;
    ends: Uint32Vector;
    payloads: Uint32Vector;
    childStarts: Uint32Vector;
    children: Uint32Vector;
    declarations: Uint32Vector;
    words: TextIndex;
    strings = new List<string>();

    constructor(source: UnitSource) {
        const limit = source.text().length + 1;
        this.source = source;
        this.starts = new Uint32Vector(limit);
        this.ends = new Uint32Vector(limit);
        this.payloads = new Uint32Vector(limit);
        this.childStarts = new Uint32Vector(limit);
        this.children = new Uint32Vector(limit);
        this.declarations = new Uint32Vector(limit);
        this.words = new TextIndex(limit);
        this.append("Module", new Span(0, source.text().length), 0);
    }

    append(this: mut<TreeRows>, kind: NodeKind, span: Span, payload: uint32): void {
        if (!span.within(this.source.text().length)) throw new Error("Invalid node span");
        this.kinds.append(kind);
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
        let ordinal = this.kinds.count();
        for (let index = pending.count(); index > mark; index -= 1) {
            this.children.append(ordinal);
            ordinal += events.at(pending.at(index - 1)).width;
        }
    }
}

export class SyntaxBuilder {
    private rows: TreeRows | null;
    private pending: Uint32Vector;

    constructor(unit: UnitSource) {
        this.rows = new TreeRows(unit);
        this.pending = new Uint32Vector(unit.text().length + 1);
    }

    appendDeclaration(this: mut<SyntaxBuilder>, exported: boolean, events: Completions, reports: mut<Reports>): boolean {
        const rows = this.rows;
        if (rows === null) throw new Error("Closed syntax");
        const last = events.count() - 1;
        const root = events.at(last);
        if (root.width !== events.count()) throw new Error("Incomplete declaration");
        if (root.form === "Function") {
            if (!reports.admitNodes("function", 4, root.span)) return false;
        } else if (root.form === "TypeAlias") {
            if (!reports.admitNodes("alias", 3, root.span)) return false;
        } else throw new Error("Unexpected declaration");
        rows.declarations.append(rows.kinds.count());
        this.pending.append(last);
        let text: uint32 = 0;
        while (this.pending.count() !== 0) {
            const position = this.pending.pop();
            const event = events.at(position);
            let payload: uint32 = 0;
            if (event.form === "StringLiteral") {
                const decoded = events.decodedText(text);
                text += 1;
                if (decoded === null) throw new Error("Missing decoded literal");
                payload = rows.strings.count();
                rows.strings.append(decoded);
            } else if (event.form === "BindingName" || event.form === "TypeName" || event.form === "TypeHead"
                || event.form === "ValueName") {
                const span = event.span;
                const word = events.decodedText(text) ?? rows.source.text().slice(span.start(), span.end());
                text += 1;
                if (word === null) throw new Error("Invalid name range");
                const index = rows.words.intern(word);
                if (index === null) return reports.capacity(span);
                payload = index;
            } else if (position === last && exported) {
                payload = 1;
            }
            rows.append(event.form, event.span, payload);
            if (event.width > 1) rows.appendChildren(events, position, this.pending);
        }
        return true;
    }

    finish(this: mut<SyntaxBuilder>, cursor: SourceCursor, complete: boolean): Syntax {
        const rows = this.rows;
        if (rows === null || cursor.position() !== rows.source.text().length) throw new Error("Unfinished syntax");
        this.rows = null;
        return new Syntax(rows, cursor, complete);
    }
}

export class Syntax {
    private readonly rows: TreeRows;
    private readonly cursor: SourceCursor;
    private readonly intact: boolean;

    constructor(rows: TreeRows, cursor: SourceCursor, complete: boolean) {
        this.rows = rows;
        this.cursor = cursor;
        this.intact = complete;
    }

    unit(): UnitSource { return this.rows.source; }
    complete(): boolean { return this.intact; }
    root(): NodeId { return new NodeId(0); }
    count(): uint32 { return this.rows.kinds.count(); }
    nameCount(): uint32 { return this.rows.words.count(); }
    lineAt(offset: uint32): uint32 | null { return this.cursor.lineAt(offset).ordinal(); }
    columnAt(offset: uint32): uint32 | null { return this.cursor.columnAt(offset); }
    kind(node: NodeId): NodeKind { return this.rows.kinds.at(node.index()); }

    span(node: NodeId): Span {
        return new Span(this.rows.starts.at(node.index()), this.rows.ends.at(node.index()));
    }

    childCount(node: NodeId): uint32 {
        if (node.index() === 0) return this.rows.declarations.count();
        const start = this.rows.childStarts.at(node.index());
        const after = node.index() + 1;
        const end = after === this.count() ? this.rows.children.count() : this.rows.childStarts.at(after);
        return end - start;
    }

    child(node: NodeId, position: uint32): NodeId {
        if (node.index() === 0) return new NodeId(this.rows.declarations.at(position));
        if (!isUint32(position) || position >= this.childCount(node)) throw new RangeError("Invalid child position");
        return new NodeId(this.rows.children.at(this.rows.childStarts.at(node.index()) + position));
    }

    typeParameters(definition: NodeId): NodeId | null {
        const list = this.child(definition, 1);
        return this.kind(list) === "TypeParameters" ? list : null;
    }

    typeParameterCount(definition: NodeId): uint32 {
        const list = this.typeParameters(definition);
        return list === null ? 0 : this.childCount(list);
    }

    aliasTarget(definition: NodeId): NodeId {
        if (this.kind(definition) !== "TypeAlias") throw new Error("Expected alias");
        return this.child(definition, this.childCount(definition) - 1);
    }

    private firstInput(definition: NodeId): uint32 {
        const kind = this.kind(definition);
        if (kind === "FunctionType") return 0;
        if (kind !== "Function") throw new Error("Expected callable");
        return this.typeParameters(definition) === null ? 1 : 2;
    }

    private outputPosition(definition: NodeId): uint32 {
        const kind = this.kind(definition);
        if (kind === "FunctionType") return this.childCount(definition) - 1;
        if (kind !== "Function") throw new Error("Expected callable");
        return this.childCount(definition) - 2;
    }

    parameterCount(definition: NodeId): uint32 {
        return this.outputPosition(definition) - this.firstInput(definition);
    }

    parameter(definition: NodeId, position: uint32): NodeId {
        const first = this.firstInput(definition);
        if (!isUint32(position) || position >= this.outputPosition(definition) - first) throw new RangeError("Invalid parameter");
        return this.child(definition, first + position);
    }

    result(definition: NodeId): NodeId {
        return this.child(definition, this.outputPosition(definition));
    }

    body(definition: NodeId): NodeId {
        if (this.kind(definition) !== "Function") throw new Error("Expected function");
        return this.child(definition, this.childCount(definition) - 1);
    }

    isExported(node: NodeId): boolean {
        if (this.kind(node) !== "Function" && this.kind(node) !== "TypeAlias") throw new Error("Expected declaration");
        return this.rows.payloads.at(node.index()) === 1;
    }

    stringValue(node: NodeId): string {
        if (this.kind(node) !== "StringLiteral") throw new Error("Expected string literal");
        return this.rows.strings.at(this.rows.payloads.at(node.index()));
    }

    nameId(node: NodeId): NameId {
        const kind = this.kind(node);
        if (kind !== "BindingName" && kind !== "TypeName" && kind !== "TypeHead" && kind !== "ValueName") throw new Error("Expected name");
        return new NameId(this.rows.payloads.at(node.index()));
    }

    spelling(node: NodeId): string {
        return this.rows.words.key(this.nameId(node).index());
    }

    findName(text: string): NameId | null {
        const index = this.rows.words.lookup(text);
        return index === null ? null : new NameId(index);
    }
}
