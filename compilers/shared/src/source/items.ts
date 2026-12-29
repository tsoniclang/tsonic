import { type ConditionEvidence, Residual, Unknown } from "./conditions.js";
// The ids of a project: what a target describes, what it has left out, and the functions of a file that have statements.
import { PairIndex } from "../base/identity/pair-index.js";
import { TextIndex } from "../base/text/text-index.js";
import { Uint32Vector } from "../base/identity/uint32-vector.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../platform/list.js";
import { appendText, createText, finishText } from "../platform/unicode.js";
import {
    type AllowedValue,
    fits,
    HiddenStorage,
    MarkerFact,
    Requires,
    type Subject,
    subjectReceiver,
    subjectWhole,
    sameKind,
    type Statement,
    type NativeSlots,
} from "./facts.js";
import type { ModuleKey } from "./project.js";

// How a declaration stands in the text of its module.
export class ItemForm implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ItemForm): boolean {
        return this.label === other.label;
    }
}

export const itemWhole = new ItemForm("whole");
// A type whose members are items of their own.
export const itemType = new ItemForm("type");
export const itemMember = new ItemForm("member");

export class ItemPlace implements ImplicitlyCopyable {
    // Where it begins in the text of a described module. Null for a declaration in a file, which is found by its name.
    readonly start: uint32 | null;
    readonly form: ItemForm;

    constructor(start: uint32 | null, form: ItemForm) {
        this.start = start;
        this.form = form;
    }
}

export class Item {
    readonly id: string;
    readonly module: ModuleKey;
    readonly name: string;
    readonly native: string;
    readonly place: ItemPlace;
    private statements: List<Statement>;

    constructor(id: string, module: ModuleKey, name: string, native: string, place: ItemPlace) {
        this.id = id;
        this.module = module;
        this.name = name;
        this.native = native;
        this.place = place;
        this.statements = createList<Statement>();
    }

    count(): uint32 {
        return rowCount(this.statements);
    }
    at(position: uint32): borrow<Statement, this> {
        return rowAt(this.statements, position);
    }

    safety(subject: Subject, position: uint32): ConditionEvidence {
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const statement = this.at(i);
            const fact = statement.fact;
            if (statement.position === position && statement.subject.same(subject) && is<Requires>(fact)) {
                return fact.evidence;
            }
        }
        return new Unknown();
    }

    marker(): boolean {
        return this.count() !== 0 && is<MarkerFact>(this.at(0).fact);
    }

    // The only rule that the author can give to a function with a checked body.
    obligation(): string | null {
        if (this.count() !== 1) {
            return null;
        }
        const row = this.at(0);
        const rule = row.fact;
        if (!row.subject.same(subjectWhole) || !is<Requires>(rule)) {
            return null;
        }
        const condition = rule.premise();
        return is<Residual>(condition) ? condition.text : null;
    }

    // False if the same was stated before, or if it cannot be stated about this subject.
    state(this: mut<Item>, row: Statement): boolean {
        if (row.position !== 0 && (row.subject.same(subjectWhole) || row.subject.same(subjectReceiver))) {
            return false;
        }
        if (!fits(row.subject, row.fact)) {
            return false;
        }
        // Storage conflicts include a visible field. Diagnose both kinds together at the class.
        if (is<HiddenStorage>(row.fact)) {
            appendRow(this.statements, row);
            return true;
        }
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            const prior = this.at(position);
            if (prior.subject.same(row.subject) && prior.position === row.position && sameKind(prior.fact, row.fact)) {
                return false;
            }
        }
        appendRow(this.statements, row);
        return true;
    }
}

// What is left out of a class has the name of the class in front, so that it cannot be taken for a function.
export function memberName(owner: string, name: string): string {
    let text = createText();
    appendText(text, owner);
    appendText(text, ".");
    appendText(text, name);
    return finishText(text);
}

// The kinds that an input without a type in this language can take.
export class InputForm implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    called(name: string): boolean {
        return this.name === name;
    }
    same(other: InputForm): boolean {
        return this.name === other.name;
    }
}

export const inputText = new InputForm("text");
export const inputNumber = new InputForm("number");
export const inputTruth = new InputForm("truth");
export const inputList = new InputForm("list");
export const inputFunction = new InputForm("function");
export const inputObject = new InputForm("object");
export const inputNull = new InputForm("null");

export function inputFormNamed(name: string): InputForm | null {
    if (inputText.called(name)) {
        return inputText;
    }
    if (inputNumber.called(name)) {
        return inputNumber;
    }
    if (inputTruth.called(name)) {
        return inputTruth;
    }
    if (inputList.called(name)) {
        return inputList;
    }
    if (inputFunction.called(name)) {
        return inputFunction;
    }
    if (inputObject.called(name)) {
        return inputObject;
    }
    return inputNull.called(name) ? inputNull : null;
}

