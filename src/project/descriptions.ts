// The answer of a target. Its rows become one source for each described module and one item for each id. After parsing,
// each item gets its declaration. What a statement means is decided later.
import { Id } from "../base/identity/id.js";
import { TextIndex } from "../base/text/text-index.js";
import { appendNumber } from "../base/text/digits.js";
import { IdList } from "../base/identity/list.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import type { Problems } from "../diagnostics/admission.js";
import { InputIssue } from "../diagnostics/input.js";
import type { Reports } from "../diagnostics/reports.js";
import { definitionName, spelling } from "../names/declarations/declaration.js";
import { parameters } from "../names/bindings/inputs.js";
import { type borrow, Error, is, isUint32, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { requestWidth } from "../platform/input.js";
import { type List, rowAt, rowCount } from "../platform/list.js";
import { findUnits, scalarAt, unitLength, validLabel } from "../platform/strings.js";
import { byteLength, SourceText, unitWidth } from "../platform/text.js";
import { appendScalar, appendText, createText, finishText, type TextPieces } from "../platform/unicode.js";
import type { Catalog } from "../source/catalog.js";
import { AllowedNumber, AllowedText, AllowedTruth, type Fact, InputThread, RuntimeRole, type Statement } from "../source/facts.js";
import { inputFormNamed, Item, Items, itemMember, ItemPlace, itemType, itemWhole, memberName, Omission } from "../source/items.js";
import { DescribedUnit, languagePath, type ModuleId, ModuleKey, SourcePaths, validFlag } from "../source/project.js";
import { classRole, routineRequirement } from "../syntax/tokens/declaration-roles.js";
import { Constructor, Contract, externalOperation, Field, ModuleConstant, Parameter, Routine, TypeAlias } from "../syntax/nodes/declaration.js";
import type { NodeId } from "../syntax/nodes/node.js";
import { externalClass, Identifier } from "../syntax/nodes/production.js";
import type { Syntax } from "../syntax/tree/tree.js";
import type { DescribedInput, OmissionInput, OmittedRow, ProjectInput, ReferenceInput, StatementInput } from "./input-data.js";

const space: uint32 = 0x20;
const tab: uint32 = 0x09;
const lineFeed: uint32 = 0x0a;
const carriageReturn: uint32 = 0x0d;
// The length of ` {` and of `}` with the end of the line.
const typeStart: uint32 = 3;
const typeEnd: uint32 = 2;

// Key for Items.definition. The binder keeps the alias out of the module's names.
function aliasName(omission: uint32, position: uint32): string {
    let name = createText();
    appendText(name, "Omitted_");
    appendNumber(name, omission);
    appendText(name, "_");
    appendNumber(name, position);
    return finishText(name);
}

function numeral(value: uint32): string {
    let text = createText();
    appendNumber(text, value);
    return finishText(text);
}

// Where the modules of an answer begin in the catalog. They have the order of the rows.
class Batch {
    readonly start: uint32;
    // For each row of the caller one more than the number of its described module, or zero for a file.
    private numbers: Uint32Vector;
    // The row of each item.
    owners: Uint32Vector;
    // The row of each omission.
    omitters: Uint32Vector;
    // The known types of omitted inputs of each row: one more than the first, and for each one the next. Zero ends a list.
    private heads: Uint32Vector;
    private nexts: Uint32Vector;
    private roles: TextIndex;
    // One plus the source item position. Zero means more than one supplier.
    private suppliers: Uint32Vector;
    private sources: IdList<ModuleKey>;

    constructor(start: uint32, rows: List<DescribedInput>) {
        this.start = start;
        this.numbers = new Uint32Vector(0xffff_ffff);
        this.owners = new Uint32Vector(0xffff_ffff);
        this.omitters = new Uint32Vector(0xffff_ffff);
        this.heads = zeros(rowCount(rows));
        this.nexts = new Uint32Vector(0xffff_ffff);
        this.roles = new TextIndex(0xffff_ffff);
        this.suppliers = new Uint32Vector(0xffff_ffff);
        this.sources = new IdList<ModuleKey>();
        let next: uint32 = 0;
        for (let row: uint32 = 0; row < rowCount(rows); row += 1) {
            const file = rowAt(rows, row).native === null;
            if (!file) next += 1;
            this.numbers.append(file ? 0 : next);
        }
    }

    // Keeps the omitted types with their rows. The last one comes first here, so each list has the order of the caller.
    collect(this: mut<Batch>, omitted: List<OmittedRow>, items: Items): void {
        const count = rowCount(omitted);
        this.nexts.extend(count);
        for (let slot = count; slot > 0; slot -= 1) {
            const row = rowAt(omitted, slot - 1);
            const omission = items.findOmission(row.id);
            if (!row.typed || omission === null) continue;
            const owner = this.omitters.at(omission);
            const first = this.heads.at(owner);
            this.nexts.replace(slot - 1, first);
            this.heads.replace(owner, slot);
        }
    }

    // A re-export adds no item. Ignore comparison forms and reader declarations.
    indexRoles(this: mut<Batch>, items: Items, catalog: Catalog): void {
        for (let position: uint32 = 0; position < items.count(); position += 1) {
            const item: borrow<Item> = items.at(position);
            if (item.place.start !== null) continue;
            for (let slot: uint32 = 0; slot < item.count(); slot += 1) {
                const fact = item.at(slot).fact;
                if (!is<RuntimeRole>(fact) || !fact.type) continue;
                const module = catalog.module(item.module);
                if (module === null) continue;
                const key = this.roles.intern(fact.key);
                if (key === null) throw new Error("Too many type roles");
                if (key < this.suppliers.count()) this.suppliers.replace(key, 0);
                else {
                    this.suppliers.append(position + 1);
                    this.sources.append(module);
                }
            }
        }
    }

    supplier(key: string): uint32 | null {
        const id = this.roles.lookup(key);
        return id === null || this.suppliers.at(id) === 0 ? null : id;
    }

    source(id: uint32): ModuleId { return this.sources.at(id); }
    item(id: uint32): uint32 { return this.suppliers.at(id) - 1; }

    first(row: uint32): uint32 { return this.heads.at(row); }
    next(slot: uint32): uint32 { return this.nexts.at(slot - 1); }

    // Null for a file.
    module(row: uint32): ModuleId | null {
        const number = this.numbers.at(row);
        return number === 0 ? null : new Id<ModuleKey>(this.start + number - 1);
    }
}

function invalid(row: DescribedInput, id: string | null, rule: string): InputIssue {
    return InputIssue.description(row.key, id, rule);
}

// Null if the owner is no type of this module.
function omittedName(row: DescribedInput, omission: OmissionInput, items: Items): string | null {
    if (omission.owner === null) return omission.name;
    const position = items.find(omission.owner);
    if (position === null) return null;
    const owner = items.at(position);
    if (!owner.place.form.same(itemType) || owner.module.compare(row.key) !== 0) return null;
    return memberName(owner.name, omission.name);
}

// The ids of one module. An id that comes twice is refused here, and one that is used is looked up later.
function register(row: DescribedInput, position: uint32, batch: mut<Batch>, items: mut<Items>): InputIssue | null {
    if (!row.key.valid()) return invalid(row, null, "key");
    const native = row.native;
    if (native !== null && (languagePath(native) || !validLabel(native) || !validLabel(row.content))) return invalid(row, null, "module");
    let start: uint32 = 0;
    let open = false;
    for (let slot: uint32 = 0; slot < rowCount(row.items); slot += 1) {
        const item = rowAt(row.items, slot);
        const member = item.form.same(itemMember);
        if (member && !open) return invalid(row, item.id, "member");
        if (open && !member) start += typeEnd;
        if (!validLabel(item.id)) return invalid(row, null, "id");
        if (!validLabel(item.name) || !validLabel(item.native)) return invalid(row, item.id, "name");
        const place = new ItemPlace(native === null ? null : start, item.form);
        if (!items.add(new Item(item.id, row.key, item.name, item.native, place))) return invalid(row, item.id, "id");
        batch.owners.append(position);
        const head = item.form.same(itemType);
        const rest: uint32 = head ? typeStart : 1;
        start += unitLength(item.text) + rest;
        open = head || member;
    }
    for (let slot: uint32 = 0; slot < rowCount(row.omissions); slot += 1) {
        const omission = rowAt(row.omissions, slot);
        if (!validLabel(omission.id)) return invalid(row, null, "id");
        if (!validLabel(omission.name)) return invalid(row, omission.id, "name");
        if (!validLabel(omission.reason)) return invalid(row, omission.id, "reason");
        if (omission.count !== null && !isUint32(omission.count)) return invalid(row, omission.id, "count");
        const name = omittedName(row, omission, items);
        if (name === null) return invalid(row, omission.id, "owner");
        const left = new Omission(omission.id, row.key, name, omission.count, omission.reason);
        if (!items.omit(move(left))) return invalid(row, omission.id, "id");
        batch.omitters.append(position);
    }
    return null;
}

function known(row: OmittedRow, items: mut<Items>): InputIssue | null {
    const position = items.findOmission(row.id);
    if (position === null) return InputIssue.description(null, row.id, "id");
    const key = items.omission(position).module;
    if (!isUint32(row.position)) return InputIssue.description(key, row.id, "input");
    let valid = false;
    if (row.typed) {
        const alias = aliasName(position, row.position);
        valid = validLabel(row.text) && items.editOmission(position).describe(row.position, alias);
    } else {
        const kind = inputFormNamed(row.text);
        if (kind !== null) valid = items.editOmission(position).addKind(row.position, kind);
    }
    return valid ? null : InputIssue.description(key, row.id, "input");
}

function admitted(row: Statement | null): Statement | null {
    if (row === null || !isUint32(row.position)) return null;
    const fact = row.fact;
    if (is<InputThread>(fact) && !isUint32(fact.position)) return null;
    if (is<AllowedTruth>(fact) && !validFlag(fact.value)) return null;
    return row;
}

function state(row: StatementInput, items: mut<Items>): InputIssue | null {
    const statement = admitted(row.row);
    const position = items.find(row.id);
    if (position !== null) {
        if (statement !== null && items.edit(position).state(statement)) return null;
        return InputIssue.description(items.at(position).module, row.id, row.name);
    }
    const omission = items.findOmission(row.id);
    if (omission === null) return InputIssue.description(null, row.id, "id");
    if (statement !== null) {
        const fact: Fact = statement.fact;
        if (is<AllowedText | AllowedNumber | AllowedTruth>(fact) && items.editOmission(omission).addValue(statement.position, fact)) return null;
    }
    return InputIssue.description(items.omission(omission).module, row.id, row.name);
}

// The text of a described module: its declarations, the types of omitted inputs, and its imports and exports.
class Description {
    private readonly module: ModuleKey;
    private output: TextPieces;
    private length: uint32;
    private references: IdList<ModuleKey>;

    constructor(module: ModuleKey) {
        this.module = module;
        this.output = createText();
        this.length = 0;
        this.references = new IdList<ModuleKey>();
    }

    private write(this: mut<Description>, text: string): void {
        appendText(this.output, text);
        this.length += unitLength(text);
    }

    // What follows is written for this id.
    begin(id: string, items: mut<Items>): void { items.begin(this.module, this.length, id); }

    declare(this: mut<Description>, row: DescribedInput, items: mut<Items>): void {
        let open = false;
        for (let slot: uint32 = 0; slot < rowCount(row.items); slot += 1) {
            const item = rowAt(row.items, slot);
            if (open && !item.form.same(itemMember)) this.write("}\n");
            open = !item.form.same(itemWhole);
            this.begin(item.id, items);
            this.write(item.text);
            this.write(item.form.same(itemType) ? " {\n" : "\n");
        }
        if (open) this.write("}\n");
    }

    omit(this: mut<Description>, alias: string, type: string): void {
        this.write("type ");
        this.write(alias);
        this.write(" = ");
        this.write(type);
        this.write(";\n");
    }

    refer(this: mut<Description>, reference: ReferenceInput, items: Items, batch: Batch): boolean {
        if (!validLabel(reference.name)) return false;
        let position: uint32;
        let module: ModuleId;
        if (reference.byRole) {
            const supplier = batch.supplier(reference.id);
            if (supplier === null) return false;
            position = batch.item(supplier);
            module = batch.source(supplier);
        } else {
            const found = items.find(reference.id);
            if (found === null || items.at(found).place.form.same(itemMember)) return false;
            const owner = batch.module(batch.owners.at(found));
            if (owner === null) return false;
            position = found;
            module = owner;
        }
        this.write(reference.exported ? "export { " : "import type { ");
        this.write(items.at(position).name);
        this.write(" as ");
        this.write(reference.name);
        this.write(" } from \"");
        const target = numeral(this.references.count());
        this.write(target);
        this.write("\";\n");
        this.references.append(module);
        return true;
    }

    // Null if the text is no text.
    finish(this: owned<Description>, catalog: mut<Catalog>, key: ModuleKey, native: string): uint32 | null {
        const text = finishText(this.output);
        const bytes = byteLength(text);
        if (bytes === null) return null;
        const empty = new IdList<ModuleKey>();
        const references = move(this.references);
        this.references = move(empty);
        catalog.add(key, new SourcePaths(key.module, key.module, native), new SourceText(text, bytes), new DescribedUnit(move(references)), false);
        return bytes;
    }
}

// Null if a reference is wrong. The problem says which.
function compose(input: ProjectInput, position: uint32, items: mut<Items>, batch: Batch, problems: mut<Problems>): Description | null {
    const row = rowAt(input.descriptions, position);
    let text = new Description(row.key);
    text.declare(row, items);
    for (let slot = batch.first(position); slot !== 0; slot = batch.next(slot)) {
        const omitted = rowAt(input.omitted, slot - 1);
        const omission = items.findOmission(omitted.id);
        if (omission === null) continue;
        text.begin(omitted.id, items);
        text.omit(aliasName(omission, omitted.position), omitted.text);
    }
    for (let slot: uint32 = 0; slot < rowCount(row.references); slot += 1) {
        const reference = rowAt(row.references, slot);
        text.begin(reference.id, items);
        if (text.refer(reference, items, batch)) continue;
        problems.invalid(invalid(row, reference.id, "reference"));
        return null;
    }
    return move(text);
}

// False if the module exists, if its text is wrong or if a limit is reached.
function publish(text: owned<Description>, row: DescribedInput, native: string, catalog: mut<Catalog>, problems: mut<Problems>): boolean {
    if (catalog.find(row.key) !== null) {
        problems.invalid(InputIssue.duplicate(row.key));
        return false;
    }
    const bytes = move(text).finish(catalog, row.key, native);
    if (bytes === null) problems.invalid(invalid(row, null, "text"));
    else problems.admitBytes(row.key, requestWidth(bytes));
    return !problems.stopped();
}

function first(issue: owned<InputIssue | null>, problems: mut<Problems>): boolean {
    if (issue === null) return false;
    problems.invalid(move(issue));
    return true;
}

// The answer as a whole. The described modules are in the catalog afterwards, and `described` gets their ids.
export function admitDescriptions(input: ProjectInput, catalog: mut<Catalog>, described: mut<IdList<ModuleKey>>,
    problems: mut<Problems>, reports: mut<Reports>): Items {
    let items = new Items();
    const count = rowCount(input.descriptions);
    let batch = new Batch(catalog.count(), input.descriptions);
    if (!problems.admitRows(rowCount(input.statements), reports)) return move(items);
    if (!problems.admitRows(rowCount(input.omitted), reports)) return move(items);
    for (let position: uint32 = 0; position < count; position += 1) {
        const row = rowAt(input.descriptions, position);
        if (!problems.admitRows(rowCount(row.items), reports) || !problems.admitRows(rowCount(row.references), reports)
            || !problems.admitRows(rowCount(row.omissions), reports)) return move(items);
        if (first(register(row, position, batch, items), problems)) return move(items);
        if (row.native !== null && !problems.admitModules(1)) return move(items);
    }
    for (let slot: uint32 = 0; slot < rowCount(input.omitted); slot += 1) {
        if (first(known(rowAt(input.omitted, slot), items), problems)) return move(items);
    }
    for (let slot: uint32 = 0; slot < rowCount(input.statements); slot += 1) {
        if (first(state(rowAt(input.statements, slot), items), problems)) return move(items);
    }
    batch.collect(input.omitted, items);
    batch.indexRoles(items, catalog);
    for (let position: uint32 = 0; position < count; position += 1) {
        const row = rowAt(input.descriptions, position);
        const native = row.native;
        const module = batch.module(position);
        if (native === null || module === null) {
            if (rowCount(row.references) === 0) continue;
            problems.invalid(invalid(row, null, "reference"));
            return move(items);
        }
        const text = compose(input, position, items, batch, problems);
        if (text === null || !publish(move(text), row, native, catalog, problems)) return move(items);
        described.append(module);
    }
    return move(items);
}

// Without blanks, so that `f(int32, string)` and `f( int32,string )` are the same.
function appendCompact(output: mut<TextPieces>, text: string): void {
    let offset: uint32 = 0;
    while (true) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) return;
        if (scalar !== space && scalar !== tab && scalar !== lineFeed && scalar !== carriageReturn) appendScalar(output, scalar);
        offset += unitWidth(scalar);
    }
}

