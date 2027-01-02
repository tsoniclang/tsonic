// The type parameters of each generic class, function and interface member. The writer of a head and the writer of a call
// read the same rows, so a call always has one argument for each of them in the same order:
//     Map<K, V, KItems, VItems, KHash, KSame, TEntries>
// First the parameters of the source, then the policies that copy and end, then one struct for each other member, then
// the types of the fields that C# cannot write. A number is a parameter that stands for a struct with the value.
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type InstanceKey, RequirementKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions, Formal } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import {
    Call,
    Constant,
    Copy,
    End,
    Fact,
    FieldSite,
    Native,
    type Need,
    NeedId,
    type Remapped,
    type Requirement,
    type RequirementId,
    Shape,
    type Subject,
} from "@program/targets/needs/need";
import { kindApplication, kindArray, kindRecord, kindUnion } from "@types/domains/domains";
import { ValueInput } from "@types/formation/bounds";
import { Application, ClassType, type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { distinct } from "../../tree/item.js";
import { generic, shapeOf, typeOwner } from "../application.js";
import { title } from "../platform.js";
import { ownStructs } from "./answers.js";
import type { Limits } from "./loading.js";
import type { Members } from "./members.js";
import { atomicWord } from "./supplies.js";

// A type of the source: K.
export const headType: uint32 = 0;
// The policy that copies and ends the values of a type: KItems.
export const headStorage: uint32 = 1;
// The struct that answers one member for a type: KHash.
export const headMember: uint32 = 2;
// A type that the body or the class cannot write: TEntries.
export const headField: uint32 = 3;
// A struct with a number, or with the number of a type: N.
export const headNumber: uint32 = 4;
// A number in a function that calls itself with a larger term. It is an input and no type parameter.
export const headInput: uint32 = 5;

// What a parameter stands for.
export class Served implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly member: uint32 | null;

    constructor(subject: Subject, member: uint32 | null) {
        this.subject = subject;
        this.member = member;
    }

    same(other: Served): boolean {
        const left = this.member;
        const right = other.member;
        return (
            sameSubject(this.subject, other.subject) &&
            (left === null ? right === null : right !== null && left === right)
        );
    }
}

export class HeadParameter {
    readonly form: uint32;
    readonly name: string;
    // Its position in the source, or null for an extra parameter.
    readonly source: uint32 | null;
    readonly subject: Subject;
    // The member, for that form only.
    readonly member: uint32 | null;
    // What a call supplies for it. A native requirement of a type is a bound on that type.
    requirements: RequirementId[];
    // The policy that C# knows without a parameter: StoredItems<T> for structs with an end of their own, PlainItems<T>
    // for values without one. Empty if nothing copies or ends the values.
    known: string;
    // Whether a copy of the plain value is all that there is to do.
    plain: boolean;

    constructor(form: uint32, name: string, source: uint32 | null, place: Served) {
        this.form = form;
        this.name = name;
        this.source = source;
        this.subject = place.subject;
        this.member = place.member;
        this.requirements = [];
        this.known = "";
        this.plain = false;
    }
}

// A parameter with its native name and the policy of its values: V and VItems.
export class NativeParameter implements ImplicitlyCopyable {
    readonly name: string;
    // Empty if nothing copies or ends a value of it.
    readonly policy: string;
    readonly term: TypeId;
    readonly plain: boolean;

    constructor(name: string, policy: string, term: TypeId, plain: boolean) {
        this.name = name;
        this.policy = policy;
        this.term = term;
        this.plain = plain;
    }
}

export class Head {
    // In the order of C#, without those of the class around it.
    readonly rows: HeadParameter[];

    constructor(rows: owned<HeadParameter[]>) {
        this.rows = move(rows);
    }

    // The names between `<` and `>`.
    names(): string[] {
        let result: string[] = [];
        for (const row of this.rows) {
            if (row.form !== headInput) {
                result.push(row.name);
            }
        }
        return move(result);
    }

    // The type parameter for the parameter of the source. Null for a type function or a number that nothing asks for.
    source(position: uint32): borrow<HeadParameter | null, this> {
        for (const row of this.rows) {
            const at = row.source;
            if (at !== null && at === position) {
                return row;
            }
        }
        return null;
    }

    // The parameter that stands for a term, with the policy of its values. Null for a term without one.
    native(program: Program, term: TypeId): NativeParameter | null {
        for (const row of this.rows) {
            if ((row.form === headType || row.form === headField) && sameSubject(row.subject, term)) {
                const policy = this.serving(term, headStorage);
                return policy === null
                    ? new NativeParameter(row.name, row.known, term, row.plain)
                    : new NativeParameter(row.name, policy.name, term, false);
            }
        }
        return null;
    }

