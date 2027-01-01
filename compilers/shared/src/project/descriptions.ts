// The answer of a target. Its rows become one source for each described module and one item for each id. After parsing,
// each item gets its declaration. What a statement means is decided later.
import { Id } from "../base/identity/id.js";
import { appendNumber } from "../base/text/digits.js";
import { IdList } from "../base/identity/list.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import type { Problems } from "../diagnostics/admission.js";
import { InputIssue } from "../diagnostics/input.js";
import type { Reports } from "../diagnostics/reports.js";
import { definitionName, spelling } from "../names/declarations/declaration.js";
import { type borrow, Error, is, isUint32, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { requestWidth } from "../platform/input.js";
import { type List, rowAt, rowCount } from "../platform/list.js";
import { unitLength, validLabel } from "../platform/strings.js";
import { byteLength, SourceText } from "../platform/text.js";
import { appendText, createText, finishText, type TextPieces } from "../platform/unicode.js";
import type { Catalog } from "../source/catalog.js";
import { AllowedNumber, AllowedText, AllowedTruth, type Fact, InputThread, type Statement } from "../source/facts.js";
import {
    inputFormNamed,
    Item,
    Items,
    itemMember,
    ItemPlace,
    itemType,
    itemWhole,
    memberName,
    Omission,
} from "../source/items.js";
import { DescribedUnit, languagePath, type ModuleId, ModuleKey, SourcePaths, validFlag } from "../source/project.js";
import { contractExternalClass, classRole, routineRequirement } from "../syntax/tokens/declaration-roles.js";
import {
    Constructor,
    Contract,
    externalOperation,
    Field,
    ModuleConstant,
    Routine,
    TypeAlias,
} from "../syntax/nodes/declaration.js";
import type { NodeId } from "../syntax/nodes/node.js";
import type { Syntax } from "../syntax/tree/tree.js";
import type {
    DescribedInput,
    OmissionInput,
    OmittedRow,
    ProjectInput,
    ReferenceInput,
    StatementInput,
} from "./input-data.js";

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
    // The row of each item.
    owners: Uint32Vector;
    // The row of each omission.
    omitters: Uint32Vector;
    // The known types of omitted inputs of each row: one more than the first, and for each one the next. Zero ends a list.
    private heads: Uint32Vector;
    private nexts: Uint32Vector;

    constructor(start: uint32, rows: List<DescribedInput>) {
        this.start = start;
        this.owners = new Uint32Vector(0xffff_ffff);
        this.omitters = new Uint32Vector(0xffff_ffff);
        this.heads = zeros(rowCount(rows));
        this.nexts = new Uint32Vector(0xffff_ffff);
    }

    // Keeps the omitted types with their rows. The last one comes first here, so each list has the order of the caller.
    collect(this: mut<Batch>, omitted: List<OmittedRow>, items: Items): void {
        const count = rowCount(omitted);
        this.nexts.extend(count);
        for (let slot = count; slot > 0; slot -= 1) {
            const row = rowAt(omitted, slot - 1);
            const omission = items.findOmission(row.id);
            if (!row.typed || omission === null) {
                continue;
            }
            const owner = this.omitters.at(omission);
            const first = this.heads.at(owner);
            this.nexts.replace(slot - 1, first);
            this.heads.replace(owner, slot);
        }
    }

    first(row: uint32): uint32 {
        return this.heads.at(row);
    }
    next(slot: uint32): uint32 {
        return this.nexts.at(slot - 1);
    }

    module(row: uint32): ModuleId {
        return new Id<ModuleKey>(this.start + row);
    }
}

function invalid(row: DescribedInput, id: string | null, rule: string): InputIssue {
    return InputIssue.description(row.key, id, rule);
}

// Null if the owner is no type of this module.
function omittedName(row: DescribedInput, omission: OmissionInput, items: Items): string | null {
    if (omission.owner === null) {
        return omission.name;
    }
    const position = items.find(omission.owner);
    if (position === null) {
        return null;
    }
    const owner = items.at(position);
    if (!owner.place.form.same(itemType) || owner.module.compare(row.key) !== 0) {
        return null;
    }
    return memberName(owner.name, omission.name);
}