// What is known of one input of something left out. Without a type and without kinds it can be everything.
export class OmittedInput {
    readonly position: uint32;
    // The alias in the text of the module that has the type.
    readonly alias: string | null;
    private kinds: List<InputForm>;
    private values: List<AllowedValue>;

    constructor(position: uint32, alias: string | null) {
        this.position = position;
        this.alias = alias;
        this.kinds = createList<InputForm>();
        this.values = createList<AllowedValue>();
    }

    copied(): OmittedInput {
        let result = new OmittedInput(this.position, this.alias);
        for (let slot: uint32 = 0; slot < this.kindCount(); slot += 1) {
            appendRow(result.kinds, this.kind(slot));
        }
        for (let slot: uint32 = 0; slot < this.valueCount(); slot += 1) {
            appendRow<AllowedValue>(result.values, this.value(slot));
        }
        return move(result);
    }

    kindCount(): uint32 {
        return rowCount(this.kinds);
    }
    kind(slot: uint32): InputForm {
        return rowAt(this.kinds, slot);
    }
    valueCount(): uint32 {
        return rowCount(this.values);
    }
    value(slot: uint32): borrow<AllowedValue, this> {
        return rowAt(this.values, slot);
    }

    addKind(this: mut<OmittedInput>, kind: InputForm): boolean {
        if (this.alias !== null) {
            return false;
        }
        for (let slot: uint32 = 0; slot < this.kindCount(); slot += 1) {
            if (this.kind(slot).same(kind)) {
                return false;
            }
        }
        appendRow(this.kinds, kind);
        return true;
    }

    addValue(this: mut<OmittedInput>, value: AllowedValue): boolean {
        for (let slot: uint32 = 0; slot < this.valueCount(); slot += 1) {
            if (sameKind(this.value(slot), value)) {
                return false;
            }
        }
        appendRow<AllowedValue>(this.values, value);
        return true;
    }
}

export class Omission {
    readonly id: string;
    readonly module: ModuleKey;
    readonly name: string;
    // Null for something that is no function, or whose inputs are not known.
    readonly count: uint32 | null;
    readonly reason: string;
    private inputs: List<OmittedInput>;

    constructor(id: string, module: ModuleKey, name: string, count: uint32 | null, reason: string) {
        this.id = id;
        this.module = module;
        this.name = name;
        this.count = count;
        this.reason = reason;
        this.inputs = createList<OmittedInput>();
    }

    inputCount(): uint32 {
        return rowCount(this.inputs);
    }
    input(slot: owned<uint32>): borrow<OmittedInput> {
        return rowAt(this.inputs, slot);
    }

    // Null if nothing is known of the input at this position.
    known(position: uint32): uint32 | null {
        for (let slot: uint32 = 0; slot < this.inputCount(); slot += 1) {
            if (this.input(slot).position === position) {
                return slot;
            }
        }
        return null;
    }

    // False if the input was described before.
    describe(this: mut<Omission>, position: uint32, alias: string | null): boolean {
        if (this.count === null || position >= this.count || this.known(position) !== null) {
            return false;
        }
        appendRow(this.inputs, new OmittedInput(position, alias));
        return true;
    }

    addKind(this: mut<Omission>, position: uint32, kind: InputForm): boolean {
        if (this.known(position) === null && !this.describe(position, null)) {
            return false;
        }
        const slot = this.known(position);
        return slot !== null && editRow(this.inputs, slot).addKind(kind);
    }

    addValue(this: mut<Omission>, position: uint32, value: AllowedValue): boolean {
        const slot = this.known(position);
        return slot !== null && editRow(this.inputs, slot).addValue(value);
    }
}

// Where the text for an id begins in a described module: a declaration, the type of an omitted input, or an import.
class TextPart {
    readonly module: ModuleKey;
    readonly start: uint32;
    readonly id: string;

    constructor(module: ModuleKey, start: uint32, id: string) {
        this.module = module;
        this.start = start;
        this.id = id;
    }
}

export class BindingForm implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: BindingForm): boolean {
        return this.label === other.label;
    }
}

export const bindingFunction = new BindingForm("function");
export const bindingClass = new BindingForm("class");
export const bindingConstructor = new BindingForm("constructor");
export const bindingMethod = new BindingForm("method");
export const bindingStatic = new BindingForm("static");

export class NativeBinding implements ImplicitlyCopyable {
    readonly id: string;
    readonly owner: string | null;
    readonly name: string;
    readonly kind: BindingForm;
    readonly arity: uint32;
    constructor(id: string, owner: string | null, name: string, form: string, arity: uint32) {
        this.id = id;
        this.owner = owner;
        this.name = name;
        this.kind = new BindingForm(form);
        this.arity = arity;
    }
}

