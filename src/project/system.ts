// Part 13 §7. Source discovery is complete. Only the platform question is still open.
import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import { TextIndex } from "../base/text/text-index.js";
import { chargeResolution } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { CoreCatalog, type CoreDeclaration, attrNative } from "../names/declarations/core.js";
import { included } from "../names/declarations/language.js";
import { ModuleValues, nameAt } from "../names/declarations/outline.js";
import type { Discovery } from "../names/modules/discovery.js";
import { explicitExports } from "../names/modules/stars.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { Evidence } from "../program/assembly/native-evidence.js";
import { systemContract } from "../signatures/inputs/runtime.js";
import { Item, ItemPlace, itemWhole } from "../source/items.js";
import type { Span } from "../source/span.js";
import { RuntimeRole } from "../source/facts.js";
import type { ModuleKey } from "../source/project.js";
import type { ParsedFile } from "../syntax/events/file.js";
import { Siblings } from "../syntax/nodes/children.js";
import { Link, ModuleList, Routine } from "../syntax/nodes/declaration.js";
import { Binary, Call, FieldValue, Member, RecordLiteral, Unary } from "../syntax/nodes/expression.js";
import { Identifier, TextLiteral } from "../syntax/nodes/production.js";
import { Block, Branch, Evaluation, Return } from "../syntax/nodes/statement.js";
import { moduleExportList, moduleImport, namespaceLink, ordinaryLink } from "../syntax/tokens/declaration-roles.js";
import { falseLiteral, type Primitive, primitiveBooleanType, trueLiteral } from "../syntax/tokens/leaves.js";
import { binaryLogicalAnd, binaryLogicalOr, evaluateThrow, unaryLogicalNot } from "../syntax/tokens/operation-roles.js";
import type { Admitted } from "./input.js";
import type { ProjectInput } from "./input-data.js";

// A source name has a local and an exported position. A step passes a
// named value or the whole exported set, without opening a native file.
function local(module: uint32): uint32 { return module * 2; }
function published(module: uint32): uint32 { return local(module) + 1; }

class Step implements ImplicitlyCopyable {
    readonly name: uint32 | null;
    readonly alias: uint32 | null;
    readonly to: uint32;
    readonly next: uint32;

    constructor(name: uint32 | null, alias: uint32 | null, to: uint32, next: uint32) {
        this.name = name;
        this.alias = alias;
        this.to = to;
        this.next = next;
    }
}

// An answer is a set of (module side, name) pairs reached by one
// declaration role. Each pair is enqueued just once, including cycles.
class HeaderPaths {
    private words: TextIndex;
    private routes: Routes;
    private spaces: PairIndex;
    private attributes: uint32;
    private markers: List<CoreDeclaration>;
    directives: PairIndex;
    natives: PairIndex;
    queries: PairIndex;

    constructor(discovery: Discovery, admitted: Admitted, reports: mut<Reports>) {
        this.words = new TextIndex(0xffff_ffff);
        this.routes = new Routes(admitted.catalog.count());
        this.spaces = new PairIndex();
        this.attributes = published(admitted.catalog.count());
        this.directives = new PairIndex();
        this.natives = new PairIndex();
        this.queries = new PairIndex();
        this.markers = createList<CoreDeclaration>();
        const core = new CoreCatalog();
        for (let i: uint32 = 0; i < core.count(); i += 1) {
            const entry = core.at(i);
            const marker = entry.marker();
            if (!entry.isDirective() && (marker === null || !marker.same(attrNative))) continue;
            const word = this.word(entry.name);
            appendRow(this.markers, entry);
            if (entry.isDirective()) this.directives.insert(this.attributes, word, 0);
            else this.natives.insert(this.attributes, word, 0);
        }
        for (let i: uint32 = 0; i < discovery.fileCount(); i += 1) {
            const file = discovery.file(i);
            if (!reports.admitWork(chargeResolution, file.count(), file.rows.span(0))) return;
            if (!file.unit().form()) this.collect(discovery, admitted, i);
        }
    }

    private word(this: mut<HeaderPaths>, name: string): uint32 {
        const index = this.words.intern(name);
        if (index === null) throw new Error("Too many source names");
        return index;
    }

