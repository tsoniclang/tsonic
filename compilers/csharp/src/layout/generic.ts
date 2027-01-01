import { Cleanup } from "@core/storage/layout";
import { identifierKey } from "../tree/item.js";
import { Host } from "@program/targets/control/bodies";
import { type Routines } from "./routines.js";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { routineSubject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { optionalPayload } from "@program/types/type-contents";
import { kindArray, kindUnion } from "@types/domains/domains";
import { ClassType, ConstructorType, StaticValue, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { carrierBlock, carrierUnsafeCell } from "@types/rows/carrier";
import { distinct } from "../tree/item.js";
import { argumentsOf, formKey, generic, openField } from "./application.js";
import { applied, fieldRun, inlineCount, ownStruct, identity } from "./class.js";
import { title } from "./platform.js";
import { payloadOf, Policies } from "./policies.js";
import { NativeParameter, shapeOf, Written } from "./scopes.js";

// A field whose native form the parameters of its class cannot write: an atomic word, a fixed array or F<T>. Its type
// parameter stands after the policies under the name of the field.
export class ExtraParameter implements ImplicitlyCopyable {
    readonly field: uint32;
    readonly name: string;

    constructor(field: uint32, name: string) {
        this.field = field;
        this.name = name;
    }
}

// The one native declaration of a generic class, record or union.
export class GenericForm {
    // The first application. It supplies what is the same for all of them.
    readonly type: TypeId;
    stem: string;
    readonly names: NativeParameter[];
    readonly extras: ExtraParameter[];
    // The type parameter for the cleanup of the author if that has a body for each application.
    readonly hook: string;
    // What that receives if it is not the struct itself.
    handle: string;

    constructor(type: TypeId, names: owned<NativeParameter[]>, extras: owned<ExtraParameter[]>, hook: string) {
        this.type = type;
        this.stem = "";
        this.names = move(names);
        this.extras = move(extras);
        this.hook = hook;
        this.handle = "";
    }

    // Map<K, V, KItems, VItems>
    definition(): string {
        const names = this.list();
        return names.len() === 0 ? this.stem : this.stem + "<" + names.join(", ") + ">";
    }

    // K, V, KItems, VItems, TWord
    list(): string[] {
        let result = parameterNames(this.names, this.extras);
        if (!this.hook.isEmpty()) {
            result.push(this.hook);
        }
        return move(result);
    }

    constraints(): string {
        const end = this.hook.isEmpty()
            ? ""
            : ` where ${this.hook} : struct, EndHook<${this.handle.isEmpty() ? this.definition() : this.handle}>`;
        return constraints(this.names) + end;
    }

    extra(field: uint32): string | null {
        for (const row of this.extras) {
            if (row.field === field) {
                return row.name;
            }
        }
        return null;
    }
}

function parameterNames(names: NativeParameter[], extras: ExtraParameter[]): string[] {
    let result: string[] = [];
    for (const row of names) {
        if (!row.name.isEmpty()) {
            result.push(row.name);
        }
    }
    for (const row of names) {
        if (!row.policy.isEmpty()) {
            result.push(row.policy);
        }
    }
    for (const row of extras) {
        result.push(row.name);
    }
    return move(result);
}

// where KItems : struct, Items<K>
export function constraints(names: NativeParameter[]): string {
    let text = "";
    for (const row of names) {
        if (!row.policy.isEmpty()) {
            text += ` where ${row.policy} : struct, Items<${row.name}>${row.bounds}`;
        }
    }
    return text;
}

// Every generic declaration of the program, selected before the closed layouts.
export class Generics {
    readonly policies: Policies;
    // By member of a policy, in the order of `policies.members`.
    private names: string[];
    private forms: GenericForm[];
    // By closed type: its form plus one.
    private index: Uint32Vector;

    constructor(program: Program, selected: Selection, definitions: Definitions, routines: Routines, style: boolean) {
        this.policies = new Policies(program, selected, definitions, routines);
        this.names = memberNames(program, selected, this.policies.members, style);
        this.forms = [];
        this.index = zeros(program.types.count());
        let keys = new Map<uint32, uint32>();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!generic(program, definitions, type)) {
                continue;
            }
            const key = formKey(program, definitions, type);
            const known = keys.get(key);
            if (known === null) {
                this.declare(program, selected, definitions, routines, type, style);
                keys.set(key, this.forms.len());
                this.index.replace(i, this.forms.len());
            } else {
                this.index.replace(i, known);
            }
        }
    }

    // The name of a policy member: Same, or that of the chosen function.
    member(member: uint32): string {
        const members: borrow<uint32[]> = this.policies.members;
        for (let i: uint32 = 0; i < members.len(); i += 1) {
            if (members[i] === member) {
                return this.names[i];
            }
        }
        throw new Error("Missing a policy member");
    }

    // EqualItems<K>, CompilerServices.HashItems<K>
    bounds(members: uint32[], name: string): string {
        let text = "";
        for (const member of members) {
            text += member === 0 ? `, EqualItems<${name}>` : `, CompilerServices.${this.member(member)}Items<${name}>`;
        }
        return text;
    }

    form(type: TypeId): borrow<GenericForm | null, this> {
        const at = this.index.at(type.position);
        return at === 0 ? null : this.forms[at - 1];
    }

    // The number of the declaration, the same for all its applications.
    number(type: TypeId): uint32 | null {
        const at = this.index.at(type.position);
        return at === 0 ? null : at - 1;
    }

    // The struct that declares a type: its form, or the type itself.
    product(program: Program, type: TypeId): uint32 {
        const form = this.number(type);
        return form === null ? type.position : program.types.count() + form;
    }

    count(): uint32 {
        return this.forms.len();
    }

    at(number: uint32): borrow<GenericForm, this> {
        return this.forms[number];
    }

    name(this: mut<Generics>, number: uint32, stem: string): void {
        this.forms[number].stem = stem;
    }

    // The parameters in the scope of a body: those of its class, then its own. An own parameter that stands for one of the
    // class has the name of that one.
    routine(
        program: Program,
        selected: Selection,
        definitions: Definitions,
        id: Id<InstanceKey>,
        taken: mut<Set<string>>,
        style: boolean,
    ): NativeParameter[] {
        let names: NativeParameter[] = [];
        const subject = routineSubject(program, selected, id);
        const owner = subject.owner;
        const form: borrow<GenericForm | null> = owner === null ? null : this.form(owner);
        if (form !== null) {
            for (const row of form.names) {
                names.push(row);
                taken.insert(row.name);
            }
        }
        const declaration = program.rows.generic(id);
        const formals = definitions.formals(id);
        for (let i = subject.offset; i < subject.count; i += 1) {
            const at = i - subject.offset;
            const alias = subject.alias(program, i);
            if (alias !== null && alias < names.len()) {
                names.push(names[alias]);
                continue;
            }
            if (declaration === null || at >= rowCount(formals)) {
                throw new Error("Missing the own parameter of a function");
            }
            const source = rowAt(formals, at).name;
            if (!typed(program, subject.actual(program, i))) {
                names.push(new NativeParameter("", "", "", declaration.position, at));
                continue;
            }
            const name = distinct(title(source ?? `T${at + 1}`, style), taken);
            const policy = this.policies.has(declaration.position, at) ? distinct(name + "Items", taken) : "";
            const bounds = this.bounds(this.policies.bounds(declaration.position, at), name);
            names.push(new NativeParameter(name, policy, bounds, declaration.position, at));
        }
        return move(names);
    }

    private declare(
        this: mut<Generics>,
        program: Program,
        selected: Selection,
        source: Definitions,
        routines: Routines,
        type: TypeId,
        style: boolean,
    ): void {
        let taken = new Set<string>();
        let names: NativeParameter[] = [];
        const shape = program.types.at(type).shape;
        const use = argumentsOf(program, source, new Written(null, type, 0));
        let sources: string[] = [];
        if (is<ClassType>(shape)) {
            const formals = source.formals(type);
            for (let i: uint32 = 0; i < use.len(); i += 1) {
                const name = i < rowCount(formals) ? rowAt(formals, i).name : null;
                sources.push(name ?? `T${i + 1}`);
            }
        } else {
            const pattern = shapeOf(program, source, type);
            for (let i: uint32 = 0; i < use.len(); i += 1) {
                const name = pattern === null ? null : rowAt(pattern.parameters, i).name;
                sources.push(name ?? `T${i + 1}`);
            }
        }
        for (let i: uint32 = 0; i < sources.len(); i += 1) {
            const native = typed(program, use[i].actual.type) ? distinct(title(sources[i], style), taken) : "";
            names.push(new NativeParameter(native, "", "", use[i].declaration, use[i].position));
        }
        for (let i: uint32 = 0; i < names.len(); i += 1) {
            const name = names[i].name;
            if (!name.isEmpty() && this.policies.has(use[i].declaration, use[i].position)) {
                const bounds = this.bounds(this.policies.bounds(use[i].declaration, use[i].position), name);
                const policy = distinct(name + "Items", taken);
                names[i] = new NativeParameter(name, policy, bounds, use[i].declaration, use[i].position);
            }
        }
        let extras: ExtraParameter[] = [];
        if (ownStruct(program, type)) {
            const fields = fieldRun(program, type);
            for (let i: uint32 = 0; i < fields.count; i += 1) {
                const field = program.field(program.at(fields, i));
                const written = new Written(openField(program, source, type, i), field.type, 0);
                if (!spellable(program, source, routines.hooks, written)) {
                    const name = distinct("T" + title(field.name, true), taken);
                    extras.push(new ExtraParameter(i, name));
                }
            }
        }
        const cleanup = program.cleanup(type);
        let hook = "";
        if (is<Cleanup>(cleanup) && cleanup.hook !== null && routines.hooked(program, source, type)) {
            const name = selected.body(selected.facts.bodies.instance(cleanup.hook), new Host()).definition.name;
            hook = distinct("T" + title(name ?? "end", true), taken);
        }
        let form = new GenericForm(type, move(names), move(extras), hook);
        form.handle = identity(program, type) ? "Owner" : "";
        this.forms.push(move(form));
    }
}

