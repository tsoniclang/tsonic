import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import { TextIndex } from "../base/text-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { is, move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import type { UnitSource } from "../source/project.js";
import { Span } from "../source/span.js";
import { formModule, formModulePath, type SyntaxForm } from "./forms.js";
import { Node } from "./node.js";
import { formOf, Quoted, type Production } from "./production.js";

// All positions here are local to this file. Only the project assigns global node ids.
export class FileTree {
    readonly source: UnitSource;
    readonly complete: boolean;
    nodes: Arena<Node>;
    private productions: Table<Node, Production>;
    offsets: Uint32Vector;
    paths: Uint32Vector;
    words: TextIndex;

    constructor(source: owned<UnitSource>, complete: boolean, width: uint32, items: uint32) {
        const extent = new Span(source.key(), 0, source.text().length);
        this.source = move(source);
        this.complete = complete;
        this.nodes = new Arena<Node>();
        this.productions = new Table<Node, Production>();
        this.offsets = new Uint32Vector(width);
        this.paths = new Uint32Vector(width);
        this.words = new TextIndex(extent.end() + 1);
        this.nodes.add(new Node(extent, width, 0, items));
        this.productions.append(formModule);
    }

    append(this: mut<FileTree>, node: Node, production: Production): void {
        const id = this.nodes.add(node);
        if (is<Quoted>(production) && production.role.same(formModulePath)) this.paths.append(id.position);
        this.productions.append(production);
    }

    at(index: uint32): Node { return this.nodes.at(new Id<Node>(index)); }

    production(index: uint32): Production {
        return this.productions.at(new Id<Node>(index));
    }

    form(index: uint32): SyntaxForm { return formOf(this.production(index)); }

    text(index: uint32): string {
        const data = this.production(index);
        if (!is<Quoted>(data)) throw new Error("Expected a quoted literal or module path");
        return data.text;
    }
}