function compact(text: string): string {
    let output = createText();
    appendCompact(output, text);
    return finishText(output);
}

// The name of a function with the types of its inputs, as they are written.
function written(syntax: Syntax, node: NodeId): string {
    let output = createText();
    appendText(output, spelling(syntax, definitionName(syntax, node)));
    appendText(output, "(");
    const inputs = parameters(syntax, node);
    if (inputs === null) throw new Error("Expected a function");
    const source = syntax.fileOf(node).parsed.unit().text();
    for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
        const input = syntax.child(node, inputs.first + slot);
        const data = syntax.production(input);
        if (!is<Parameter>(data) || data.annotation === null) throw new Error("Expected the type of an input");
        const span = syntax.span(data.annotation.of(input));
        const text = source.slice(span.start(), span.end());
        if (slot !== 0) appendText(output, ",");
        if (text !== null) appendCompact(output, text);
    }
    appendText(output, ")");
    return finishText(output);
}

// What stands in a file for something of the platform.
function external(syntax: Syntax, node: NodeId): boolean {
    const data = syntax.production(node);
    return externalClass(data) || (is<Routine>(data) || is<Constructor>(data)) && externalOperation(data);
}

// A described type has a separate row for each member. Declarations without a contract cannot take statements.
function matches(syntax: Syntax, node: NodeId, item: Item): boolean {
    const data = syntax.production(node);
    if (item.place.form.same(itemType)) {
        return is<Contract>(data) && (classRole(data.role) ? externalClass(data) : item.count() === 0);
    }
    if (item.place.form.same(itemWhole)) {
        if (is<Routine>(data)) return externalOperation(data);
        return is<TypeAlias | ModuleConstant>(data) && item.count() === 0;
    }
    if (is<Routine>(data) && data.modifiers.role.same(routineRequirement)) {
        return item.count() === 0 || item.obligation() !== null;
    }
    return is<Field>(data) || ((is<Routine>(data) || is<Constructor>(data)) && externalOperation(data));
}

