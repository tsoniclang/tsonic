// The type parameters of each generic class, function and interface member. The writer of a head and the writer of a call
// read the same rows, so a call always has one argument for each of them in the same order:
//     Map<K, V>, Grid<T, TRows>, Half<N>
// First the parameters of the source, then the types of the fields that C# cannot write, then the numbers. A number is a
// parameter that stands for a struct with the value. Copy, end, comparison and every member are asked of the type itself.
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type InstanceKey, RequirementKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions, Formal } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import type { Needs } from "@program/targets/needs/sites";
import { variables } from "@program/targets/needs/substitution";
import {
    Call,
    Constant,
    Copy,
    End,
    Fact,
    FieldSite,
    Native,
    type Need,
    type NeedId,
    type Remapped,
    type Requirement,
    type RequirementId,
    Shape,
    type Subject,
} from "@program/targets/needs/need";
import { kindArray, kindRecord, kindUnion } from "@types/domains/domains";
import { ConstructorInput, ValueInput } from "@types/formation/bounds";
import type { Types } from "@types/formation/formation";
import { Application, ClassType, type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { distinct } from "../../tree/item.js";
import { generic, shapeOf, typeOwner } from "../application.js";
import { title } from "../platform.js";
import { scalars } from "./answers.js";
import { Lengths } from "./lengths.js";
import type { Limits } from "./loading.js";
import type { Members } from "./members.js";
import { unwritable } from "./supplies.js";

// A type of the source: K.
export const headType: uint32 = 0;
// A type that the body or the class cannot write: TEntries.
export const headField: uint32 = 1;
// A struct with a number: N.
export const headNumber: uint32 = 2;
// A number in a function that calls itself with a larger term. It is an input and no type parameter.
export const headInput: uint32 = 3;
// A number that the type of a list in the class knows: TRows.Length. It has no place between `<` and `>`.
export const headLength: uint32 = 4;

export class HeadParameter {
    readonly form: uint32;
    readonly name: string;
    // Its position in the source, or null for an extra parameter.
    readonly source: uint32 | null;
    readonly subject: Subject;
    // What a call supplies for it. A native requirement of a type is a bound on that type.
    requirements: RequirementId[];
    // For a number that a list knows: the parameter of the list, TRows, and the type of its elements.
    storage: string;
    element: TypeId | null;
    // The definition copies or ends values of it, and some type that it stands for has an end or a copy of its own.
    stored: boolean;

    constructor(form: uint32, name: string, source: uint32 | null, subject: Subject) {
        this.form = form;
        this.name = name;
        this.source = source;
        this.subject = subject;
        this.requirements = [];
        this.storage = "";
        this.element = null;
        this.stored = false;
    }

    // Whether it stands between `<` and `>`.
    written(): boolean {
        return this.form !== headInput && this.form !== headLength;
    }
}

// A parameter with its native name, and whether the definition copies or ends values of it.
export class NativeParameter implements ImplicitlyCopyable {
    readonly name: string;
    readonly term: TypeId;
    readonly stored: boolean;

    constructor(name: string, term: TypeId, stored: boolean) {
        this.name = name;
        this.term = term;
        this.stored = stored;
    }
}

export class Head {
    // In the order of C#, without those of the class around it.
    rows: HeadParameter[];

    constructor(rows: owned<HeadParameter[]>) {
        this.rows = move(rows);
    }

    // The names between `<` and `>`.
    names(): string[] {
        let result: string[] = [];
        for (const row of this.rows) {
            if (row.written()) {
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

    // The parameter that stands for a term. Null for a term without one.
    native(subject: Subject, term: TypeId): NativeParameter | null {
        for (const row of this.rows) {
            if ((row.form === headType || row.form === headField) && sameSubject(row.subject, subject)) {
                return new NativeParameter(row.name, term, row.stored);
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
    readonly lengths: origins<Lengths, program | source>;

    constructor(program: Program, source: Definitions, asked: Asked, limits: Limits, style: boolean) {
        this.program = program;
        this.source = source;
        this.asked = asked;
        this.limits = limits;
        this.style = style;
        this.lengths = new Lengths(program, source, asked.requirements);
    }
}

export class Heads {
    // By declaration, and by the record or union of a function: its head.
    private index: Map<uint32, uint32>;
    private shapes: Map<uint32, uint32>;
    private heads: Head[];
    // Whether a type function is an argument, because its identity counts.
    functions: boolean;

    // A method takes no name of its class, so the heads of the types come first.
    constructor(from: HeadSources) {
        const program: borrow<Program> = from.program;
        const source: borrow<Definitions> = from.source;
        const asked: borrow<Asked> = from.asked;
        this.index = new Map<uint32, uint32>();
        this.shapes = new Map<uint32, uint32>();
        this.heads = [];
        this.functions = from.lengths.functions();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const own = typeOwner(program, source, type);
            if (own !== null) {
                this.declare(from, own, null, true);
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
                this.declare(from, contract, null, true);
                this.declare(from, open.member, contract, false);
            }
        }
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const own = program.generic(id);
            if (own !== null) {
                const owner = program.instance(id).application.owner;
                const outer = owner === null ? null : typeOwner(program, source, owner);
                this.declare(from, own, outer, false);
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

    // The head of a record or union that only a function writes.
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
            let row = new HeadParameter(headType, name, i, parameter.type);
            // The struct copies and ends its fields.
            row.stored = true;
            rows.push(move(row));
        }
        this.shapes.set(shape.pattern.position, this.heads.len());
        this.heads.push(new Head(move(rows)));
    }

    private declare(
        this: mut<Heads>,
        from: HeadSources,
        own: DeclarationId,
        outer: DeclarationId | null,
        type: boolean,
    ): void {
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
        lengths(from, own, head.rows);
        // A method can copy or end a value with the parameters of its class and with its own.
        for (let i: uint32 = 0; type && i < head.rows.len(); i += 1) {
            head.rows[i].stored = holdsValues(from, head.rows[i]);
        }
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

    // The type of `entries` is TEntries, whatever the style of the source is.
    made(this: mut<Names>, name: string): string {
        return distinct(name, this.taken);
    }
}

function holdsValues(from: HeadSources, row: HeadParameter): boolean {
    const subject = row.subject;
    if (row.form === headField || !is<TypeId>(subject)) {
        return row.form === headField;
    }
    if (row.form !== headType || from.program.implicit(subject)) {
        return false;
    }
    const requirements: borrow<Requirements> = from.asked.requirements;
    for (const id of row.requirements) {
        const at = requirements.at(id).need;
        const need: borrow<Need> = requirements.need(at);
        if (is<Copy | End>(need.fact) && scalars(from.program, need.subject, requirements.range(at))) {
            return false;
        }
    }
    return true;
}

function declared(from: HeadSources, own: DeclarationId, names: mut<Names>): Head {
    let rows = sources(from, own, names);
    let writing = new Writing(from, own);
    writing.add(rows, names, headField);
    writing.add(rows, names, headNumber);
    writing.add(rows, names, headInput);
    writing.bind(rows);
    return new Head(move(rows));
}

// The type of a list T[N] that the declaration has as a parameter gives its number.
function lengths(from: HeadSources, own: DeclarationId, rows: mut<HeadParameter[]>): void {
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        const position = rows[i].form === headNumber ? positionOf(from.program, rows[i].subject) : null;
        const at = position === null || from.lengths.keeps(own, position) ? null : listOf(from, rows, rows[i].subject);
        const list = at === null ? null : rows[at].subject;
        if (at === null || !is<TypeId>(list)) {
            continue;
        }
        let row = new HeadParameter(headLength, rows[i].name, null, rows[i].subject);
        for (const id of rows[i].requirements) {
            row.requirements.push(id);
        }
        row.storage = rows[at].name;
        row.element = from.program.types.argument(list, 0);
        rows[i] = move(row);
    }
}

function listOf(from: HeadSources, rows: HeadParameter[], number: Subject): uint32 | null {
    const types: borrow<Types> = from.program.types;
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        const subject = rows[i].subject;
        if (rows[i].form === headField && is<TypeId>(subject) && types.kind(subject).same(kindArray)) {
            if (sameSubject(types.extent(subject), number)) {
                return i;
            }
        }
    }
    return null;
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

    // Gives every requirement of this form a parameter.
    add(this: mut<Writing>, rows: mut<HeadParameter[]>, names: mut<Names>, form: uint32): void {
        for (let i: uint32 = 0; i < this.list.count(); i += 1) {
            const id = this.list.at(i);
            const row: borrow<Requirement> = this.asked.requirements.at(id);
            // A method finds what its class requires in the head of the class.
            const mine = row.place.same(this.own) && !this.done.contains(id.position);
            if (!mine || formOf(this.asked, row) !== form) {
                continue;
            }
            this.done.insert(id.position);
            let at = place(rows, row.subject, form);
            if (at === null) {
                const name = names.made(this.nameOf(row, form));
                rows.push(new HeadParameter(form, name, positionOf(this.program, row.subject), row.subject));
                at = rows.len() - 1;
            }
            rows[at].requirements.push(id);
        }
    }

    // A native requirement is a bound on the parameter itself, and a copy or an end says that the definition stores its
    // values. C# writes a bound for a parameter only. A composed type has its own form there, such as Function<T, U>.
    bind(this: mut<Writing>, rows: mut<HeadParameter[]>): void {
        const requirements: borrow<Requirements> = this.asked.requirements;
        for (let i: uint32 = 0; i < this.list.count(); i += 1) {
            const id = this.list.at(i);
            const row: borrow<Requirement> = requirements.at(id);
            if (!row.place.same(this.own)) {
                continue;
            }
            const at = this.done.contains(id.position) ? null : place(rows, row.subject, headType);
            if (at !== null) {
                rows[at].requirements.push(id);
            }
            this.store(rows, row.need, row.subject);
        }
        // Maybe<T> ends its own value, so the end of `T | null` asks nothing of a caller.
        const needs: borrow<Needs> = requirements.declared();
        const own = needs.of(this.own);
        for (let i: uint32 = 0; i < own.count(); i += 1) {
            const id = own.at(i);
            this.store(rows, id, needs.at(id).subject);
        }
    }

    // A copy of T[] copies values of T.
    private store(this: mut<Writing>, rows: mut<HeadParameter[]>, id: NeedId, asked: Subject): void {
        const requirements: borrow<Requirements> = this.asked.requirements;
        const need: borrow<Need> = requirements.need(id);
        if (!is<Copy | End>(need.fact)) {
            return;
        }
        const range = requirements.range(id);
        const plainCopies = scalars(this.program, need.subject, range);
        for (let i: uint32 = 0; i < rows.len(); i += 1) {
            const row: borrow<HeadParameter> = rows[i];
            if (row.form !== headType && row.form !== headField) {
                continue;
            }
            const subject = row.subject;
            const whole = sameSubject(subject, asked);
            const plain = row.form === headType && is<TypeId>(subject) && this.program.implicit(subject);
            if (plain || (whole && plainCopies)) {
                continue;
            }
            rows[i].stored = rows[i].stored || whole || this.mentions(asked, subject);
        }
    }

    private mentions(term: Subject, parameter: Subject): boolean {
        if (!is<TypeId>(parameter)) {
            return false;
        }
        if (is<TypeId>(term)) {
            return holds(this.program, term, parameter);
        }
        const row = this.asked.requirements.terms().at(term);
        for (let i: uint32 = 0; i < rowCount(row.arguments); i += 1) {
            if (this.mentions(rowAt(row.arguments, i), parameter)) {
                return true;
            }
        }
        return false;
    }

    // TEntries for the field `entries`, N for the number N.
    private nameOf(row: Requirement, form: uint32): string {
        const subject = row.subject;
        const need: borrow<Need> = this.asked.requirements.need(row.need);
        const term = is<Id<Remapped>>(subject) ? this.asked.requirements.terms().term(subject) : subject;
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

// Whether a type contains a parameter, or the T[N] or F<T> that a parameter stands for.
function holds(program: Program, term: TypeId, part: TypeId): boolean {
    if (term.same(part)) {
        return true;
    }
    if (!is<Variable>(program.types.at(part).shape)) {
        return false;
    }
    const inside = variables(program, term);
    for (let i: uint32 = 0; i < inside.count(); i += 1) {
        if (inside.at(i).same(part)) {
            return true;
        }
    }
    return false;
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
        const identity = is<ConstructorInput>(input) && from.lengths.identity(shape.declaration, shape.position);
        if (
            !(is<ValueInput>(input) || identity) ||
            renamed ||
            limits.omits(shape.declaration.position, shape.position)
        ) {
            continue;
        }
        result.push(new HeadParameter(headType, names.next(formal.name ?? `T${i + 1}`), i, formal.type));
    }
    return move(result);
}

function place(rows: HeadParameter[], subject: Subject, form: uint32): uint32 | null {
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        const row: borrow<HeadParameter> = rows[i];
        if (row.form === form && sameSubject(row.subject, subject)) {
            return i;
        }
    }
    return null;
}

// Where a call supplies this requirement.
function formOf(asked: Asked, row: Requirement): uint32 {
    if (is<Native>(row.answer)) {
        return headType;
    }
    const need: borrow<Need> = asked.requirements.need(row.need);
    if (is<Constant>(need.fact)) {
        return asked.requirements.range(row.need).expands ? headInput : headNumber;
    }
    if (is<Shape>(need.fact)) {
        return headField;
    }
    throw new Error("An operation of .NET that one body cannot write for several types");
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
