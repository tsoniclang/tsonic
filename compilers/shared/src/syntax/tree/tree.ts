import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Units } from "../../base/text/units.js";
import type { Activity } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, Error, move, type borrow, type int32, type mut, type owned, type uint32 } from "../../platform/core.js";
import {
    appendRow,
    createList,
    exchangeRow,
    popRow,
    rowAt,
    rowCount,
    swapRows,
    type List,
} from "../../platform/list.js";
import type { Items } from "../../source/items.js";
import type { SourceText } from "../../platform/text.js";
import type { ModuleKey, UnitSource } from "../../source/project.js";
import type { Span } from "../../source/span.js";
import { ComputedFunction, Contract, ModuleConstant, Routine, TypeAlias } from "../nodes/declaration.js";
import { Call } from "../nodes/expression.js";
import { type ParsedFile, Scope, SyntaxFile } from "../events/file.js";
import type { NameId, Node, NodeId } from "../nodes/node.js";
import { patternNames } from "../grammar/pattern-names.js";
import type { Identifier, Production } from "../nodes/production.js";

const everyRow: uint32 = 0xffff_ffff;

// The modules of the program in the order of their keys, then the files for all targets in the same order, then the source of
// the language.
export function compareUnits(left: UnitSource, right: UnitSource): int32 {
    if (left.key().language() !== right.key().language()) {
        return left.key().compare(right.key());
    }
    if (left.key().language() && (left.key().module === "") !== (right.key().module === "")) {
        return left.key().module === "" ? 1 : -1;
    }
    if (left.form() !== right.form()) {
        return left.form() ? 1 : -1;
    }
    return left.key().compare(right.key());
}

// The files that are modules of the program, by the ids of their modules. They come first.
function placesOf(sources: List<ParsedFile>): PairIndex {
    let places = new PairIndex();
    for (let position: uint32 = 0; position < rowCount(sources); position += 1) {
        const file = rowAt(sources, position);
        if (position !== 0 && compareUnits(rowAt(sources, position - 1).unit(), file.unit()) >= 0) {
            throw new Error("Unordered project sources");
        }
        if (!file.unit().form() && !file.unit().key().language()) {
            places.insert(file.unit().id().position, 0, position);
        }
    }
    return move(places);
}

export class Syntax {
    private files: List<SyntaxFile>;
    private units: Uint32Vector;
    private definitions: Uint32Vector;
    private ends: Uint32Vector;
    private parents: Uint32Vector;
    // The whole of a pattern of a module, as a position of a definition, by the nodes of its names.
    private patterns: PairIndex;
    private names: uint32;
    // The files behind these are for all targets and not in force. Only their headers count.
    readonly modules: uint32;
    // The files by the ids of their modules.
    private readonly places: PairIndex;
    // The position of the source of the language. Null if the project does not have it.
    private readonly formsEnd: uint32;
    private inner: uint32 | null;
    // The end of the files that the project has. Behind them are the texts of `code`.
    private settled: uint32;
    // The first definition of each file, and behind them the count of all.
    private firsts: Uint32Vector;
    // Each text of `code` that was made, by its number. Not every one became a file.
    // The file of each text. Null until it is one, and for a text that is refused before that.
    private texts: List<uint32 | null>;
    // What is described and stated about declarations of these files.
    items: Items;