    private origin(discovery: Discovery, admitted: Admitted, file: uint32, path: uint32): uint32 | null {
        const name = discovery.file(file).pathText(path);
        const marker = rowAt(this.markers, 0);
        if (included(name, marker.home, marker.name)) return this.attributes;
        const edge = discovery.request(file, path);
        if (edge === null) return null;
        const id = is<Id<ModuleKey>>(edge) ? edge : admitted.paths.destination(edge);
        return id === null ? null : published(id.position);
    }

    private stars(this: mut<HeaderPaths>, file: ParsedFile, owner: uint32): void {
        const names = explicitExports(file);
        this.routes.stars.replace(owner, 1);
        for (let i: uint32 = 0; i < names.count(); i += 1) {
            const word = this.word(names.key(i));
            this.routes.own.insert(published(owner), word, 0);
        }
    }

    private collect(this: mut<HeaderPaths>, discovery: Discovery, admitted: Admitted, index: uint32): void {
        const file = discovery.file(index);
        const owner = file.unit().id().position;
        let path: uint32 = 0;
        for (let i: uint32 = 0; i < file.rows.childCount(0); i += 1) {
            const node = file.rows.child(0, i);
            const list = file.rows.production(node);
            if (!is<ModuleList>(list)) continue;
            const from = list.path === null ? local(owner) : this.origin(discovery, admitted, index, path);
            if (list.path !== null) path += 1;
            if (from === null || (!list.role.same(moduleImport) && !list.role.same(moduleExportList))) continue;
            const to = list.role.same(moduleImport) ? local(owner) : published(owner);
            if (list.whole) {
                if (!this.routes.hasStars(owner)) this.stars(file, owner);
                this.routes.pass(from, to, null, null);
            }
            for (let j: uint32 = 0; j < list.links.count; j += 1) {
                const at = file.rows.child(node, list.links.first + j);
                const link = file.rows.production(at);
                if (!is<Link>(link)) continue;
                const name = this.word(nameAt(file, at + link.name.offset));
                const alias = link.alias === null ? name : this.word(nameAt(file, at + link.alias.offset));
                if (link.role.same(namespaceLink)) this.spaces.insert(to, alias, from);
                else if (link.role.same(ordinaryLink)) this.routes.pass(from, to, name, alias);
            }
        }
        const origin = this.attributes;
        for (let i: uint32 = 0; i < discovery.ambientCount(); i += 1) {
            const row = discovery.ambientAt(i);
            if (row.owner !== file.unit().key().instance) continue;
            const values = new ModuleValues(file);
            for (let j: uint32 = 0; j < rowCount(this.markers); j += 1) {
                const marker = rowAt(this.markers, j);
                if (!included(row.specifier, marker.home, marker.name)) continue;
                const name = file.rows.words.lookup(marker.name);
                if (name === null || !values.unbound(name)) continue;
                const word = this.words.lookup(marker.name);
                if (word !== null) this.routes.pass(origin, local(owner), word, word);
            }
        }
    }

    resolveMarkers(this: mut<HeaderPaths>, reports: mut<Reports>, site: Span): void {
        this.routes.propagate(this.directives, reports, site);
        this.routes.propagate(this.natives, reports, site);
    }

    resolveQueries(this: mut<HeaderPaths>, reports: mut<Reports>, site: Span): void {
        this.routes.propagate(this.queries, reports, site);
    }

    private has(from: uint32, name: string, known: PairIndex): boolean {
        const word = this.words.lookup(name);
        return word !== null && known.lookup(from, word) !== null;
    }

    private member(file: ParsedFile, member: Member, node: uint32, known: PairIndex): boolean {
        const at = node + member.receiver.offset;
        if (!is<Identifier>(file.rows.production(at)) || !is<Identifier>(file.rows.production(node + member.name.offset))) return false;
        const word = this.words.lookup(nameAt(file, at));
        if (word === null) return false;
        const source = this.spaces.lookup(local(file.unit().id().position), word);
        return source !== null && this.has(source, nameAt(file, node + member.name.offset), known);
    }