    // What answers this requirement here.
    answering(requirement: RequirementId): borrow<HeadParameter | null, this> {
        for (const row of this.rows) {
            for (const id of row.requirements) {
                if (id.position === requirement.position) {
                    return row;
                }
            }
        }
        return null;
    }

    // The policy of K, or the type of the field `entries`. Null if this head has none.
    serving(subject: Subject, form: uint32): borrow<HeadParameter | null, this> {
        for (const row of this.rows) {
            if (row.form === form && sameSubject(row.subject, subject)) {
                return row;
            }
        }
        return null;
    }
}

// What the heads read.
export class Asked {
    readonly requirements: borrow<Requirements, requirements>;
    readonly members: Members;

    constructor(requirements: Requirements, members: owned<Members>) {
        this.requirements = requirements;
        this.members = move(members);
    }
}

// Everything that the writing of a head reads.
export class HeadSources {
    readonly program: borrow<Program, program>;
    readonly source: borrow<Definitions, source>;
    readonly asked: borrow<Asked, asked>;
    readonly limits: borrow<Limits, limits>;
    readonly style: boolean;

    constructor(program: Program, source: Definitions, asked: Asked, limits: Limits, style: boolean) {
        this.program = program;
        this.source = source;
        this.asked = asked;
        this.limits = limits;
        this.style = style;
    }
}

export class Heads {
    // By declaration, and by the record or union of a function: its head.
    private index: Map<uint32, uint32>;
    private shapes: Map<uint32, uint32>;
    private heads: Head[];

    // A method takes no name of its class, so the heads of the types come first.
    constructor(from: HeadSources) {
        const program: borrow<Program> = from.program;
        const source: borrow<Definitions> = from.source;
        const asked: borrow<Asked> = from.asked;
        this.index = new Map<uint32, uint32>();
        this.shapes = new Map<uint32, uint32>();
        this.heads = [];
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const own = typeOwner(program, source, type);
            if (own !== null) {
                this.declare(from, own, null);
            } else if (generic(program, source, type)) {
                this.shape(from, type);
            }
        }
        // A member of an interface: `map<U>(…)` of `interface Rule<K>`.
        for (let i: uint32 = 0; i < asked.requirements.declared().count(); i += 1) {
            const fact: borrow<Fact> = asked.requirements.declared().at(new Id<Need>(i)).fact;
            const open = is<Call>(fact) ? fact.open : null;
            if (is<RequirementKey>(open)) {
                const contract = program.types.nominalOwner(open.contract);
                this.declare(from, contract, null);
                this.declare(from, open.member, contract);
            }
        }
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const own = program.generic(id);
            if (own !== null) {
                const owner = program.instance(id).application.owner;
                const outer = owner === null ? null : typeOwner(program, source, owner);
                this.declare(from, own, outer);
            }
        }
    }

    // Null for a declaration without parameters.
    of(own: DeclarationId): borrow<Head | null, this> {
        const at = this.number(own);
        return at === null ? null : this.heads[at];
    }

    number(own: DeclarationId): uint32 | null {
        return this.index.get(own.position);
    }

    at(number: uint32): borrow<Head, this> {
        return this.heads[number];
    }

    // The head of a record or union that only a function writes. Every parameter has the policy of its values, since the
    // struct copies and ends them.
    ofShape(pattern: TypeId): uint32 | null {
        return this.shapes.get(pattern.position);
    }

    private shape(this: mut<Heads>, from: HeadSources, type: TypeId): void {
        const shape = shapeOf(from.program, from.source, type);
        if (shape === null || this.shapes.containsKey(shape.pattern.position)) {
            return;
        }
        let names = new Names(from.style, new Set<string>());
        let rows: HeadParameter[] = [];
        for (let i: uint32 = 0; i < rowCount(shape.parameters); i += 1) {
            const parameter = rowAt(shape.parameters, i);
            const name = names.next(parameter.name ?? `T${i + 1}`);
            rows.push(new HeadParameter(headType, name, i, new Served(parameter.type, null)));
        }
        for (let i: uint32 = 0; i < rowCount(shape.parameters); i += 1) {
            const name = names.made(rows[i].name + "Items");
            rows.push(new HeadParameter(headStorage, name, i, new Served(rowAt(shape.parameters, i).type, null)));
        }
        this.shapes.set(shape.pattern.position, this.heads.len());
        this.heads.push(new Head(move(rows)));
    }

    private declare(this: mut<Heads>, from: HeadSources, own: DeclarationId, outer: DeclarationId | null): void {
        if (this.index.containsKey(own.position)) {
            return;
        }
        let taken = new Set<string>();
        const around: borrow<Head | null> = outer === null ? null : this.of(outer);
        if (around !== null) {
            for (const name of around.names()) {
                taken.insert(name);
            }
        }
        let names = new Names(from.style, move(taken));
        let head = declared(from, own, names);
        this.index.set(own.position, this.heads.len());
        this.heads.push(move(head));
    }
}