// Two chosen functions with the same name stay two members.
function memberNames(program: Program, selected: Selection, members: uint32[], style: boolean): string[] {
    let taken = new Set<string>();
    for (const name of ["Releases", "Copy", "Release", "Same"]) {
        taken.insert(name);
    }
    let names: string[] = [];
    for (const member of members) {
        if (member === 0) {
            names.push("Same");
            continue;
        }
        const name = selected.body(member - 1, new Host()).definition.name;
        names.push(distinct(identifierKey(title(name ?? "choose", style)), taken));
    }
    return move(names);
}

// C# has parameters for types only. A static value and a type function choose a second body of a method.
export function typed(program: Program, actual: TypeId): boolean {
    const shape = program.types.at(actual).shape;
    return !is<StaticValue | ConstructorType>(shape);
}

// Whether the native form of the type can be written with the parameters in it. The size of a fixed array and the word of an
// atomic value depend on the argument.
export function spellable(program: Program, source: Definitions, hooks: Set<uint32>, written: Written): boolean {
    const declared = written.declared;
    if (declared === null || !program.types.open(declared)) {
        return true;
    }
    if (is<Variable>(program.types.at(declared).shape)) {
        return true;
    }
    const payload = payloadOf(program, written);
    if (payload !== null) {
        return spellable(program, source, hooks, payload);
    }
    const open = program.types.carrier(declared);
    const closed = program.types.carrier(written.type);
    if (closed !== null) {
        if (open === null || (!closed.kind.same(carrierBlock) && !closed.kind.same(carrierUnsafeCell))) {
            return false;
        }
        return spellable(program, source, hooks, new Written(open.element, closed.element, 0));
    }
    const kind = program.types.kind(declared);
    if (kind.same(kindArray) || !kind.same(program.types.kind(written.type))) {
        return false;
    }
    // V17<sbyte> has its width in the name.
    if (inlineCount(program, written.type) !== null && program.types.open(program.types.argument(declared, 1))) {
        return false;
    }
    const use = argumentsOf(program, source, written);
    if (use.len() !== 0) {
        if (is<ClassType>(program.types.at(written.type).shape) && !is<ClassType>(program.types.at(declared).shape)) {
            return false;
        }
        for (const argument of use) {
            if (typed(program, argument.actual.type) && !spellable(program, source, hooks, argument.actual)) {
                return false;
            }
        }
        return !extended(program, source, hooks, written.type);
    }
    if (optionalPayload(program, written.type) !== null) {
        return false;
    }
    // The alternatives of an open union without a name of its own are part of its name. A function value has one form.
    if (!applied(program, declared)) {
        return !kind.same(kindUnion);
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(declared); i += 1) {
        const part = program.types.argument(declared, i);
        if (!spellable(program, source, hooks, new Written(part, program.types.argument(written.type, i), 0))) {
            return false;
        }
    }
    return true;
}

// Whether the class needs extra parameters itself, so its name depends on more than its arguments.
function extended(program: Program, source: Definitions, hooks: Set<uint32>, type: TypeId): boolean {
    if (!ownStruct(program, type)) {
        return false;
    }
    if (hooks.contains(formKey(program, source, type))) {
        return true;
    }
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        const declared = openField(program, source, type, i);
        if (declared === null || !program.types.open(declared) || optionalPayload(program, declared) !== null) {
            continue;
        }
        const carrier = program.types.carrier(field.type);
        if (
            program.types.kind(declared).same(kindArray) ||
            (inlineCount(program, field.type) !== null && program.types.open(program.types.argument(declared, 1))) ||
            (carrier !== null && !carrier.kind.same(carrierBlock) && !carrier.kind.same(carrierUnsafeCell))
        ) {
            return true;
        }
    }
    return false;
}
