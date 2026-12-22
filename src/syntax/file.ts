import { Id } from "../base/id.js";
import { Location } from "../diagnostics/location.js";
import { is, move, Error, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { SourceCursor } from "../source/cursor.js";
import type { Position } from "../source/position.js";
import type { UnitSource } from "../source/project.js";
import type { Span } from "../source/span.js";
import type { FileTree } from "./file-tree.js";
import type { NameId, Node, NodeId } from "./node.js";

export class ParsedFile {
    readonly rows: FileTree;
    private readonly cursor: SourceCursor;

    constructor(rows: owned<FileTree>, cursor: owned<SourceCursor>) {
        if (cursor.position() !== rows.source.text().length) throw new Error("Unfinished syntax");
        this.rows = move(rows);
        this.cursor = move(cursor);
    }

    pathCount(): uint32 { return this.rows.paths.count(); }

    pathSpan(position: uint32): Span {
        const index = this.rows.paths.at(position);
        return this.rows.at(index).span;
    }

    pathText(position: uint32): string {
        return this.rows.text(this.rows.paths.at(position));
    }

    unit(): borrow<UnitSource> { return this.rows.source; }
    count(): uint32 { return this.rows.nodes.count(); }
    complete(): boolean { return this.rows.complete; }
    location(span: Span): Location {
        return new Location(span, this.unit(), this.cursor.lineAt(span.start()));
    }

    lineAt(offset: uint32): uint32 | null {
        const point = this.cursor.lineAt(offset);
        return is<Position>(point) ? point.line : null;
    }
    columnAt(offset: uint32): uint32 | null { return this.cursor.columnAt(offset); }
}

export class SyntaxFile {
    readonly parsed: ParsedFile;
    readonly position: uint32;
    readonly start: uint32;
    readonly nameBase: uint32;

    constructor(parsed: owned<ParsedFile>, position: uint32, start: uint32, nameBase: uint32) {
        this.parsed = move(parsed);
        this.position = position;
        this.start = start;
        this.nameBase = nameBase;
    }

    root(): NodeId { return new Id<Node>(this.start); }
    end(): uint32 { return this.start + this.parsed.count(); }

    findName(text: string): NameId | null {
        const index = this.parsed.rows.words.lookup(text);
        return index === null ? null : new Id<string>(this.nameBase + index);
    }
}