    constructor(sources: owned<List<ParsedFile>>, items: owned<Items>) {
        this.items = move(items);
        this.files = createList<SyntaxFile>();
        const count = rowCount(sources);
        if (count === 0) {
            throw new Error("Missing project roots");
        }
        let places = placesOf(sources);
        this.modules = places.count();
        let end = count;
        while (
            end > 0 &&
            rowAt(sources, end - 1)
                .unit()
                .key()
                .language()
        ) {
            end -= 1;
        }
        this.formsEnd = end;
        this.inner =
            end < count &&
            rowAt(sources, count - 1)
                .unit()
                .key().module === ""
                ? count - 1
                : null;
        this.settled = count;
        this.texts = createList<uint32 | null>();
        this.places = move(places);
        for (let left: uint32 = 0; left < count - 1 - left; left += 1) {
            swapRows(sources, left, count - 1 - left);
        }
        this.units = new Uint32Vector(everyRow);
        this.definitions = new Uint32Vector(everyRow);
        this.patterns = new PairIndex();
        this.parents = new Uint32Vector(everyRow);
        this.ends = new Uint32Vector(everyRow);
        let names: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const start = this.units.count();
            appendRow(this.files, new SyntaxFile(popRow(sources), position, start, names, null));
            const file: borrow<ParsedFile> = rowAt(this.files, position).parsed;
            names += file.rows.words.count();
            for (let index: uint32 = 0; index < file.count(); index += 1) {
                this.units.append(position);
            }
        }
        this.names = names;
        this.firsts = new Uint32Vector(everyRow);
        for (let position: uint32 = 0; position < count; position += 1) {
            this.outline(position);
        }
        this.firsts.append(this.definitions.count());
    }

    // The definitions of the last file.
    private outline(this: mut<Syntax>, position: uint32): void {
        this.firsts.append(this.definitions.count());
        const start = rowAt(this.files, position).start;
        const file: borrow<ParsedFile> = rowAt(this.files, position).parsed;
        for (let index: uint32 = 0; index < file.rows.childCount(0); index += 1) {
            const local = file.rows.offsets.at(index);
            const data = file.rows.production(local);
            if (
                !is<Routine>(data) &&
                !is<Contract>(data) &&
                !is<TypeAlias>(data) &&
                !is<ModuleConstant>(data) &&
                !is<ComputedFunction>(data)
            ) {
                continue;
            }
            const owner = this.definitions.count();
            this.definitions.append(start + local);
            this.parents.append(0);
            if (is<Contract>(data)) {
                const header = file.rows.child(local, data.members.first - 1);
                this.ends.append(start + header + file.rows.width(header));
                for (let slot: uint32 = 0; slot < data.members.count; slot += 1) {
                    const member = file.rows.child(local, data.members.first + slot);
                    this.definitions.append(start + member);
                    this.ends.append(start + member + file.rows.width(member));
                    this.parents.append(owner + 1);
                }
            } else {
                this.ends.append(start + local + file.rows.width(local));
            }
            if (!is<ModuleConstant>(data)) {
                continue;
            }
            const found = patternNames(file, local + data.name.offset);
            for (let name: uint32 = 0; name < found.count(); name += 1) {
                const position = start + found.at(name);
                this.patterns.insert(position, 0, owner);
                this.definitions.append(position);
                this.parents.append(0);
                this.ends.append(position + file.rows.width(found.at(name)));
            }
        }
    }

    // A text of `code` in the file `home`. Its words have the numbers that they have there, and a new one gets a new number.
    append(this: mut<Syntax>, parsed: owned<ParsedFile>, home: uint32): void {
        const position = this.fileCount();
        const number = parsed.unit().key().text();
        if (number === null) {
            throw new Error("Expected a text");
        }
        exchangeRow<uint32 | null>(this.texts, number - 1, position);
        const start = this.count();
        const nodes = parsed.count();
        let words = new Uint32Vector(everyRow);
        for (let word: uint32 = 0; word < parsed.rows.words.count(); word += 1) {
            const known = this.file(home).findName(parsed.rows.words.key(word));
            words.append(known === null ? this.names : known.position);
            if (known === null) {
                this.names += 1;
            }
        }
        const scope = new Scope(home, move(words));
        appendRow(this.files, new SyntaxFile(move(parsed), position, start, 0, move(scope)));
        for (let index: uint32 = 0; index < nodes; index += 1) {
            this.units.append(position);
        }
        this.firsts.pop();
        this.outline(position);
        this.firsts.append(this.definitions.count());
    }

    // The unit for the next text in a file. A text that is refused keeps its number, so a finding in it leads to no other text.
    nextText(this: mut<Syntax>, home: uint32, text: SourceText): UnitSource {
        const id = new Id<ModuleKey>(this.fileCount());
        const unit = this.file(home)
            .parsed.unit()
            .computed(id, rowCount(this.texts) + 1, text);
        appendRow<uint32 | null>(this.texts, null);
        return move(unit);
    }

    // Whether the node is in a text of `code`.
    computed(node: NodeId): boolean {
        return this.unitOf(node) >= this.settled;
    }

    // The file whose names are visible at the node.
    homeOf(node: NodeId): uint32 {
        return this.fileOf(node).home();
    }

    // The definition with the pattern that has this new name. Null for every other node.
    patternOf(node: NodeId): uint32 | null {
        return this.patterns.lookup(node.position, 0);
    }

    language(): uint32 | null {
        return this.inner;
    }

    // The end of the files that are for all targets and not in force.
    formEnd(): uint32 {
        return this.formsEnd;
    }

    // The number of a file among the modules of the program. The source of the language is the last module. A text belongs to
    // the module with its `code`.
    moduleOf(file: uint32): uint32 {
        const home = this.file(file).home();
        return home < this.modules ? home : this.modules;
    }

    // Takes the source of the language away. It is the last one, so nothing else changes its number.
    withdraw(this: mut<Syntax>): void {
        if (this.inner === null) {
            throw new Error("The project does not have the source of the language");
        }
        this.inner = null;
        this.settled -= 1;
        const file = popRow(this.files);
        this.units.truncate(file.start);
        this.names = file.nameBase;
        this.firsts.pop();
        const definitions = this.firsts.at(this.firsts.count() - 1);
        this.definitions.truncate(definitions);
        this.parents.truncate(definitions);
        this.ends.truncate(definitions);
    }

    count(): uint32 {
        return this.units.count();
    }
    nameCount(): uint32 {
        return this.names;
    }
    fileCount(): uint32 {
        return rowCount(this.files);
    }
    file(position: owned<uint32>): borrow<SyntaxFile> {
        return rowAt(this.files, position);
    }
    unitOf(node: NodeId): uint32 {
        return this.units.at(node.position);
    }
    fileOf(node: owned<NodeId>): borrow<SyntaxFile> {
        return rowAt(this.files, this.units.at(node.position));
    }

    belongsTo(position: uint32, owner: uint32): boolean {
        const parent = this.containingDeclaration(position);
        return parent !== null && parent === owner;
    }

    containingDeclaration(position: uint32): uint32 | null {
        const parent = this.parents.at(position);
        return parent === 0 ? null : parent - 1;
    }

    // The class header ends after its last header child. Each member ends at its own subtree,
    // including when omitted private members leave gaps between definitions.
    definitionEnd(position: uint32): uint32 {
        return this.ends.at(position);
    }
    firstDefinition(file: uint32): uint32 {
        return this.firsts.at(file);
    }
    definitionCount(): uint32 {
        return this.definitions.count();
    }
    definition(position: uint32): NodeId {
        return new Id<Node>(this.definitions.at(position));
    }

    admitPass(phase: Activity, reports: mut<Reports>): boolean {
        // The size of the source of the language is always the same.
        for (let position: uint32 = 0; position < this.formEnd(); position += 1) {
            const file = this.file(position);
            if (!reports.admitWork(phase, file.parsed.count(), this.span(file.root()))) {
                return false;
            }
        }
        return true;
    }

    // For the places of a pass, by the position of the file. A text of `code` is not among them.
    offsets(): List<Units> {
        let result = createList<Units>();
        for (let position: uint32 = 0; position < this.settled; position += 1) {
            appendRow(result, new Units(this.file(position).parsed.unit().text().content()));
        }
        return move(result);
    }

    // Each common form was paired at admission with the file in force for its module.
    inForce(form: uint32): uint32 {
        const module = this.file(form).parsed.unit().inForce();
        const position = module === null ? null : this.places.lookup(module.position, 0);
        if (position === null) {
            throw new Error("Expected a file for all targets");
        }
        return position;
    }

    // A declaration of a file for all targets that is not in force.
    outlined(node: owned<NodeId>): boolean {
        const file = this.units.at(node.position);
        return file >= this.modules && file < this.formEnd();
    }

    // Null for a module that nothing reaches, and for a text that was refused before it became a file.
    find(key: ModuleKey): uint32 | null {
        const text = key.text();
        if (text !== null) {
            return rowAt(this.texts, text - 1);
        }
        return this.among(key, 0, this.modules) ?? this.among(key, this.modules, this.settled);
    }

    private among(key: ModuleKey, first: uint32, end: uint32): uint32 | null {
        let start = first;
        let limit = end;
        while (start < limit) {
            const width = limit - start;
            const middle = start + (width - (width % 2)) / 2;
            const order = this.file(middle).parsed.unit().key().compare(key);
            if (order === 0) {
                return middle;
            }
            if (order < 0) {
                start = middle + 1;
            } else {
                limit = middle;
            }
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

    // The function that a call names. A finding about `code` stands there.
    calleeSpan(call: NodeId): Span {
        const data = this.production(call);
        if (!is<Call>(data)) {
            throw new Error("Expected a call");
        }
        return this.span(data.callee.of(call));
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
        return this.fileOf(node).nameOf(identifier.name.position);
    }

    spelling(node: NodeId, identifier: Identifier): string {
        return this.fileOf(node).parsed.rows.words.key(identifier.name.position);
    }
}