    marker(file: ParsedFile, values: ModuleValues, node: uint32, known: PairIndex): boolean {
        const data = file.rows.production(node);
        if (is<Member>(data)) return values.unique(file, node + data.receiver.offset) && this.member(file, data, node, known);
        return is<Identifier>(data) && (values.unique(file, node) || values.unbound(data.name.position))
            && this.has(local(file.unit().id().position), nameAt(file, node), known);
    }

    declare(this: mut<HeaderPaths>, file: ParsedFile, name: string, exported: boolean): void {
        const module = file.unit().id().position;
        const word = this.word(name);
        this.queries.insert(local(module), word, 0);
        if (exported) this.queries.insert(published(module), word, 0);
    }

    uses(file: ParsedFile): Uint32Vector | null {
        const owner = local(file.unit().id().position);
        let names = new TextIndex(0xffff_ffff);
        for (let i: uint32 = 0; i < file.rows.words.count(); i += 1) {
            const name = file.rows.words.key(i);
            const word = this.words.lookup(name);
            if (word !== null && (this.queries.lookup(owner, word) !== null || this.spaces.lookup(owner, word) !== null)) names.intern(name);
        }
        if (names.count() === 0) return null;
        const values = new ModuleValues(file);
        let uses = values.uses(file, names);
        if (this.spaces.count() === 0) return move(uses);
        for (let node: uint32 = 0; node < file.count(); node += 1) {
            const data = file.rows.production(node);
            if (is<Member>(data) && uses.at(node + data.receiver.offset) !== 0 && this.member(file, data, node, this.queries)) uses.replace(node, 1);
            if (is<Identifier>(data) && uses.at(node) !== 0 && !this.has(owner, nameAt(file, node), this.queries)) uses.replace(node, 0);
        }
        return move(uses);
    }
}

class Routes {
    private first: Uint32Vector;
    private steps: List<Step>;
    stars: Uint32Vector;
    own: PairIndex;

    constructor(count: uint32) {
        this.first = zeros(2 * (count + 1));
        this.steps = createList<Step>();
        this.stars = zeros(count);
        this.own = new PairIndex();
    }

    hasStars(module: uint32): boolean { return this.stars.at(module) !== 0; }

    pass(this: mut<Routes>, from: uint32, to: uint32, name: uint32 | null, alias: uint32 | null): void {
        appendRow(this.steps, new Step(name, alias, to, this.first.at(from)));
        this.first.replace(from, rowCount(this.steps));
    }

    propagate(found: mut<PairIndex>, reports: mut<Reports>, site: Span): void {
        for (let i: uint32 = 0; i < found.count(); i += 1) {
            const name = found.rightAt(i);
            let next = this.first.at(found.leftAt(i));
            while (next !== 0) {
                if (!reports.admitWork(chargeResolution, 1, site)) return;
                const step = rowAt(this.steps, next - 1);
                next = step.next;
                if (step.name === null ? this.own.lookup(step.to, name) !== null : step.name !== name) continue;
                found.insert(step.to, step.alias ?? name, 0);
            }
        }
    }
}

// Only facts already supplied for a source declaration can answer a question.
// Collect all statements for that item, including any that invalidate its role.
class Supplied {
    private names: TextIndex;
    private declared: PairIndex;

    constructor(input: ProjectInput, admitted: Admitted) {
        this.names = new TextIndex(0xffff_ffff);
        this.declared = new PairIndex();
        let roles = new TextIndex(0xffff_ffff);
        const count = rowCount(input.statements);
        for (let i: uint32 = 0; i < count; i += 1) {
            const statement = rowAt(input.statements, i);
            const row = statement.row;
            if (row !== null && is<RuntimeRole>(row.fact) && row.fact.key === "target.linux") roles.intern(statement.id);
        }
        if (roles.count() === 0) return;
        let first = zeros(roles.count());
        let next = zeros(count);
        for (let i = count; i !== 0; i -= 1) {
            const role = roles.lookup(rowAt(input.statements, i - 1).id);
            if (role === null) continue;
            next.replace(i - 1, first.at(role));
            first.replace(role, i);
        }
        for (let i: uint32 = 0; i < rowCount(input.descriptions); i += 1) {
            const description = rowAt(input.descriptions, i);
            if (description.native !== null) continue;
            const module = admitted.catalog.find(description.key);
            if (module === null) continue;
            for (let j: uint32 = 0; j < rowCount(description.items); j += 1) {
                const source = rowAt(description.items, j);
                const role = roles.lookup(source.id);
                if (role === null) continue;
                let item = new Item(source.id, description.key, source.name, source.native, new ItemPlace(null, itemWhole));
                let at = first.at(role);
                while (at !== 0) {
                    const row = rowAt(input.statements, at - 1).row;
                    if (row === null || !item.state(row)) break;
                    at = next.at(at - 1);
                }
                if (at !== 0 || !systemContract(item)) continue;
                const name = this.names.intern(source.name);
                if (name !== null) this.declared.insert(module.position, name, 1);
            }
        }
    }

