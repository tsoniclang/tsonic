import { Id } from "../base/id.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Activity } from "../diagnostics/dimensions.js";
import type { Location, SourceIndex } from "../diagnostics/location.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, Error, move, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, swapRows, type List } from "../platform/list.js";
import type { Items } from "../source/items.js";
import type { ModuleKey } from "../source/project.js";
import type { Span } from "../source/span.js";
import { Contract, ModuleConstant, Routine, TypeAlias } from "./declaration.js";
import { type ParsedFile, SyntaxFile } from "./file.js";
import type { NameId, Node, NodeId } from "./node.js";
import type { Identifier, Production } from "./production.js";

export class Syntax implements SourceIndex {
    private files: List<SyntaxFile>;
    private units: Uint32Vector;
    private definitions: Uint32Vector;
    private ends: Uint32Vector;
    private parents: Uint32Vector;
    private names: uint32;
    // The first definition of each file, and behind them the count of all.
    private firsts: Uint32Vector;
    // What is described and stated about declarations of these files.
    items: Items;

    constructor(sources: owned<List<ParsedFile>>, items: owned<Items>) {
        this.items = move(items);
        this.files = createList<SyntaxFile>();
        const count = rowCount(sources);
        if (count === 0) throw new Error("Missing project roots");
        let nodes: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const file = rowAt(sources, position);
            if (position !== 0 && rowAt(sources, position - 1).unit().key().compare(file.unit().key()) >= 0) {
                throw new Error("Unordered project sources");
            }
            nodes += file.count();
        }
        for (let left: uint32 = 0; left < count - 1 - left; left += 1) swapRows(sources, left, count - 1 - left);
        this.units = new Uint32Vector(nodes);
        this.definitions = new Uint32Vector(nodes);
        this.parents = new Uint32Vector(nodes);
        this.ends = new Uint32Vector(nodes);
        let names: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const start = this.units.count();
            appendRow(this.files, new SyntaxFile(popRow(sources), position, start, names));
            const file: borrow<ParsedFile> = rowAt(this.files, position).parsed;
            names += file.rows.words.count();
            for (let index: uint32 = 0; index < file.count(); index += 1) this.units.append(position);
        }
        this.names = names;
        this.firsts = new Uint32Vector(count + 1);
        for (let position: uint32 = 0; position < count; position += 1) {
            this.firsts.append(this.definitions.count());
            const start = rowAt(this.files, position).start;
            const file: borrow<ParsedFile> = rowAt(this.files, position).parsed;
            const items = file.rows.childCount(0);
            for (let index: uint32 = 0; index < items; index += 1) {
                const local = file.rows.offsets.at(index);
                const data = file.rows.production(local);
                if (!is<Routine>(data) && !is<Contract>(data) && !is<TypeAlias>(data) && !is<ModuleConstant>(data)) continue;
                const owner = this.definitions.count();
                this.definitions.append(start + local);
                this.parents.append(0);
                const end = start + local + file.rows.width(local);
                if (is<Contract>(data)) {
                    const root = new Id<Node>(start + local);
                    for (let slot: uint32 = 0; slot < data.members.count; slot += 1) {
                        const member = this.child(root, data.members.first + slot);
                        this.ends.append(member.position);
                        this.definitions.append(member.position);
                        this.parents.append(owner + 1);
                    }
                }
                this.ends.append(end);
            }
        }
        this.firsts.append(this.definitions.count());
    }

    // The position of the source of the language, or null if the project does not have it.
    language(): uint32 | null {
        const last = this.fileCount() - 1;
        return this.file(last).parsed.unit().key().language() ? last : null;
    }

    // Takes the source of the language away. It is the last one, so nothing else changes its number.
    withdraw(this: mut<Syntax>): void {
        if (this.language() === null) throw new Error("The project does not have the source of the language");
        const file = popRow(this.files);
        this.units.truncate(file.start);
        this.names = file.nameBase;
        this.firsts.pop();
        const definitions = this.firsts.at(this.firsts.count() - 1);
        this.definitions.truncate(definitions);
        this.parents.truncate(definitions);
        this.ends.truncate(definitions);
    }

    count(): uint32 { return this.units.count(); }
    nameCount(): uint32 { return this.names; }
    fileCount(): uint32 { return rowCount(this.files); }
    file(position: owned<uint32>): borrow<SyntaxFile> { return rowAt(this.files, position); }
    fileOf(node: owned<NodeId>): borrow<SyntaxFile> { return rowAt(this.files, this.units.at(node.position)); }

    belongsTo(position: uint32, owner: uint32): boolean {
        const parent = this.containingDeclaration(position);
        return parent !== null && parent === owner;
    }

    containingDeclaration(position: uint32): uint32 | null {
        const parent = this.parents.at(position);
        return parent === 0 ? null : parent - 1;
    }

    definitionEnd(position: uint32): uint32 { return this.ends.at(position); }
    firstDefinition(file: uint32): uint32 { return this.firsts.at(file); }
    definitionCount(): uint32 { return this.definitions.count(); }
    definition(position: uint32): NodeId { return new Id<Node>(this.definitions.at(position)); }

    admitPass(phase: Activity, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < this.fileCount(); position += 1) {
            const file = this.file(position);
            // Its size is always the same.
            if (file.parsed.unit().key().language()) continue;
            if (!reports.admitWork(phase, file.parsed.count(), this.span(file.root()))) return false;
        }
        return true;
    }

    location(span: Span): Location {
        const position = this.find(span.key());
        if (position === null) throw new Error("Unreached source");
        return this.file(position).parsed.location(span);
    }

    // The files have the order of their keys. Null for a module that nothing reaches.
    find(key: ModuleKey): uint32 | null {
        let start: uint32 = 0;
        let limit = this.fileCount();
        while (start < limit) {
            const width = limit - start;
            const middle = start + (width - width % 2) / 2;
            const order = this.file(middle).parsed.unit().key().compare(key);
            if (order === 0) return middle;
            if (order < 0) start = middle + 1;
            else limit = middle;
        }
        return null;
    }

    production(node: NodeId): Production {
        const file = this.fileOf(node);
        return file.parsed.rows.production(node.position - file.start);
    }

    span(node: NodeId): Span {
        const file = this.fileOf(node);
        return file.parsed.rows.span(node.position - file.start);
    }

    subtreeEnd(node: NodeId): uint32 {
        const file = this.fileOf(node);
        return node.position + file.parsed.rows.width(node.position - file.start);
    }

    childCount(node: NodeId): uint32 {
        const file = this.fileOf(node);
        return file.parsed.rows.childCount(node.position - file.start);
    }

    child(node: NodeId, position: uint32): NodeId {
        const file = this.fileOf(node);
        return new Id<Node>(file.start + file.parsed.rows.child(node.position - file.start, position));
    }

    nameId(node: NodeId, identifier: Identifier): NameId {
        return new Id<string>(this.fileOf(node).nameBase + identifier.name.position);
    }

    spelling(node: NodeId, identifier: Identifier): string {
        return this.fileOf(node).parsed.rows.words.key(identifier.name.position);
    }
}