// The condition must be acknowledged at an explicit call. A release hook has no such site.
function checkedCall(syntax: Syntax, node: NodeId): boolean {
    const data = syntax.production(node);
    if (is<Constructor>(data)) return data.body !== null;
    return is<Routine>(data) && (data.body !== null || data.modifiers.role.same(routineRequirement))
        && data.modifiers.decorator === null
        && is<Identifier>(syntax.production(data.name.of(node)));
}

// The one declaration of a file with this name. A name with types also chooses between overloads.
function named(syntax: Syntax, file: uint32, name: string): NodeId | null {
    const typed = findUnits(name, "(", 0) !== null;
    const wanted = typed ? compact(name) : name;
    let found: NodeId | null = null;
    for (let position = syntax.firstDefinition(file); position < syntax.firstDefinition(file + 1); position += 1) {
        const node = syntax.definition(position);
        const owner = syntax.containingDeclaration(position);
        if (is<Field>(syntax.production(node))) {
            if (typed || owner === null || !externalClass(syntax.production(syntax.definition(owner)))) continue;
        } else if (!external(syntax, node) && !checkedCall(syntax, node)) continue;
        const short = typed && !is<Contract>(syntax.production(node)) ? written(syntax, node)
            : spelling(syntax, definitionName(syntax, node));
        const own = owner === null ? short : memberName(spelling(syntax, definitionName(syntax, syntax.definition(owner))), short);
        if (own !== wanted) continue;
        if (found !== null) return null;
        found = node;
    }
    return found;
}

