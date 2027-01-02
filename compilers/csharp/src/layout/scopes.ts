// What the parameters in an open type stand for. The one body of a generic function has the parameters of its own head. A
// field of a `Row<string, V>` is written in the parameters of Row, so its K is a string there and its V is that of the body.
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import type { BodyId, InstanceKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import type { ImplicitlyCopyable } from "@platform/core";
import { type List, rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Supplier, Terms } from "@program/targets/needs/answers";
import type { Requirements } from "@program/targets/needs/carry";
import {
    type NeedId,
    type Remapped,
    type Requirement,
    type RequirementId,
    Shape,
    type Site,
    type Subject,
} from "@program/targets/needs/need";
import { optionalPayload } from "@program/types/type-contents";
import { kindUnion } from "@types/domains/domains";
import type { Types } from "@types/formation/formation";
import { BaseProjection, ClassType, SelfType, type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import type { Generics } from "./generic/classes.js";
import { type HeadParameter, type Heads, headStorage, NativeParameter, sameSubject } from "./generic/heads.js";

// A term and the scope of its parameters. Zero is the definition that is written. The scope of a closed type is not read.
export class Written implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly scope: uint32;

    constructor(type: TypeId, scope: uint32) {
        this.type = type;
        this.scope = scope;
    }

    part(type: TypeId): Written {
        return new Written(type, this.scope);
    }

    open(program: Program): boolean {
        return program.types.open(this.type);
    }
}

// The parameters of a declaration and the terms that stand for them, in the same order.
export class Arguments {
    private formals: TypeId[];
    private actuals: Written[];

    constructor() {
        this.formals = [];
        this.actuals = [];
    }

    add(this: mut<Arguments>, formal: TypeId, actual: Written): void {
        this.formals.push(formal);
        this.actuals.push(actual);
    }

    of(subject: Subject): Written | null {
        for (let i: uint32 = 0; i < this.formals.len(); i += 1) {
            if (sameSubject(subject, this.formals[i])) {
                return this.actuals[i];
            }
        }
        return null;
    }
}

// Where shared lists the suppliers of a type, in the order of the requirements of its declaration. `own` is the definition
// that writes the type, or null for a closed one.
export class TypeOrigin implements ImplicitlyCopyable {
    readonly own: DeclarationId | null;
    readonly subject: Subject;

    constructor(own: DeclarationId | null, subject: Subject) {
        this.own = own;
        this.subject = subject;
    }
}

// The same for a call in a written body.
export class CallOrigin implements ImplicitlyCopyable {
    readonly body: BodyId;
    readonly need: NeedId;
    readonly site: Site;

    constructor(body: BodyId, need: NeedId, site: Site) {
        this.body = body;
        this.need = need;
        this.site = site;
    }
}

// Null if the application hands on what its own definition takes.
export type Origin = TypeOrigin | CallOrigin | Id<InstanceKey> | null;

// Requirements in the order of their declaration, and where their suppliers are listed.
class Given {
    readonly order: IdList<Requirement>;
    readonly origin: Origin;

    constructor(order: owned<IdList<Requirement>>, origin: Origin) {
        this.order = move(order);
        this.origin = origin;
    }

    supplier(generics: Generics, index: uint32): borrow<Supplier, generics> {
        const requirements: borrow<Requirements> = generics.asked.requirements;
        const origin = this.origin;
        if (origin === null) {
            return generics.handedOn(this.order.at(index));
        }
        if (is<TypeOrigin>(origin)) {
            return rowAt(requirements.type(origin.own, origin.subject), index);
        }
        if (is<CallOrigin>(origin)) {
            return rowAt(requirements.supply(origin.body, origin.need, origin.site), index);
        }
        return rowAt(requirements.instance(origin), index);
    }
}

// One application: the types for the parameters and the suppliers for the requirements, both in one scope.
export class Use {
    readonly types: Arguments;
    // Where the types and the requirements of the caller are read.
    readonly scope: uint32;
    // A function that is called with closed types has those of its class apart.
    private given: Given[];

    constructor(types: owned<Arguments>, scope: uint32) {
        this.types = move(types);
        this.scope = scope;
        this.given = [];
    }

    give(this: mut<Use>, order: owned<IdList<Requirement>>, origin: Origin): void {
        this.given.push(new Given(move(order), origin));
    }

    supplier(generics: Generics, id: RequirementId): borrow<Supplier, generics> {
        for (const given of this.given) {
            for (let i: uint32 = 0; i < given.order.count(); i += 1) {
                if (given.order.at(i).position === id.position) {
                    return given.supplier(generics, i);
                }
            }
        }
        throw new Error("An application without a supplier for a requirement");
    }

    // The requirement that gives the type of a field which C# cannot write.
    field(requirements: Requirements, term: TypeId): RequirementId | null {
        for (const given of this.given) {
            for (let i: uint32 = 0; i < given.order.count(); i += 1) {
                const id = given.order.at(i);
                const row: borrow<Requirement> = requirements.at(id);
                if (is<Shape>(requirements.need(row.need).fact) && sameSubject(row.subject, term)) {
                    return id;
                }
            }
        }
        return null;
    }
}

// A definition that is written: a class or the alias of a record or union, and for a function also its own head.
export class Root {
    // Null for a function without parameters.
    readonly own: DeclarationId | null;
    // The heads of the class around it and of the function itself, by their number.
    readonly outer: uint32 | null;
    readonly inner: uint32 | null;
    // The name of the type that answers, in an interface: TSelf.
    readonly self: string;
    // A method can name the parameters of its class itself: `this: Box<U>`.
    aliases: Arguments;
    // The parameters of a class of .NET, which has no head.
    native: NativeParameter[];

    constructor(own: DeclarationId | null, outer: uint32 | null, inner: uint32 | null, self: string) {
        this.own = own;
        this.outer = outer;
        this.inner = inner;
        this.self = self;
        this.aliases = new Arguments();
        this.native = [];
    }
}

// Where shared looks for the suppliers of a type that is written in a scope.
export class Place implements ImplicitlyCopyable {
    readonly own: DeclarationId | null;
    readonly subject: Subject;
    readonly scope: uint32;

    constructor(own: DeclarationId | null, subject: Subject, scope: uint32) {
        this.own = own;
        this.subject = subject;
        this.scope = scope;
    }
}

class Scoped implements ImplicitlyCopyable {
    readonly outer: uint32;
    readonly self: Written | null;

    constructor(outer: uint32, self: Written | null) {
        this.outer = outer;
        this.self = self;
    }
}

// An entered application, or a term of shared whose parameters stand for terms of another definition.
// F<T> with the arguments of a call.
class Mapping implements ImplicitlyCopyable {
    readonly id: Id<Remapped>;
    readonly term: TypeId;

    constructor(id: Id<Remapped>, term: TypeId) {
        this.id = id;
        this.term = term;
    }
}

class Entered {
    // Null for a record or union that only a function writes.
    readonly own: DeclarationId | null;
    readonly use: Use | null;
    readonly map: Mapping | null;
    readonly mapped: Arguments;
    // The scope of the mapped terms.
    readonly outer: uint32;
    // The type that answers an interface.
    readonly self: Written | null;

    constructor(
        own: DeclarationId | null,
        use: owned<Use | null>,
        map: Mapping | null,
        mapped: owned<Arguments>,
        place: Scoped,
    ) {
        this.own = own;
        this.use = move(use);
        this.map = map;
        this.mapped = move(mapped);
        this.outer = place.outer;
        this.self = place.self;
    }
}

export class Scopes {
    private readonly root: Root | null;
    private rows: Entered[];
    // By the type and the scope of an application: its own scope.
    private applications: PairIndex;
    // By the expression of a call: the scope of the function that it names.
    private calls: Map<uint32, uint32>;

    constructor(root: owned<Root | null>) {
        this.root = move(root);
        this.rows = [];
        this.applications = new PairIndex();
        this.calls = new Map<uint32, uint32>();
    }

    called(call: uint32): uint32 | null {
        return this.calls.get(call);
    }

    call(this: mut<Scopes>, call: uint32, scope: uint32): uint32 {
        this.calls.set(call, scope);
        return scope;
    }

    // The scope of the fields and alternatives of a type. Equal applications share one.
    known(application: Written): uint32 | null {
        return this.applications.lookup(application.type.position, application.scope);
    }

    // An application of `own`: a type, or a call if there is none.
    enter(this: mut<Scopes>, own: DeclarationId | null, application: Written | null, use: owned<Use>): uint32 {
        this.rows.push(new Entered(own, move(use), null, new Arguments(), new Scoped(0, null)));
        const scope = this.rows.len();
        if (application !== null) {
            this.applications.insert(application.type.position, application.scope, scope);
        }
        return scope;
    }

    // The members of an interface as one type answers them.
    answer(this: mut<Scopes>, contract: DeclarationId, use: owned<Use>, self: Written): uint32 {
        this.rows.push(new Entered(contract, move(use), null, new Arguments(), new Scoped(0, self)));
        return this.rows.len();
    }

    // A term that shared built by substitution. Its own parameters stand for terms of the definition in `scope`.
    map(this: mut<Scopes>, id: Id<Remapped>, row: Remapped, formals: IdList<TypeRow>, scope: uint32): uint32 {
        for (let i: uint32 = 0; i < this.rows.len(); i += 1) {
            const old = this.rows[i].map;
            if (old !== null && old.id.position === id.position && this.rows[i].outer === scope) {
                return i + 1;
            }
        }
        let mapped = new Arguments();
        for (let i: uint32 = 0; i < formals.count(); i += 1) {
            const actual = rowAt(row.arguments, i);
            if (is<Id<Remapped>>(actual)) {
                throw new Error("A substituted term inside a substituted term");
            }
            mapped.add(formals.at(i), new Written(actual, scope));
        }
        const source = new Mapping(id, row.term);
        this.rows.push(new Entered(this.own(scope), null, source, move(mapped), new Scoped(scope, null)));
        return this.rows.len();
    }

    use(scope: uint32): borrow<Use, this> {
        const use: borrow<Use | null> = this.rows[scope - 1].use;
        if (use === null) {
            throw new Error("Expected the scope of an application");
        }
        return use;
    }

    private own(scope: uint32): DeclarationId | null {
        if (scope !== 0) {
            return this.rows[scope - 1].own;
        }
        const root: borrow<Root | null> = this.root;
        if (root === null) {
            throw new Error("No definition is written here");
        }
        return root.own;
    }

    place(program: Program, terms: Terms, written: Written): Place {
        const map = written.scope === 0 ? null : this.rows[written.scope - 1].map;
        if (map === null) {
            return new Place(this.own(written.scope), written.type, written.scope);
        }
        const row: borrow<Entered> = this.rows[written.scope - 1];
        return new Place(row.own, terms.find(program, written.type, map.id), row.outer);
    }

    // What a parameter stands for where its declaration is applied. Null for a parameter of the written definition and for
    // any other term.
    actual(program: Program, written: Written): Written | null {
        const shape = program.types.at(written.type).shape;
        // base(K) has the C# type of K: a Month is an int.
        if (is<BaseProjection>(shape)) {
            return new Written(shape.subject, written.scope);
        }
        if (!is<Variable | SelfType>(shape)) {
            return null;
        }
        if (written.scope === 0) {
            const root: borrow<Root | null> = this.root;
            return root === null ? null : root.aliases.of(written.type);
        }
        const row: borrow<Entered> = this.rows[written.scope - 1];
        if (is<SelfType>(shape)) {
            return row.self;
        }
        const use: borrow<Use | null> = row.use;
        const actual = use === null ? row.mapped.of(written.type) : use.types.of(written.type);
        if (actual === null) {
            throw new Error("A parameter outside its declaration");
        }
        return actual;
    }

    // The same value as the definition that is written names it.
    resolved(program: Program, written: Written): Written {
        let value = written;
        for (;;) {
            const next = this.actual(program, value);
            if (next === null) {
                return value;
            }
            value = next;
        }
    }

    // Whether two terms are one type, whatever scopes they are written in.
    equal(program: Program, left: Written, right: Written): boolean {
        const first = this.resolved(program, left);
        const second = this.resolved(program, right);
        if (first.type.same(second.type) && (first.scope === second.scope || !first.open(program))) {
            return true;
        }
        if (!first.open(program) && !second.open(program)) {
            return false;
        }
        const types: borrow<Types> = program.types;
        const a = types.at(first.type).shape;
        const b = types.at(second.type).shape;
        if (
            is<Variable | SelfType>(a) ||
            is<Variable | SelfType>(b) ||
            !types.kind(first.type).same(types.kind(second.type))
        ) {
            return false;
        }
        if (is<ClassType>(a) && (!is<ClassType>(b) || !a.declaration.same(b.declaration))) {
            return false;
        }
        const union = types.kind(first.type).same(kindUnion);
        const count = union ? types.memberCount(first.type) : types.argumentCount(first.type);
        if (count === 0 || count !== (union ? types.memberCount(second.type) : types.argumentCount(second.type))) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const one = union ? types.member(first.type, i) : types.argument(first.type, i);
            const other = union ? types.member(second.type, i) : types.argument(second.type, i);
            if (!this.equal(program, first.part(one), second.part(other))) {
                return false;
            }
        }
        return true;
    }

    // The parameter of the written definition that stands for a term. Null for any other term.
    parameter(program: Program, heads: Heads, written: Written): NativeParameter | null {
        const root: borrow<Root | null> = this.root;
        if (root === null) {
            return null;
        }
        if (written.scope !== 0) {
            const map = this.rows[written.scope - 1].map;
            return map === null || this.rows[written.scope - 1].outer !== 0 || !map.term.same(written.type)
                ? null
                : this.held(heads, root, map.id, written.type);
        }
        if (is<SelfType>(program.types.at(written.type).shape)) {
            return new NativeParameter(root.self, "", written.type, false);
        }
        for (const row of root.native) {
            if (row.term.same(written.type)) {
                return row;
            }
        }
        return this.held(heads, root, written.type, written.type);
    }

    private held(heads: Heads, root: Root, subject: Subject, term: TypeId): NativeParameter | null {
        const inner = root.inner;
        const own = inner === null ? null : heads.at(inner).native(subject, term);
        const outer = root.outer;
        return own ?? (outer === null ? null : heads.at(outer).native(subject, term));
    }

    // The policy of a composed type that the head of the written definition has, such as that of Word<T>.
    policy(heads: Heads, written: Written): string {
        const root: borrow<Root | null> = this.root;
        if (root === null || written.scope !== 0) {
            return "";
        }
        const inner = root.inner;
        const own: borrow<HeadParameter | null> =
            inner === null ? null : heads.at(inner).serving(written.type, headStorage);
        if (own !== null) {
            return own.name;
        }
        const outer = root.outer;
        const row: borrow<HeadParameter | null> =
            outer === null ? null : heads.at(outer).serving(written.type, headStorage);
        return row === null ? "" : row.name;
    }

    // The parameter of the written definition that holds what its caller gave.
    answering(heads: Heads, requirement: RequirementId): borrow<HeadParameter | null, heads> {
        const root: borrow<Root | null> = this.root;
        if (root === null) {
            return null;
        }
        const inner = root.inner;
        const own: borrow<HeadParameter | null> = inner === null ? null : heads.at(inner).answering(requirement);
        if (own !== null) {
            return own;
        }
        const outer = root.outer;
        return outer === null ? null : heads.at(outer).answering(requirement);
    }
}

// The V of `V | null`.
export function payloadOf(program: Program, written: Written): Written | null {
    const payload = optionalPayload(program, written.type);
    return payload === null ? null : written.part(payload);
}