export class Items {
    slots: NativeSlots | null;
    private nativeNames: TextIndex;
    private importRoutes: PairIndex;
    private nativeExports: PairIndex;
    private nativeMembers: PairIndex;
    private nativeForms: PairIndex;
    private typeNames: PairIndex;
    private bindings: List<NativeBinding>;
    private ids: TextIndex;
    // Three times the row position plus 0 for items, 1 for omissions or 2 for native bindings.
    private places: List<uint32>;
    private rows: List<Item>;
    private omissions: List<Omission>;
    // The item of a declaration, by the node of its definition.
    private declared: PairIndex;
    // The omissions of one name, as a list from the last one: one more than its position, or zero.
    private names: TextIndex;
    private lasts: Uint32Vector;
    private befores: Uint32Vector;
    // The definition of each alias for an omitted input.
    private aliases: TextIndex;
    private definitions: Uint32Vector;
    // In the order of the texts.
    private parts: List<TextPart>;

    constructor() {
        this.slots = null;
        this.ids = new TextIndex(0xffff_ffff);
        this.nativeNames = new TextIndex(0xffff_ffff);
        this.importRoutes = new PairIndex();
        this.nativeExports = new PairIndex();
        this.nativeMembers = new PairIndex();
        this.nativeForms = new PairIndex();
        this.typeNames = new PairIndex();
        this.bindings = createList<NativeBinding>();
        this.places = createList<uint32>();
        this.rows = createList<Item>();
        this.omissions = createList<Omission>();
        this.declared = new PairIndex();
        this.names = new TextIndex(0xffff_ffff);
        this.lasts = new Uint32Vector(0xffff_ffff);
        this.befores = new Uint32Vector(0xffff_ffff);
        this.aliases = new TextIndex(0xffff_ffff);
        this.definitions = new Uint32Vector(0xffff_ffff);
        this.parts = createList<TextPart>();
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    at(position: owned<uint32>): borrow<Item> {
        return rowAt(this.rows, position);
    }
    omissionCount(): uint32 {
        return rowCount(this.omissions);
    }
    omission(position: owned<uint32>): borrow<Omission> {
        return rowAt(this.omissions, position);
    }

    // False if the id was used before.
    private claim(this: mut<Items>, id: string, row: uint32): boolean {
        const before = this.ids.count();
        if (this.ids.intern(id) === null) {
            throw new Error("Too many ids");
        }
        if (this.ids.count() === before) {
            return false;
        }
        appendRow(this.places, row);
        return true;
    }

    bind(this: mut<Items>, file: uint32, entry: NativeBinding): boolean {
        const position = rowCount(this.bindings);
        if (!this.claim(entry.id, 3 * position + 2)) {
            return false;
        }
        const name = this.nativeNames.intern(entry.name);
        if (name === null) {
            return false;
        }
        const owner = entry.owner;
        let first: uint32 | null = null;
        if (owner === null) {
            if (!entry.kind.same(bindingFunction) && (!entry.kind.same(bindingClass) || entry.arity !== 0)) {
                return false;
            }
            first = this.nativeExports.insert(file, name, position);
        } else {
            const home = this.nativeExport(file, owner);
            if (home === null || !this.binding(home).kind.same(bindingClass)) {
                return false;
            }
            const kind = entry.kind;
            if (
                !kind.same(bindingMethod) &&
                !kind.same(bindingStatic) &&
                (!kind.same(bindingConstructor) || entry.name !== "constructor")
            ) {
                return false;
            }
            const side: uint32 = kind.same(bindingStatic) ? 1 : 0;
            first = this.nativeMembers.insert(2 * home + side, name, position);
        }
        if (first !== null && !this.binding(first).kind.same(entry.kind)) {
            return false;
        }
        // Imports bind the group. Only a fully checked signature can choose a form.
        if (this.nativeForms.insert(first ?? position, entry.arity, position) !== null) {
            return false;
        }
        appendRow(this.bindings, entry);
        return true;
    }

    importedThrough(this: mut<Items>, file: uint32, relative: boolean): void {
        this.importRoutes.insert(file, relative ? 1 : 0, 0);
    }

    directFile(file: uint32): boolean {
        return this.importRoutes.lookup(file, 1) !== null && this.importRoutes.lookup(file, 0) === null;
    }

    nativeExport(file: uint32, name: string): uint32 | null {
        const word = this.nativeNames.lookup(name);
        return word === null ? null : this.nativeExports.lookup(file, word);
    }

    nativeMember(owner: uint32, name: string, shared: boolean): uint32 | null {
        const word = this.nativeNames.lookup(name);
        const side: uint32 = shared ? 1 : 0;
        return word === null ? null : this.nativeMembers.lookup(2 * owner + side, word);
    }

    nativeForm(group: uint32, arity: uint32): uint32 | null {
        return this.nativeForms.lookup(group, arity);
    }

    // Public and local names are separate namespaces. A local spelling can
    // also be the public spelling of a different type in the same module.
    nameType(this: mut<Items>, file: uint32, published: string, local: string): boolean {
        const name = this.nativeNames.intern(published);
        const key = this.nativeNames.intern(local);
        if (name === null || key === null) {
            return false;
        }
        const previous = this.typeNames.insert(2 * file, name, key);
        if (previous !== null && previous !== key) {
            return false;
        }
        if (name !== key) {
            this.typeNames.insert(2 * file + 1, key, name);
        }
        return true;
    }

    importedName(file: uint32, published: string): string | null {
        const name = this.nativeNames.lookup(published);
        if (name === null) {
            return published;
        }
        const local = this.typeNames.lookup(2 * file, name);
        if (local !== null) {
            return this.nativeNames.key(local);
        }
        return this.typeNames.lookup(2 * file + 1, name) === null ? published : null;
    }

    binding(position: uint32): NativeBinding {
        return rowAt(this.bindings, position);
    }

    add(this: mut<Items>, item: owned<Item>): boolean {
        const position = this.count();
        if (!this.claim(item.id, 3 * position)) {
            return false;
        }
        appendRow(this.rows, move(item));
        return true;
    }

    omit(this: mut<Items>, omission: owned<Omission>): boolean {
        const position = this.omissionCount();
        if (!this.claim(omission.id, 3 * position + 1)) {
            return false;
        }
        const known = this.names.count();
        const name = this.names.intern(omission.name);
        if (name === null) {
            throw new Error("Too many names");
        }
        if (this.names.count() !== known) {
            this.lasts.append(0);
        }
        const last = this.lasts.at(name);
        this.befores.append(last);
        this.lasts.replace(name, position + 1);
        appendRow(this.omissions, move(omission));
        return true;
    }

    private entry(id: string): uint32 | null {
        const position = this.ids.lookup(id);
        return position === null ? null : rowAt(this.places, position);
    }

    find(id: string): uint32 | null {
        const entry = this.entry(id);
        return entry === null || entry % 3 !== 0 ? null : entry / 3;
    }

    findOmission(id: string): uint32 | null {
        const entry = this.entry(id);
        return entry === null || entry % 3 !== 1 ? null : (entry - 1) / 3;
    }

    edit(this: mut<Items>, position: uint32): mut<Item, this> {
        return editRow(this.rows, position);
    }
    editOmission(this: mut<Items>, position: uint32): mut<Omission, this> {
        return editRow(this.omissions, position);
    }

    // False if the declaration has an item.
    place(this: mut<Items>, definition: uint32, item: uint32): boolean {
        return this.declared.insert(definition, 0, item) === null;
    }

    obligation(definition: uint32): string | null {
        const slot = this.placed(definition);
        return slot === null ? null : this.at(slot).obligation();
    }

    placed(definition: uint32): uint32 | null {
        return this.declared.lookup(definition, 0);
    }

    // Only a described module has aliases, so their names are unique. False if this one is not expected.
    define(this: mut<Items>, alias: string, definition: uint32): boolean {
        const count = this.aliases.count();
        if (this.aliases.intern(alias) === null) {
            throw new Error("Too many names");
        }
        if (this.aliases.count() === count) {
            return false;
        }
        this.definitions.append(definition);
        return true;
    }

    definition(alias: string): uint32 {
        const position = this.aliases.lookup(alias);
        if (position === null) {
            throw new Error("Missing alias of an omitted input");
        }
        return this.definitions.at(position);
    }

    private nearest(position: uint32, module: ModuleKey): uint32 | null {
        let next = position;
        while (next !== 0) {
            if (this.omission(next - 1).module.compare(module) === 0) {
                return next - 1;
            }
            next = this.befores.at(next - 1);
        }
        return null;
    }

    // Something with this name that was left out of this module.
    left(module: ModuleKey, name: string): uint32 | null {
        const position = this.names.lookup(name);
        return position === null ? null : this.nearest(this.lasts.at(position), module);
    }

    // The next one after it with the same name in the same module.
    another(position: uint32): uint32 | null {
        return this.nearest(this.befores.at(position), this.omission(position).module);
    }

    begin(this: mut<Items>, module: ModuleKey, start: uint32, id: string): void {
        appendRow(this.parts, new TextPart(module, start, id));
    }

    // The id for which the text at this place of a described module was written.
    around(module: ModuleKey, place: uint32): string | null {
        let found: string | null = null;
        for (let position: uint32 = 0; position < rowCount(this.parts); position += 1) {
            const part = rowAt(this.parts, position);
            if (part.start <= place && part.module.compare(module) === 0) {
                found = part.id;
            }
        }
        return found;
    }
}
