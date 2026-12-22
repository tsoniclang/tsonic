import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import { TextIndex } from "../base/text-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { is, move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import type { UnitSource } from "../source/project.js";
import { Span } from "../source/span.js";
import { Siblings } from "./children.js";
import { Node } from "./node.js";
import { Module, ModulePath, TextLiteral, type Production } from "./production.js";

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
        this.productions.append(new Module(new Siblings(0, items)));
    }

    append(this: mut<FileTree>, node: Node, production: Production): void {
        const id = this.nodes.add(node);
        if (is<ModulePath>(production)) this.paths.append(id.position);
        this.productions.append(production);
    }

    at(index: uint32): Node { return this.nodes.at(new Id<Node>(index)); }

    production(index: uint32): Production {
        return this.productions.at(new Id<Node>(index));
    }

    text(index: uint32): string {
        const data = this.production(index);
        if (is<ModulePath>(data)) return data.text;
        if (is<TextLiteral>(data)) return data.text;
        throw new Error("Expected a quoted literal or module path");
    }
}
