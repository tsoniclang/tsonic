import { Id } from "../base/id.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Activity } from "../diagnostics/dimensions.js";
import type { Location, SourceIndex } from "../diagnostics/location.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, Error, invalidRange, isUint32, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, swapRows, type List } from "../platform/list.js";
import type { ExternalRules } from "../source/external.js";
import type { Span } from "../source/span.js";
import { Contract, ModuleConstant, Routine, TypeAlias } from "./declaration.js";
import type { ExternalSlot } from "./external-slot.js";
import { type ParsedFile, SyntaxFile } from "./file.js";
import type { NameId, Node, NodeId } from "./node.js";
import type { Identifier, Production } from "./production.js";

export class Syntax implements SourceIndex {
    private files: List<SyntaxFile>;
    private units: Uint32Vector;
    private definitions: Uint32Vector;
    private ends: Uint32Vector;
    private parents: Uint32Vector;
    private readonly names: uint32;

    constructor(sources: owned<List<ParsedFile>>) {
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
        this.units.reserve(nodes);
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
        for (let position: uint32 = 0; position < count; position += 1) {
            const start = rowAt(this.files, position).start;
            const file: borrow<ParsedFile> = rowAt(this.files, position).parsed;
            const items = file.rows.at(0).childCount;
            for (let index: uint32 = 0; index < items; index += 1) {
                const local = file.rows.offsets.at(index);
                const data = file.rows.production(local);
                if (!is<Routine>(data) && !is<Contract>(data) && !is<TypeAlias>(data) && !is<ModuleConstant>(data)) continue;
                const owner = this.definitions.count();
                this.definitions.append(start + local);
                this.parents.append(0);
                const end = start + local + file.rows.at(local).width;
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
    }

    count(): uint32 { return this.units.count(); }
    nameCount(): uint32 { return this.names; }
    fileCount(): uint32 { return rowCount(this.files); }
    file(position: owned<uint32>): borrow<SyntaxFile> { return rowAt(this.files, position); }
    fileOf(node: owned<NodeId>): borrow<SyntaxFile> { return rowAt(this.files, this.units.at(node.position)); }

    external(slot: owned<ExternalSlot>): borrow<ExternalRules> {
        return this.fileOf(slot.definition).parsed.unit().external(slot.position);
    }

    belongsTo(position: uint32, owner: uint32): boolean {
        const parent = this.containingDeclaration(position);
        return parent !== null && parent === owner;
    }

    containingDeclaration(position: uint32): uint32 | null {
        const parent = this.parents.at(position);
        return parent === 0 ? null : parent - 1;
    }

    definitionEnd(position: uint32): uint32 { return this.ends.at(position); }
    definitionCount(): uint32 { return this.definitions.count(); }
    definition(position: uint32): NodeId { return new Id<Node>(this.definitions.at(position)); }

    admitPass(phase: Activity, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < this.fileCount(); position += 1) {
            const file = this.file(position);
            if (!reports.admitWork(phase, file.parsed.count(), this.span(file.root()))) return false;
        }
        return true;
    }

    location(span: Span): Location {
        const key = span.key();
        let start: uint32 = 0;
        let limit = this.fileCount();
        while (start < limit) {
            const width = limit - start;
            const middle = start + (width - width % 2) / 2;
            const file: borrow<ParsedFile> = this.file(middle).parsed;
            const order = file.unit().key().compare(key);
            if (order === 0) return file.location(span);
            if (order < 0) start = middle + 1;
            else limit = middle;
        }
        throw new Error("Unreached source");
    }

    private row(node: NodeId): Node {
        const file = this.fileOf(node);
        return file.parsed.rows.at(node.position - file.start);
    }

    production(node: NodeId): Production {
        const file = this.fileOf(node);
        return file.parsed.rows.production(node.position - file.start);
    }

    span(node: NodeId): Span { return this.row(node).span; }
    subtreeEnd(node: NodeId): uint32 { return node.position + this.row(node).width; }
    childCount(node: NodeId): uint32 { return this.row(node).childCount; }

    child(node: NodeId, position: uint32): NodeId {
        const file = this.fileOf(node);
        const row = file.parsed.rows.at(node.position - file.start);
        if (!isUint32(position) || position >= row.childCount) invalidRange("Invalid child position");
        return new Id<Node>(node.position + file.parsed.rows.offsets.at(row.firstChild + position));
    }

    nameId(node: NodeId, identifier: Identifier): NameId {
        return new Id<string>(this.fileOf(node).nameBase + identifier.name.position);
    }

    spelling(node: NodeId, identifier: Identifier): string {
        return this.fileOf(node).parsed.rows.words.key(identifier.name.position);
    }
}