    has(file: ParsedFile, name: string): boolean {
        const word = this.names.lookup(name);
        return word !== null && this.declared.lookup(file.unit().id().position, word) !== null;
    }
}

// Leave other attributes to their normal admission phase. The field is just
// a filter, the regular evidence reader and systemContract decide the answer.
function asksSystem(file: ParsedFile, node: uint32): boolean {
    const data = file.rows.production(node);
    if (!is<RecordLiteral>(data)) return false;
    for (let i: uint32 = 0; i < data.fields.count; i += 1) {
        const at = file.rows.child(node, data.fields.first + i);
        const field = file.rows.production(at);
        if (!is<FieldValue>(field) || !is<Identifier>(file.rows.production(at + field.name.offset))) continue;
        if (nameAt(file, at + field.name.offset) !== "runtime") continue;
        const value = file.rows.production(at + field.value.offset);
        return is<TextLiteral>(value) && value.text === "target.linux";
    }
    return false;
}

function markerOf(file: ParsedFile, paths: HeaderPaths, values: ModuleValues, position: uint32): uint32 | null {
    let i = position;
    let result: uint32 | null = null;
    while (i !== 0) {
        i -= 1;
        const node = file.rows.child(0, i);
        const call = file.rows.production(node);
        if (!is<Call>(call)) break;
        if (call.typeArguments !== null || !paths.marker(file, values, node + call.callee.offset, paths.directives)) return null;
        for (let j: uint32 = 0; j < call.inputs.count; j += 1) {
            const at = file.rows.child(node, call.inputs.first + j);
            const marker = file.rows.production(at);
            if (!is<Call>(marker) || !paths.marker(file, values, at + marker.callee.offset, paths.natives)) continue;
            if (result !== null || marker.inputs.count !== 1 || !asksSystem(file, file.rows.child(at, marker.inputs.first))) return null;
            result = at;
        }
    }
    return result;
}

function admitQueries(file: mut<ParsedFile>, paths: mut<HeaderPaths>, supplied: Supplied, linux: boolean, reports: mut<Reports>): void {
    const values = new ModuleValues(file);
    for (let i: uint32 = 0; i < file.rows.childCount(0); i += 1) {
        const node = file.rows.child(0, i);
        const row = file.rows.production(node);
        if (!is<Routine>(row) || row.body !== null || row.result === null || row.modifiers.suspension !== null
            || row.parameters.inputs.count !== 0 || row.parameters.typeParameters !== null || row.parameters.receiver !== null) continue;
        const result = file.rows.production(node + row.result.offset);
        if (!is<Primitive>(result) || !result.same(primitiveBooleanType) || !values.unique(file, node + row.name.offset)) continue;
        const name = nameAt(file, node + row.name.offset);
        const marker = markerOf(file, paths, values, i);
        if (marker === null) {
            if (supplied.has(file, name)) paths.declare(file, name, row.modifiers.exported);
            continue;
        }
        let item = new Item(name, file.unit().key(), name, name, new ItemPlace(null, itemWhole));
        let reader = new Evidence(file, reports, item);
        if (!reader.read(marker, null) || reader.binding !== null || !systemContract(item)) continue;
        file.rememberSystem(node, marker, linux, move(item));
        paths.declare(file, name, row.modifiers.exported);
    }
}

// Zero is unknown. The low bits distinguish yes and no. Bit four retains an evaluated prefix.
const yes: uint32 = 1;
const no: uint32 = 2;
const prefix: uint32 = 4;

function fixed(file: mut<ParsedFile>, index: uint32, choice: uint32): void {
    file.rows.select(index, null, choice === yes ? trueLiteral : falseLiteral);
}

