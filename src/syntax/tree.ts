import { NameId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { UnitSource } from "../model/project.js";
import type { SourceCursor } from "../model/source.js";
import { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { TextIndex } from "../platform/text-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";

export type ResultKind = "VoidType" | "BooleanType";
export type NodeKind = "Module" | "Function" | "BindingName" | ResultKind | "Block";

const moduleKind = 0;
const functionKind = 1;
const nameKind = 2;
const voidKind = 3;
const booleanKind = 4;
const blockKind = 5;

class TreeRows {
    readonly source: UnitSource;
    starts: Uint32Vector;
    ends: Uint32Vector;
    kinds: Uint32Vector;
    payloads: Uint32Vector;
    functions: Uint32Vector;
    exports: Uint32Vector;
    names: Uint32Vector;
    results: Uint32Vector;
    blocks: Uint32Vector;
    words: TextIndex;

    constructor(source: UnitSource) {
        const limit = source.text().length + 1;
        this.source = source;
        this.starts = new Uint32Vector(limit);
        this.ends = new Uint32Vector(limit);
        this.kinds = new Uint32Vector(limit);
        this.payloads = new Uint32Vector(limit);
        this.functions = new Uint32Vector(limit);
        this.exports = new Uint32Vector(limit);
        this.names = new Uint32Vector(limit);
        this.results = new Uint32Vector(limit);
        this.blocks = new Uint32Vector(limit);
        this.words = new TextIndex(limit);
        this.append(moduleKind, new Span(0, source.text().length), 0);
    }

    append(this: mut<TreeRows>, kind: uint32, span: Span, payload: uint32): uint32 {
        if (!span.within(this.source.text().length)) throw new Error("Invalid node span");
        const index = this.kinds.count();
        this.kinds.append(kind);
        this.starts.append(span.start());
        this.ends.append(span.end());
        this.payloads.append(payload);
        return index;
    }
}

export class SyntaxBuilder {
    private rows: TreeRows | null;

    constructor(unit: UnitSource) {
        this.rows = new TreeRows(unit);
    }

    appendFunction(this: mut<SyntaxBuilder>, exported: boolean, declaration: Span, name: Span,
        result: Span, resultKind: ResultKind, block: Span, reports: mut<Reports>): boolean {
        if (this.rows === null) throw new Error("Closed syntax");
        if (!reports.admitNodes(4, declaration)) return false;
        const rows = this.rows;
        const word = rows.source.text().slice(name.start(), name.end());
        if (word === null) throw new Error("Invalid name range");
        const nameIndex = rows.words.intern(word);
        if (nameIndex === null) return reports.capacity(name);
        const position = rows.functions.count();
        const definition = rows.append(functionKind, declaration, position);
        const identifier = rows.append(nameKind, name, nameIndex);
        const annotation = rows.append(resultKind === "VoidType" ? voidKind : booleanKind, result, 0);
        const body = rows.append(blockKind, block, 0);
        rows.functions.append(definition);
        rows.exports.append(exported ? 1 : 0);
        rows.names.append(identifier);
        rows.results.append(annotation);
        rows.blocks.append(body);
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
    lineAt(offset: uint32): uint32 | null { return this.cursor.lineAt(offset).ordinal(); }
    columnAt(offset: uint32): uint32 | null { return this.cursor.columnAt(offset); }

    kind(node: NodeId): NodeKind {
        switch (this.rows.kinds.at(node.index())) {
            case moduleKind: return "Module";
            case functionKind: return "Function";
            case nameKind: return "BindingName";
            case voidKind: return "VoidType";
            case booleanKind: return "BooleanType";
            case blockKind: return "Block";
            default: throw new Error("Invalid node kind");
        }
    }

    span(node: NodeId): Span {
        return new Span(this.rows.starts.at(node.index()), this.rows.ends.at(node.index()));
    }

    childCount(node: NodeId): uint32 {
        const kind = this.kind(node);
        if (kind === "Module") return this.rows.functions.count();
        return kind === "Function" ? 3 : 0;
    }

    child(node: NodeId, position: uint32): NodeId {
        const kind = this.kind(node);
        if (kind === "Module") return new NodeId(this.rows.functions.at(position));
        if (kind === "Function") {
            const row = this.rows.payloads.at(node.index());
            if (position === 0) return new NodeId(this.rows.names.at(row));
            if (position === 1) return new NodeId(this.rows.results.at(row));
            if (position === 2) return new NodeId(this.rows.blocks.at(row));
        }
        throw new RangeError("Invalid child position");
    }

    isExported(node: NodeId): boolean {
        if (this.kind(node) !== "Function") throw new Error("Expected function");
        return this.rows.exports.at(this.rows.payloads.at(node.index())) === 1;
    }

    nameId(node: NodeId): NameId {
        if (this.kind(node) !== "BindingName") throw new Error("Expected name");
        return new NameId(this.rows.payloads.at(node.index()));
    }

    spelling(node: NodeId): string {
        if (this.kind(node) !== "BindingName") throw new Error("Expected name");
        const span = this.span(node);
        const word = this.unit().text().slice(span.start(), span.end());
        if (word === null) throw new Error("Broken name range");
        return word;
    }

    findName(text: string): NameId | null {
        const index = this.rows.words.lookup(text);
        return index === null ? null : new NameId(index);
    }
}