// The ids of one module. An id that comes twice is refused here, and one that is used is looked up later.
function register(row: DescribedInput, position: uint32, batch: mut<Batch>, items: mut<Items>): InputIssue | null {
    if (!row.key.valid()) {
        return invalid(row, null, "key");
    }
    const native = row.native;
    if (languagePath(native) || !validLabel(native) || !validLabel(row.content)) {
        return invalid(row, null, "module");
    }
    let start: uint32 = 0;
    let open = false;
    for (let slot: uint32 = 0; slot < rowCount(row.items); slot += 1) {
        const item = rowAt(row.items, slot);
        const member = item.form.same(itemMember);
        if (member && !open) {
            return invalid(row, item.id, "member");
        }
        if (open && !member) {
            start += typeEnd;
        }
        if (!validLabel(item.id)) {
            return invalid(row, null, "id");
        }
        if (!validLabel(item.name) || !validLabel(item.native)) {
            return invalid(row, item.id, "name");
        }
        const place = new ItemPlace(start, item.form);
        if (!items.add(new Item(item.id, row.key, item.name, item.native, place))) {
            return invalid(row, item.id, "id");
        }
        batch.owners.append(position);
        const head = item.form.same(itemType);
        const rest: uint32 = head ? typeStart : 1;
        start += unitLength(item.text) + rest;
        open = head || member;
    }
    for (let slot: uint32 = 0; slot < rowCount(row.omissions); slot += 1) {
        const omission = rowAt(row.omissions, slot);
        if (!validLabel(omission.id)) {
            return invalid(row, null, "id");
        }
        if (!validLabel(omission.name)) {
            return invalid(row, omission.id, "name");
        }
        if (!validLabel(omission.reason)) {
            return invalid(row, omission.id, "reason");
        }
        if (omission.count !== null && !isUint32(omission.count)) {
            return invalid(row, omission.id, "count");
        }
        const name = omittedName(row, omission, items);
        if (name === null) {
            return invalid(row, omission.id, "owner");
        }
        const left = new Omission(omission.id, row.key, name, omission.count, omission.reason);
        if (!items.omit(move(left))) {
            return invalid(row, omission.id, "id");
        }
        batch.omitters.append(position);
    }
    return null;
}

function known(row: OmittedRow, items: mut<Items>): InputIssue | null {
    const position = items.findOmission(row.id);
    if (position === null) {
        return InputIssue.description(null, row.id, "id");
    }
    const key = items.omission(position).module;
    if (!isUint32(row.position)) {
        return InputIssue.description(key, row.id, "input");
    }
    let valid = false;
    if (row.typed) {
        const alias = aliasName(position, row.position);
        valid = validLabel(row.text) && items.editOmission(position).describe(row.position, alias);
    } else {
        const kind = inputFormNamed(row.text);
        if (kind !== null) {
            valid = items.editOmission(position).addKind(row.position, kind);
        }
    }
    return valid ? null : InputIssue.description(key, row.id, "input");
}

function admitted(row: Statement | null): Statement | null {
    if (row === null || !isUint32(row.position)) {
        return null;
    }
    const fact = row.fact;
    if (is<InputThread>(fact) && !isUint32(fact.position)) {
        return null;
    }
    if (is<AllowedTruth>(fact) && !validFlag(fact.value)) {
        return null;
    }
    return row;
}