// The names of one head.
class Names {
    private readonly style: boolean;
    private taken: Set<string>;

    constructor(style: boolean, taken: owned<Set<string>>) {
        this.style = style;
        this.taken = move(taken);
    }

    next(this: mut<Names>, name: string): string {
        return distinct(title(name, this.style), this.taken);
    }

    // The policy of K is KItems and the type of `entries` is TEntries, whatever the style of the source is.
    made(this: mut<Names>, name: string): string {
        return distinct(name, this.taken);
    }
}

function declared(from: HeadSources, own: DeclarationId, names: mut<Names>): Head {
    let rows = sources(from, own, names);
    const count = rows.len();
    let writing = new Writing(from, own);
    // KItems and VItems stand in the order of K and V, whatever the order of the needs is.
    for (let i: uint32 = 0; i < count; i += 1) {
        const subject = rows[i].subject;
        writing.add(rows, names, headStorage, subject);
    }
    writing.add(rows, names, headStorage, null);
    for (let i: uint32 = 0; i < count; i += 1) {
        const subject = rows[i].subject;
        writing.add(rows, names, headMember, subject);
    }
    writing.add(rows, names, headMember, null);
    writing.add(rows, names, headField, null);
    writing.add(rows, names, headNumber, null);
    writing.add(rows, names, headInput, null);
    writing.add(rows, names, headType, null);
    return new Head(move(rows));
}

class Writing {
    private readonly program: borrow<Program, from>;
    private readonly source: borrow<Definitions, from>;
    private readonly asked: borrow<Asked, from>;
    private readonly list: IdList<Requirement>;
    private readonly own: DeclarationId;
    private done: Set<uint32>;

    constructor(from: HeadSources, own: DeclarationId) {
        this.program = from.program;
        this.source = from.source;
        this.asked = from.asked;
        this.list = from.asked.requirements.of(own);
        this.own = own;
        this.done = new Set<uint32>();
    }

    // C# copies and ends the values of this parameter without an extra one.
    private know(need: NeedId, row: mut<HeadParameter>): void {
        const requirements: borrow<Requirements> = this.asked.requirements;
        if (!is<Copy | End>(requirements.need(need).fact)) {
            return;
        }
        row.plain = !ownStructs(this.program, requirements.range(need));
        row.known = `global::Tsonic.Runtime.${row.plain ? "PlainItems" : "StoredItems"}<${row.name}>`;
    }

    // The elements of a list of fixed length come from its policy, also if nothing copies or ends the list.
    private elements(
        this: mut<Writing>,
        rows: mut<HeadParameter[]>,
        names: mut<Names>,
        id: RequirementId,
        field: string,
    ): void {
        const subject = this.asked.requirements.at(id).subject;
        const last = rows[rows.len() - 1].form;
        const term = is<Id<Remapped>>(subject) ? this.asked.requirements.terms().term(subject) : subject;
        if (
            last !== headField ||
            !this.program.types.kind(term).same(kindArray) ||
            place(rows, new Served(subject, null), headStorage) !== null
        ) {
            return;
        }
        let policy = new HeadParameter(headStorage, names.made(field + "Items"), null, new Served(subject, null));
        policy.requirements.push(id);
        rows.push(move(policy));
    }

    // Gives every requirement of this form a parameter, and only those of one term if there is one.
    add(
        this: mut<Writing>,
        rows: mut<HeadParameter[]>,
        names: mut<Names>,
        form: uint32,
        subject: Subject | null,
    ): void {
        for (let i: uint32 = 0; i < this.list.count(); i += 1) {
            const id = this.list.at(i);
            const row: borrow<Requirement> = this.asked.requirements.at(id);
            // A method finds what its class requires in the head of the class.
            const mine = row.place.same(this.own) && !this.done.contains(id.position);
            if (
                !mine ||
                formOf(this.program, this.asked, row) !== form ||
                (subject !== null && !sameSubject(row.subject, subject))
            ) {
                continue;
            }
            this.done.insert(id.position);
            const served = new Served(row.subject, form === headMember ? this.asked.members.number(row.need) : null);
            let at = place(rows, served, form);
            if (at === null) {
                // C# writes a bound for a parameter only. A composed type has its own form there, such as Function<T, U>.
                if (form === headType) {
                    continue;
                }
                const name = names.made(this.nameOf(rows, row, form));
                rows.push(new HeadParameter(form, name, positionOf(this.program, row.subject), served));
                at = rows.len() - 1;
                this.elements(rows, names, id, name);
            }
            rows[at].requirements.push(id);
            if (form === headType) {
                this.know(row.need, rows[at]);
            }
        }
    }

