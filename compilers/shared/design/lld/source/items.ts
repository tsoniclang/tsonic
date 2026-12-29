/** [lld]
 * Owns: the ids of a project with their names and statements, what was left out, and where the text of each id begins,
 *   for the `item` of an IN10
 * Callable forms with the same module or owner, side and name must differ
 * in native arity. The name selects the group. The arity selects one id.
 * For a described type distinguish the exported spelling from its local identifier.
 * A direct file has a relative native route and no package route.
 * Excludes: the meaning of a statement
 */

import { design } from "../design.js";
import { type ConditionEvidence } from "./conditions.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { type AllowedValue, type Subject, type Statement, type NativeSlots } from "./facts.js";
import type { ModuleKey } from "./project.js";

export class ItemForm implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ItemForm): boolean {
        design();
    }
}

export const itemWhole = new ItemForm("whole");
export const itemType = new ItemForm("type");
export const itemMember = new ItemForm("member");

export class ItemPlace implements ImplicitlyCopyable {
    readonly start: uint32 | null;
    readonly form: ItemForm;

    constructor(start: uint32 | null, form: ItemForm) {
        design();
    }
}

export class Item {
    readonly id: string;
    readonly module: ModuleKey;
    readonly name: string;
    readonly native: string;
    readonly place: ItemPlace;

    constructor(id: string, module: ModuleKey, name: string, native: string, place: ItemPlace) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): borrow<Statement, this> {
        design();
    }

    safety(subject: Subject, position: uint32): ConditionEvidence {
        design();
    }

    marker(): boolean {
        design();
    }

    obligation(): string | null {
        design();
    }

    state(this: mut<Item>, row: Statement): boolean {
        design();
    }
}

export function memberName(owner: string, name: string): string {
    design();
}

export class InputForm implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    called(name: string): boolean {
        design();
    }
    same(other: InputForm): boolean {
        design();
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
    design();
}

export class OmittedInput {
    readonly position: uint32;
    readonly alias: string | null;

    constructor(position: uint32, alias: string | null) {
        design();
    }

    copied(): OmittedInput {
        design();
    }

    kindCount(): uint32 {
        design();
    }
    kind(slot: uint32): InputForm {
        design();
    }
    valueCount(): uint32 {
        design();
    }
    value(slot: uint32): borrow<AllowedValue, this> {
        design();
    }

    addKind(this: mut<OmittedInput>, kind: InputForm): boolean {
        design();
    }

    addValue(this: mut<OmittedInput>, value: AllowedValue): boolean {
        design();
    }
}

export class Omission {
    readonly id: string;
    readonly module: ModuleKey;
    readonly name: string;
    readonly count: uint32 | null;
    readonly reason: string;

    constructor(id: string, module: ModuleKey, name: string, count: uint32 | null, reason: string) {
        design();
    }

    inputCount(): uint32 {
        design();
    }
    input(slot: owned<uint32>): borrow<OmittedInput> {
        design();
    }

    known(position: uint32): uint32 | null {
        design();
    }

    describe(this: mut<Omission>, position: uint32, alias: string | null): boolean {
        design();
    }

    addKind(this: mut<Omission>, position: uint32, kind: InputForm): boolean {
        design();
    }

    addValue(this: mut<Omission>, position: uint32, value: AllowedValue): boolean {
        design();
    }
}

export class BindingForm implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: BindingForm): boolean {
        design();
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
        design();
    }
}

export class Items {
    slots: NativeSlots | null;
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: owned<uint32>): borrow<Item> {
        design();
    }
    omissionCount(): uint32 {
        design();
    }
    omission(position: owned<uint32>): borrow<Omission> {
        design();
    }

    bind(this: mut<Items>, file: uint32, entry: NativeBinding): boolean {
        design();
    }

    importedThrough(this: mut<Items>, file: uint32, relative: boolean): void {
        design();
    }

    directFile(file: uint32): boolean {
        design();
    }

    nativeExport(file: uint32, name: string): uint32 | null {
        design();
    }

    nativeMember(owner: uint32, name: string, shared: boolean): uint32 | null {
        design();
    }

    nativeForm(group: uint32, arity: uint32): uint32 | null {
        design();
    }

    nameType(this: mut<Items>, file: uint32, published: string, local: string): boolean {
        design();
    }

    importedName(file: uint32, published: string): string | null {
        design();
    }

    binding(position: uint32): NativeBinding {
        design();
    }

    add(this: mut<Items>, item: owned<Item>): boolean {
        design();
    }

    omit(this: mut<Items>, omission: owned<Omission>): boolean {
        design();
    }

    find(id: string): uint32 | null {
        design();
    }

    findOmission(id: string): uint32 | null {
        design();
    }

    edit(this: mut<Items>, position: uint32): mut<Item, this> {
        design();
    }
    editOmission(this: mut<Items>, position: uint32): mut<Omission, this> {
        design();
    }

    place(this: mut<Items>, definition: uint32, item: uint32): boolean {
        design();
    }

    obligation(definition: uint32): string | null {
        design();
    }

    placed(definition: uint32): uint32 | null {
        design();
    }

    define(this: mut<Items>, alias: string, definition: uint32): boolean {
        design();
    }

    definition(alias: string): uint32 {
        design();
    }

    left(module: ModuleKey, name: string): uint32 | null {
        design();
    }

    another(position: uint32): uint32 | null {
        design();
    }

    begin(this: mut<Items>, module: ModuleKey, start: uint32, id: string): void {
        design();
    }

    around(module: ModuleKey, place: uint32): string | null {
        design();
    }
}