function state(row: StatementInput, items: mut<Items>): InputIssue | null {
    const statement = admitted(row.row);
    const position = items.find(row.id);
    if (position !== null) {
        if (statement !== null && items.edit(position).state(statement)) {
            return null;
        }
        return InputIssue.description(items.at(position).module, row.id, row.name);
    }
    const omission = items.findOmission(row.id);
    if (omission === null) {
        return InputIssue.description(null, row.id, "id");
    }
    if (statement !== null) {
        const fact: Fact = statement.fact;
        if (
            is<AllowedText | AllowedNumber | AllowedTruth>(fact) &&
            items.editOmission(omission).addValue(statement.position, fact)
        ) {
            return null;
        }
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
    begin(id: string, items: mut<Items>): void {
        items.begin(this.module, this.length, id);
    }

    declare(this: mut<Description>, row: DescribedInput, items: mut<Items>): void {
        let open = false;
        for (let slot: uint32 = 0; slot < rowCount(row.items); slot += 1) {
            const item = rowAt(row.items, slot);
            if (open && !item.form.same(itemMember)) {
                this.write("}\n");
            }
            open = !item.form.same(itemWhole);
            this.begin(item.id, items);
            this.write(item.text);
            this.write(item.form.same(itemType) ? " {\n" : "\n");
        }
        if (open) {
            this.write("}\n");
        }
    }

    omit(this: mut<Description>, alias: string, type: string): void {
        this.write("type ");
        this.write(alias);
        this.write(" = ");
        this.write(type);
        this.write(";\n");
    }

    refer(this: mut<Description>, reference: ReferenceInput, items: Items, batch: Batch, catalog: Catalog): boolean {
        if (!validLabel(reference.name)) {
            return false;
        }
        const source = reference.from;
        let imported: string;
        let module: ModuleId;
        if (source !== null) {
            if (!source.valid() || !validLabel(reference.id)) {
                return false;
            }
            const found = catalog.module(source);
            if (found === null || found.position >= batch.start) {
                return false;
            }
            imported = reference.id;
            module = found;
        } else {
            const found = items.find(reference.id);
            if (found === null || items.at(found).place.form.same(itemMember)) {
                return false;
            }
            imported = items.at(found).name;
            module = batch.module(batch.owners.at(found));
        }
        this.write(reference.exported ? "export { " : "import type { ");
        this.write(imported);
        this.write(" as ");
        this.write(reference.name);
        this.write(' } from "');
        const target = numeral(this.references.count());
        this.write(target);
        this.write('";\n');
        this.references.append(module);
        return true;
    }

    // Null if the text is no text.
    finish(this: owned<Description>, catalog: mut<Catalog>, key: ModuleKey, native: string): uint32 | null {
        const text = finishText(this.output);
        const bytes = byteLength(text);
        if (bytes === null) {
            return null;
        }
        const empty = new IdList<ModuleKey>();
        const references = move(this.references);
        this.references = move(empty);
        catalog.add(
            key,
            new SourcePaths(key.module, key.module, native),
            new SourceText(text, bytes),
            new DescribedUnit(move(references)),
            false,
        );
        return bytes;
    }
}

// Return the first bad reference before publishing the module.
function compose(
    input: ProjectInput,
    position: uint32,
    items: mut<Items>,
    batch: Batch,
    catalog: Catalog,
): Description | InputIssue {
    const row = rowAt(input.descriptions, position);
    let text = new Description(row.key);
    text.declare(row, items);
    for (let slot = batch.first(position); slot !== 0; slot = batch.next(slot)) {
        const omitted = rowAt(input.omitted, slot - 1);
        const omission = items.findOmission(omitted.id);
        if (omission === null) {
            continue;
        }
        text.begin(omitted.id, items);
        text.omit(aliasName(omission, omitted.position), omitted.text);
    }
    for (let slot: uint32 = 0; slot < rowCount(row.references); slot += 1) {
        const reference = rowAt(row.references, slot);
        text.begin(reference.id, items);
        if (!text.refer(reference, items, batch, catalog)) {
            return invalid(row, reference.id, "reference");
        }
    }
    return move(text);
}

// False if the module exists, if its text is wrong or if a limit is reached.
function publish(
    text: owned<Description>,
    row: DescribedInput,
    native: string,
    catalog: mut<Catalog>,
    problems: mut<Problems>,
): boolean {
    if (catalog.find(row.key) !== null) {
        problems.invalid(InputIssue.duplicate(row.key));
        return false;
    }
    const bytes = move(text).finish(catalog, row.key, native);
    if (bytes === null) {
        problems.invalid(invalid(row, null, "text"));
    } else {
        problems.admitBytes(row.key, requestWidth(bytes));
    }
    return !problems.stopped();
}

function first(issue: owned<InputIssue | null>, problems: mut<Problems>): boolean {
    if (issue === null) {
        return false;
    }
    problems.invalid(move(issue));
    return true;
}

// The answer as a whole. The described modules are in the catalog afterwards, and `described` gets their ids.
export function admitDescriptions(
    input: ProjectInput,
    catalog: mut<Catalog>,
    described: mut<IdList<ModuleKey>>,
    problems: mut<Problems>,
    reports: mut<Reports>,
): Items {
    let items = new Items();
    items.slots = input.slots;
    const count = rowCount(input.descriptions);
    let batch = new Batch(catalog.count(), input.descriptions);
    if (!problems.admitRows(rowCount(input.statements), reports)) {
        return move(items);
    }
    if (!problems.admitRows(rowCount(input.omitted), reports)) {
        return move(items);
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        const row = rowAt(input.descriptions, position);
        if (
            !problems.admitRows(rowCount(row.items), reports) ||
            !problems.admitRows(rowCount(row.references), reports) ||
            !problems.admitRows(rowCount(row.omissions), reports)
        ) {
            return move(items);
        }
        if (first(register(row, position, batch, items), problems)) {
            return move(items);
        }
        if (!problems.admitModules(1)) {
            return move(items);
        }
    }
    for (let slot: uint32 = 0; slot < rowCount(input.omitted); slot += 1) {
        if (first(known(rowAt(input.omitted, slot), items), problems)) {
            return move(items);
        }
    }
    for (let slot: uint32 = 0; slot < rowCount(input.statements); slot += 1) {
        if (first(state(rowAt(input.statements, slot), items), problems)) {
            return move(items);
        }
    }
    batch.collect(input.omitted, items);
    for (let position: uint32 = 0; position < count; position += 1) {
        const row = rowAt(input.descriptions, position);
        const native = row.native;
        const module = batch.module(position);
        const text = compose(input, position, items, batch, catalog);
        if (is<InputIssue>(text)) {
            problems.invalid(move(text));
            return move(items);
        }
        if (!publish(move(text), row, native, catalog, problems)) {
            return move(items);
        }
        described.append(module);
    }
    return move(items);
}

// A described type has a separate row for each member. Declarations without a contract cannot take statements.
function matches(syntax: Syntax, node: NodeId, item: Item): boolean {
    const data = syntax.production(node);
    if (item.place.form.same(itemType)) {
        return (
            is<Contract>(data) && (classRole(data.role) ? data.role.same(contractExternalClass) : item.count() === 0)
        );
    }
    if (item.place.form.same(itemWhole)) {
        if (is<Routine>(data)) {
            return externalOperation(data);
        }
        return is<TypeAlias | ModuleConstant>(data) && item.count() === 0;
    }
    if (is<Routine>(data) && data.modifiers.role.same(routineRequirement)) {
        return item.count() === 0 || item.obligation() !== null;
    }
    return is<Field>(data) || ((is<Routine>(data) || is<Constructor>(data)) && externalOperation(data));
}

// Each item of a described module is the next declaration of its text, or the next member of a type. Behind them stand only the omitted types.
function follow(
    syntax: mut<Syntax>,
    file: uint32,
    row: DescribedInput,
    start: uint32,
    aliases: uint32,
): InputIssue | null {
    const count = rowCount(row.items);
    let next: uint32 = 0;
    let head: uint32 | null = null;
    for (let position = syntax.firstDefinition(file); position < syntax.firstDefinition(file + 1); position += 1) {
        const owner = syntax.containingDeclaration(position);
        if (owner !== null && (head === null || owner !== head)) {
            continue;
        }
        const node = syntax.definition(position);
        if (next >= count && owner === null) {
            const alias = spelling(syntax, definitionName(syntax, node));
            syntax.items.define(alias, position);
            next += 1;
            continue;
        }
        if (next >= count) {
            return invalid(row, null, "declaration");
        }
        const item: borrow<Item> = syntax.items.at(start + next);
        const id: borrow<string> = item.id;
        const begins = item.place.start;
        const member = item.place.form.same(itemMember);
        const placed = begins !== null && syntax.span(node).start() === begins && member === (owner !== null);
        if (!placed || !matches(syntax, node, item)) {
            return invalid(row, id, "declaration");
        }
        if (!member) {
            const local = spelling(syntax, definitionName(syntax, node));
            const published: borrow<string> = item.name;
            if (item.place.form.same(itemType)) {
                if (!syntax.items.nameType(file, published, local)) {
                    return invalid(row, id, "declaration");
                }
                head = position;
            } else if (local !== published) {
                return invalid(row, id, "declaration");
            }
        }
        syntax.items.place(node.position, start + next);
        next += 1;
    }
    if (next === count + aliases) {
        return null;
    }
    return invalid(row, next < count ? rowAt(row.items, next).id : null, "declaration");
}

function aliasCount(items: Items, row: DescribedInput): uint32 {
    let count: uint32 = 0;
    for (let slot: uint32 = 0; slot < rowCount(row.omissions); slot += 1) {
        const position = items.findOmission(rowAt(row.omissions, slot).id);
        if (position === null) {
            throw new Error("Missing omission");
        }
        const omission = items.omission(position);
        for (let input: uint32 = 0; input < omission.inputCount(); input += 1) {
            if (omission.input(input).alias !== null) {
                count += 1;
            }
        }
    }
    return count;
}

// Gives each item its declaration.
export function placeItems(input: ProjectInput, syntax: mut<Syntax>): InputIssue | null {
    let start: uint32 = 0;
    for (let position: uint32 = 0; position < rowCount(input.descriptions); position += 1) {
        const row = rowAt(input.descriptions, position);
        const count = rowCount(row.items);
        const file = syntax.find(row.key);
        if (file === null) {
            throw new Error("A described module was not read");
        }
        if (!syntax.file(file).parsed.complete()) {
            return invalid(row, null, "text");
        }
        for (let index: uint32 = 0; index < rowCount(row.bindings); index += 1) {
            const symbol = rowAt(row.bindings, index);
            if (!validLabel(symbol.id) || !validLabel(symbol.name) || !syntax.items.bind(file, symbol)) {
                return invalid(row, symbol.id, "native binding");
            }
        }
        const aliases = aliasCount(syntax.items, row);
        const issue = follow(syntax, file, row, start, aliases);
        if (issue !== null) {
            return move(issue);
        }
        start += count;
    }
    return null;
}
