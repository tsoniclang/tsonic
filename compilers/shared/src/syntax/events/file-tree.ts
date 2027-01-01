import type { Lexeme } from "../tokens/scan.js";
import type { List } from "../../platform/list.js";
import { Id } from "../../base/identity/id.js";
import { Table } from "../../base/identity/table.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type borrow, is, invalidRange, move, Error, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { UnitSource } from "../../source/project.js";
import { Span } from "../../source/span.js";
import { Contract } from "../nodes/declaration.js";
import { Block } from "../nodes/statement.js";
import { Siblings } from "../nodes/children.js";
import type { Node } from "../nodes/node.js";
import { Module, ModulePath, TextLiteral, type Production } from "../nodes/production.js";

// All positions here are local to this file. Only the project assigns global node ids.
export class FileTree {
    comments: List<Span> | null;
    lexemes: List<Lexeme> | null;
    readonly source: UnitSource;
    readonly complete: boolean;
    // One row for each node: its text, the size of its subtree, and its children in `offsets`.
    private starts: Uint32Vector;
    private ends: Uint32Vector;
    private widths: Uint32Vector;
    private firsts: Uint32Vector;
    private childCounts: Uint32Vector;
    private productions: Table<Node, Production>;
    offsets: Uint32Vector;
    paths: Uint32Vector;
    words: TextIndex;

    constructor(source: owned<UnitSource>, complete: boolean, width: uint32, items: uint32) {
        const extent = new Span(source.key(), 0, source.text().length);
        this.source = move(source);
        this.comments = null;
        this.lexemes = null;
        this.complete = complete;
        this.starts = new Uint32Vector(0xffff_ffff);
        this.ends = new Uint32Vector(0xffff_ffff);
        this.widths = new Uint32Vector(width);
        this.firsts = new Uint32Vector(width);
        this.childCounts = new Uint32Vector(width);
        this.productions = new Table<Node, Production>();
        this.offsets = new Uint32Vector(width);
        this.paths = new Uint32Vector(width);
        this.words = new TextIndex(0xffff_ffff);
        this.append(extent, width, 0, new Module(new Siblings(0, items)));
        this.childCounts.replace(0, items);
    }

    // The children are the offsets from `first` to the end of the list.
    append(this: mut<FileTree>, span: Span, width: uint32, first: uint32, production: Production): void {
        const index = this.count();
        if (is<ModulePath>(production)) {
            this.paths.append(index);
        }
        this.starts.append(span.start());
        this.ends.append(span.end());
        this.widths.append(width);
        this.firsts.append(first);
        this.childCounts.append(this.offsets.count() - first);
        this.productions.append(production);
    }

    count(): uint32 {
        return this.widths.count();
    }
    width(index: uint32): uint32 {
        return this.widths.at(index);
    }
    childCount(index: uint32): uint32 {
        return this.childCounts.at(index);
    }
    span(index: uint32): Span {
        return new Span(this.source.key(), this.starts.at(index), this.ends.at(index));
    }

    // The position of a child in this file.
    child(index: uint32, slot: uint32): uint32 {
        if (slot >= this.childCount(index)) {
            invalidRange("Invalid child position");
        }
        return index + this.offsets.at(this.firsts.at(index) + slot);
    }

    // Replace an expression or statement before binding. Keep node numbers and original spans.
    // Only a selected child remains visible, including to linear scans of the file.
    select(this: mut<FileTree>, index: uint32, child: uint32 | null, data: Production): void {
        const first = this.firsts.at(index);
        const begin = child === null ? index + 1 : this.child(index, child);
        const after = child === null ? begin : begin + this.width(begin);
        const end = index + this.width(index);
        this.productions.exchange(new Id<Node>(index), data);
        this.childCounts.replace(index, child === null ? 0 : 1);
        if (child !== null) {
            this.firsts.replace(index, first + child);
        }
        for (let at = index + 1; at < end; at += 1) {
            if (at >= begin && at < after) {
                at = after - 1;
                continue;
            }
            this.productions.exchange(new Id<Node>(at), new Block(new Siblings(0, 0)));
            this.childCounts.replace(at, 0);
            this.widths.replace(at, 1);
        }
    }

    // Remove the marked fields from the contract and from linear visits. Preserve node numbers and spans.
    omitFields(this: mut<FileTree>, index: uint32, omitted: Uint32Vector): void {
        const data = this.production(index);
        if (!is<Contract>(data)) {
            throw new Error("Expected a class");
        }
        const first = this.firsts.at(index) + data.members.first;
        let count: uint32 = 0;
        for (let slot: uint32 = 0; slot < data.members.count; slot += 1) {
            const offset = this.offsets.at(first + slot);
            if (omitted.at(index + offset) !== 0) {
                this.select(index + offset, null, new Block(new Siblings(0, 0)));
            } else {
                this.offsets.replace(first + count, offset);
                count += 1;
            }
        }
        if (count !== data.members.count) {
            const members = new Siblings(data.members.first, count);
            this.childCounts.replace(index, members.first + count);
            this.productions.exchange(
                new Id<Node>(index),
                new Contract(data.role, data.header, members, data.exported, true),
            );
        }
    }

    production(index: uint32): Production {
        return this.productions.at(new Id<Node>(index));
    }

    text(index: uint32): borrow<string, this> {
        const data = this.productions.at(new Id<Node>(index));
        if (is<ModulePath>(data)) {
            return data.text;
        }
        if (is<TextLiteral>(data)) {
            return data.text;
        }
        throw new Error("Expected a quoted literal or module path");
    }
}