    // KItems for K, BoxItems for Box<K>, TEntries for the field `entries`, N for the number N.
    private nameOf(rows: HeadParameter[], row: Requirement, form: uint32): string {
        const subject = row.subject;
        const need: borrow<Need> = this.asked.requirements.need(row.need);
        const term = is<Id<Remapped>>(subject) ? this.asked.requirements.terms().term(subject) : subject;
        if (form === headStorage || form === headMember) {
            const member = this.asked.members.number(row.need);
            const suffix = form === headStorage || member === null ? "Items" : this.asked.members.at(member).name;
            for (const known of rows) {
                if (known.form === headType && sameSubject(known.subject, subject)) {
                    return known.name + suffix;
                }
            }
            return termName(this.program, term) + suffix;
        }
        if (form === headField) {
            for (let i: uint32 = 0; i < rowCount(need.sites); i += 1) {
                const at = rowAt(need.sites, i).at;
                if (is<FieldSite>(at)) {
                    return "T" + title(rowAt(this.source.fields(need.own), at.position).name, true);
                }
            }
            return "T" + termName(this.program, term);
        }
        const own = this.program.parameterName(term);
        return own === null ? termName(this.program, term) : title(own, true);
    }
}

// The name of a term without its arguments: Box for Box<K>, List for K[], and the name of the function for F<T>.
function termName(program: Program, term: TypeId): string {
    const shape = program.types.at(term).shape;
    if (is<ClassType>(shape)) {
        return title(program.name(shape.declaration), true);
    }
    if (is<Application>(shape)) {
        return title(program.parameterName(shape.head) ?? "Result", true);
    }
    const kind = program.types.kind(term);
    return kind.same(kindUnion) ? "Union" : kind.same(kindRecord) ? "Record" : kind.same(kindArray) ? "Fixed" : "List";
}

// K and V. A type function has no name in C#, and its results are parameters of their own. A number has one if it is asked.
function sources(from: HeadSources, own: DeclarationId, names: mut<Names>): HeadParameter[] {
    const program: borrow<Program> = from.program;
    const source: borrow<Definitions> = from.source;
    const limits: borrow<Limits> = from.limits;
    let result: HeadParameter[] = [];
    const formals = source.formals(own);
    for (let i: uint32 = 0; i < rowCount(formals); i += 1) {
        const formal: borrow<Formal> = rowAt(formals, i);
        const shape = program.types.at(formal.type).shape;
        if (!is<Variable>(shape)) {
            throw new Error("Expected a parameter");
        }
        const input = program.types.bounds.domain(shape.declaration, shape.position);
        // An own parameter of a method can stand for one of its class. One that no field stores can have no place in .NET.
        const renamed = source.receiverParameter(own, formal.type) !== null;
        if (!is<ValueInput>(input) || renamed || limits.omits(shape.declaration.position, shape.position)) {
            continue;
        }
        result.push(
            new HeadParameter(headType, names.next(formal.name ?? `T${i + 1}`), i, new Served(formal.type, null)),
        );
    }
    return move(result);
}

function place(rows: HeadParameter[], served: Served, form: uint32): uint32 | null {
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        const row: borrow<HeadParameter> = rows[i];
        if (row.form === form && new Served(row.subject, row.member).same(served)) {
            return i;
        }
    }
    return null;
}

// Where a call supplies this requirement. Copy and end of numbers are native too and need nothing.
function formOf(program: Program, asked: Asked, row: Requirement): uint32 {
    const need: borrow<Need> = asked.requirements.need(row.need);
    const fact: borrow<Fact> = need.fact;
    if (is<Constant>(fact)) {
        return is<Native>(row.answer) ? headType : asked.requirements.range(row.need).expands ? headInput : headNumber;
    }
    if (is<Native>(row.answer)) {
        return headType;
    }
    if (is<Shape>(fact)) {
        return unwritable(program, need.subject) ? headField : headStorage;
    }
    return is<Copy | End>(fact) ? headStorage : headMember;
}

// C# has no name for the type itself. The type of a list has one, with the policy of its elements.
export function unwritable(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return kind.same(kindArray) || kind.same(kindApplication) || atomicWord(program, type);
}

export function sameSubject(left: Subject, right: Subject): boolean {
    if (is<Id<Remapped>>(left)) {
        return is<Id<Remapped>>(right) && left.position === right.position;
    }
    return !is<Id<Remapped>>(right) && left.same(right);
}

function positionOf(program: Program, subject: Subject): uint32 | null {
    if (is<Id<Remapped>>(subject)) {
        return null;
    }
    const shape = program.types.at(subject).shape;
    return is<Variable>(shape) ? shape.position : null;
}