// Each item of a described module is the next declaration of its text, or the next member of a type. Behind them stand only the omitted types.
function follow(syntax: mut<Syntax>, file: uint32, row: DescribedInput, start: uint32, aliases: uint32): InputIssue | null {
    const count = rowCount(row.items);
    let next: uint32 = 0;
    let head: uint32 | null = null;
    for (let position = syntax.firstDefinition(file); position < syntax.firstDefinition(file + 1); position += 1) {
        const owner = syntax.containingDeclaration(position);
        if (owner !== null && (head === null || owner !== head)) continue;
        const node = syntax.definition(position);
        if (next >= count && owner === null) {
            const alias = spelling(syntax, definitionName(syntax, node));
            syntax.items.define(alias, position);
            next += 1;
            continue;
        }
        if (next >= count) return invalid(row, null, "declaration");
        const item: borrow<Item> = syntax.items.at(start + next);
        const id = item.id;
        const begins = item.place.start;
        const member = item.place.form.same(itemMember);
        const placed = begins !== null && syntax.span(node).start() === begins && member === (owner !== null);
        if (!placed || (!member && spelling(syntax, definitionName(syntax, node)) !== item.name)) return invalid(row, id, "declaration");
        if (!matches(syntax, node, item)) return invalid(row, id, "declaration");
        if (item.place.form.same(itemType)) head = position;
        syntax.items.place(node.position, start + next);
        next += 1;
    }
    if (next === count + aliases) return null;
    return invalid(row, next < count ? rowAt(row.items, next).id : null, "declaration");
}