function logic(file: mut<ParsedFile>, choices: Uint32Vector, index: uint32, row: Binary): uint32 {
    const and = row.operator.same(binaryLogicalAnd);
    if (!and && !row.operator.same(binaryLogicalOr)) return 0;
    const stop = and ? no : yes;
    const left = choices.at(index + row.left.offset);
    const right = choices.at(index + row.right.offset);
    if ((left & 3) === stop) {
        if (left === stop) fixed(file, index, stop);
        else fixed(file, index + row.right.offset, stop);
        return left;
    }
    if (left !== 0 && right !== 0) return right | (left & prefix);
    return (right & 3) === stop ? stop | prefix : 0;
}

function ends(file: ParsedFile, node: uint32): boolean {
    let at = node;
    while (true) {
        const row = file.rows.production(at);
        if (is<Return>(row)) return true;
        if (is<Evaluation>(row)) return row.role.same(evaluateThrow);
        if (!is<Block>(row) || row.statements.count === 0) return false;
        at = file.rows.child(at, row.statements.first + row.statements.count - 1);
    }
}

function empty(file: mut<ParsedFile>, at: uint32): void {
    file.rows.select(at, null, new Block(new Siblings(0, 0)));
}

function arm(file: mut<ParsedFile>, at: uint32, row: Branch, choice: uint32): boolean {
    const take = (choice & 3) === yes;
    if ((choice & prefix) !== 0) {
        if (!take) empty(file, at + row.consequent.offset);
        else if (row.alternative !== null) empty(file, at + row.alternative.offset);
        return false;
    }
    if (!take && row.alternative === null) empty(file, at);
    else file.rows.select(at, take ? 1 : 2, new Block(new Siblings(0, 1)));
    return ends(file, at);
}

function select(file: mut<ParsedFile>, uses: Uint32Vector, linux: boolean): void {
    let choices = zeros(file.count());
    let index = file.count();
    while (index !== 0) {
        index -= 1;
        const row = file.rows.production(index);
        if (is<Call>(row) && row.inputs.count === 0 && row.typeArguments === null) {
            if (uses.at(index + row.callee.offset) === 0) continue;
            const answer = linux ? yes : no;
            fixed(file, index, answer);
            choices.replace(index, answer);
        } else if (is<Unary>(row) && row.operator.same(unaryLogicalNot)) {
            const inner = choices.at(index + row.operand.offset);
            if (inner !== 0) choices.replace(index, inner ^ 3);
        } else if (is<Binary>(row)) {
            const answer = logic(file, choices, index, row);
            choices.replace(index, answer);
        } else if (is<Branch>(row)) {
            const test = choices.at(index + row.test.offset);
            if (test !== 0 && arm(file, index, row, test)) choices.replace(index, yes);
        } else if (is<Block>(row)) {
            let stopped = false;
            for (let i: uint32 = 0; i < row.statements.count; i += 1) {
                const child = file.rows.child(index, row.statements.first + i);
                if (stopped) empty(file, child);
                else stopped = choices.at(child) === yes;
            }
        }
    }
}

export function selectSystem(discovery: mut<Discovery>, admitted: Admitted, input: ProjectInput, linux: boolean, reports: mut<Reports>): void {
    if (discovery.fileCount() === 0) return;
    const site = discovery.file(0).rows.span(0);
    let paths = new HeaderPaths(discovery, admitted, reports);
    if (reports.stopped()) return;
    paths.resolveMarkers(reports, site);
    const supplied = new Supplied(input, admitted);
    for (let i: uint32 = 0; i < discovery.fileCount(); i += 1) {
        if (reports.stopped()) return;
        if (!discovery.file(i).unit().form()) admitQueries(discovery.selectFile(i), paths, supplied, linux, reports);
    }
    paths.resolveQueries(reports, site);
    if (reports.stopped()) return;
    for (let i: uint32 = 0; i < discovery.fileCount(); i += 1) {
        if (discovery.file(i).unit().form()) continue;
        const uses = paths.uses(discovery.file(i));
        if (uses === null) continue;
        discovery.beforeSelection(i);
        select(discovery.selectFile(i), uses, linux);
    }
    discovery.activeUses(admitted.paths);
}
