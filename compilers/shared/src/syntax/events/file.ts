import type { Item } from "../../source/items.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Units } from "../../base/text/units.js";
import { Location } from "../../diagnostics/location.js";
import { move, Error, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { SourceCursor } from "../../source/cursor.js";
import type { Lines } from "../../source/position.js";
import type { UnitSource } from "../../source/project.js";
import type { Span } from "../../source/span.js";
import type { FileTree } from "./file-tree.js";
import type { NameId, Node, NodeId } from "../nodes/node.js";

// Local node numbers survive the final ordering of source files.
class SystemAnswer {
    readonly declaration: uint32;
    readonly marker: uint32;
    readonly linux: boolean;
    readonly item: Item;
    constructor(declaration: uint32, marker: uint32, linux: boolean, item: owned<Item>) {
        this.declaration = declaration;
        this.marker = marker;
        this.linux = linux;
        this.item = move(item);
    }
}

export class ParsedFile {
    rows: FileTree;
    private answers: List<SystemAnswer>;
    private readonly cursor: SourceCursor;

    constructor(rows: owned<FileTree>, cursor: owned<SourceCursor>) {
        if (cursor.position() !== rows.source.text().length) {
            throw new Error("Unfinished syntax");
        }
        this.rows = move(rows);
        this.cursor = move(cursor);
        this.answers = createList<SystemAnswer>();
    }

    rememberSystem(
        this: mut<ParsedFile>,
        declaration: uint32,
        marker: uint32,
        linux: boolean,
        item: owned<Item>,
    ): void {
        appendRow(this.answers, new SystemAnswer(declaration, marker, linux, move(item)));
    }

    readSystem(declaration: uint32, marker: uint32, item: mut<Item>): boolean {
        for (let i: uint32 = 0; i < rowCount(this.answers); i += 1) {
            const entry = rowAt(this.answers, i);
            if (entry.declaration !== declaration || entry.marker !== marker) {
                continue;
            }
            for (let j: uint32 = 0; j < entry.item.count(); j += 1) {
                if (!item.state(entry.item.at(j))) {
                    throw new Error("Inconsistent system contract");
                }
            }
            return true;
        }
        return false;
    }

    pathCount(): uint32 {
        return this.rows.paths.count();
    }

    pathSpan(position: uint32): Span {
        const index = this.rows.paths.at(position);
        return this.rows.span(index);
    }

    pathText(position: uint32): string {
        return this.rows.text(this.rows.paths.at(position));
    }

    // The number of a word that stands in another file and that this one passes on.
    admit(this: mut<ParsedFile>, word: string): uint32 {
        const known = this.rows.words.lookup(word);
        if (known !== null) {
            return known;
        }
        const next = this.rows.words.count();
        this.rows.words.intern(word);
        return next;
    }

    unit(): borrow<UnitSource> {
        return this.rows.source;
    }
    count(): uint32 {
        return this.rows.count();
    }
    complete(): boolean {
        return this.rows.complete;
    }
    location(span: Span, units: Units): Location {
        return Location.source(span, this.unit(), units, this.cursor.lineAt(span.start()));
    }

    outsideLines(units: Units): Lines {
        return this.cursor.outsideLines(units);
    }
}

// Where the names of a text of `code` are looked up: the file with the `code`, and the number there of each word of the text.
export class Scope {
    readonly home: uint32;
    readonly words: Uint32Vector;

    constructor(home: uint32, words: owned<Uint32Vector>) {
        this.home = home;
        this.words = move(words);
    }
}

export class SyntaxFile {
    readonly parsed: ParsedFile;
    readonly position: uint32;
    readonly start: uint32;
    readonly nameBase: uint32;
    private readonly scope: Scope | null;

    constructor(
        parsed: owned<ParsedFile>,
        position: uint32,
        start: uint32,
        nameBase: uint32,
        scope: owned<Scope | null>,
    ) {
        this.parsed = move(parsed);
        this.position = position;
        this.start = start;
        this.nameBase = nameBase;
        this.scope = move(scope);
    }

    // The file whose names are visible here.
    home(): uint32 {
        const scope: borrow<Scope | null> = this.scope;
        return scope === null ? this.position : scope.home;
    }

    nameOf(word: uint32): NameId {
        const scope: borrow<Scope | null> = this.scope;
        return new Id<string>(scope === null ? this.nameBase + word : scope.words.at(word));
    }

    root(): NodeId {
        return new Id<Node>(this.start);
    }
    end(): uint32 {
        return this.start + this.parsed.count();
    }

    findName(text: string): NameId | null {
        const index = this.parsed.rows.words.lookup(text);
        return index === null ? null : this.nameOf(index);
    }
}