function aliasCount(items: Items, row: DescribedInput): uint32 {
    let count: uint32 = 0;
    for (let slot: uint32 = 0; slot < rowCount(row.omissions); slot += 1) {
        const position = items.findOmission(rowAt(row.omissions, slot).id);
        if (position === null) throw new Error("Missing omission");
        const omission = items.omission(position);
        for (let input: uint32 = 0; input < omission.inputCount(); input += 1) if (omission.input(input).alias !== null) count += 1;
    }
    return count;
}

// Gives each item its declaration. A file that no root reaches is not read, and what is stated about it neither.
export function placeItems(input: ProjectInput, catalog: Catalog, syntax: mut<Syntax>): InputIssue | null {
    let start: uint32 = 0;
    for (let position: uint32 = 0; position < rowCount(input.descriptions); position += 1) {
        const row = rowAt(input.descriptions, position);
        const count = rowCount(row.items);
        const file = syntax.find(row.key);
        if (row.native !== null) {
            if (file === null) throw new Error("A described module was not read");
            if (!syntax.file(file).parsed.complete()) return invalid(row, null, "text");
            const aliases = aliasCount(syntax.items, row);
            const issue = follow(syntax, file, row, start, aliases);
            if (issue !== null) return move(issue);
        } else {
            const module = catalog.find(row.key);
            if (module === null) return invalid(row, null, "module");
            if (!catalog.matches(module, row.content)) return invalid(row, null, "text");
            if (file !== null) {
                for (let slot: uint32 = 0; slot < count; slot += 1) {
                    const node = named(syntax, file, rowAt(row.items, slot).name);
                    // What cannot be read has a finding already.
                    if (node === null && !syntax.file(file).parsed.complete()) continue;
                    if (node === null || (checkedCall(syntax, node) && syntax.items.at(start + slot).obligation() === null)
                        || !syntax.items.place(node.position, start + slot)) {
                        return invalid(row, rowAt(row.items, slot).id, "name");
                    }
                }
            }
        }
        start += count;
    }
    return null;
}
