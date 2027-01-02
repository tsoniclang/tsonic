import { replace } from "lang:storage";
import { payloadOf } from "./spelling.js";
import { carrierUnsafeCell } from "@types/rows/carrier";
import { argumentOf, boundArgument, BoundArgument, openArguments, type OpenCall } from "./contracts.js";
import { Caller } from "./required.js";
import { type Routines } from "./routines.js";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceKey, RequirementKey } from "@core/storage/key";
import type { ImplicitlyCopyable } from "@platform/core";
import { Compare, type ExpressionKind } from "@core/bodies/expressions";
import { type ExpressionRef, type BindingRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { optionalPayload } from "@program/types/type-contents";
import { Host, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import { EndRange, EndValue } from "@program/targets/control/cleanup";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Definitions } from "@program/targets/definitions";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject, type Subject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { kindArray, kindList, kindUnion, produces } from "@types/domains/domains";
import { Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { type Argument, argumentsOf, formKey, generic, openArm, openField } from "../application.js";
import type { AppliedPolicies } from "./applied.js";
import { fieldRun, ownStruct, applied } from "../class.js";
import { Written } from "../scopes.js";

// One parameter of a declaration.
class Place implements ImplicitlyCopyable {
    readonly declaration: uint32;
    readonly position: uint32;

    constructor(declaration: uint32, position: uint32) {
        this.declaration = declaration;
        this.position = position;
    }
}

// One call through a bound: what it asks, the function that answers here and the member of the policy.
class Asked implements ImplicitlyCopyable {
    readonly key: RequirementKey;
    readonly target: Id<InstanceKey>;
    readonly member: uint32;
    // Whether the interface of the member has parameters.
    readonly open: boolean;

    constructor(key: RequirementKey, target: Id<InstanceKey>, member: uint32, open: boolean) {
        this.key = key;
        this.target = target;
        this.member = member;
        this.open = open;
    }
}

function boundOf(program: Program, subject: Subject | null, type: TypeId): BoundArgument {
    const row = boundArgument(program, subject, type);
    if (row === null) {
        throw new Error("A bound with a composed argument");
    }
    return row;
}

// The signature that a call through a bound names, and one function that answers.
class Signature {
    readonly open: TypeId;
    readonly answer: borrow<SelectedBody, answer>;

    constructor(open: TypeId, answer: SelectedBody) {
        this.open = open;
        this.answer = answer;
    }
}

// What the signature of a member needs of the parameters of its interface.
class Header {
    needs: Set<uint32>;
    // By parameter and member.
    asked: PairIndex;
    // By parameter and member: the arguments of the bound, if that member has parameters too.
    bound: PairIndex;
    readonly variables: TypeId[];

    constructor(variables: owned<TypeId[]>) {
        this.needs = new Set<uint32>();
        this.asked = new PairIndex();
        this.bound = new PairIndex();
        this.variables = move(variables);
    }
}

// Which parameters of a declaration have a policy: Map<K, V, KItems, VItems>. A parameter has one if a field stores its
// value, if a written body ends, copies or compares it, or if it goes to a declaration that has one at that position.
export class Policies {
    // By declaration and position: the number of the parameter.
    private rows: PairIndex;
    // By the number of the parameter and the member.
    private asked: PairIndex;
    // By closed type and the member.
    private supplied: PairIndex;
    // Every member that a body uses: zero for the equality, or the first application of a chosen function plus one.
    members: uint32[];
    // By the number of the parameter and the member: the arguments of the bound, if its interface has parameters.
    private bound: PairIndex;
    // By closed type and the member: the same arguments for the one policy of the type.
    private given: PairIndex;
    // By class and the member: what the one policy of a generic class has.
    private applied: PairIndex;
    private tuples: BoundArgument[][];
    // By member, in the order of `members`.
    private headers: Header[];
    private header: Header | null;

    constructor(program: Program, selected: Selection, source: Definitions, routines: Routines) {
        this.rows = new PairIndex();
        this.asked = new PairIndex();
        this.supplied = new PairIndex();
        this.members = [];
        this.bound = new PairIndex();
        this.given = new PairIndex();
        this.applied = new PairIndex();
        this.tuples = [];
        this.headers = [];
        this.header = null;
        // A parameter can reach its storage through another declaration, so repeat until nothing is new.
        let last: uint32 = 0xffff_ffff;
        while (this.rows.count() + this.asked.count() !== last) {
            last = this.rows.count() + this.asked.count();
            for (let i: uint32 = 0; i < program.types.count(); i += 1) {
                const type = new Id<TypeRow>(i);
                if (program.types.open(type)) {
                    continue;
                }
                if (ownStruct(program, type)) {
                    this.fields(program, source, type);
                } else if (program.types.kind(type).same(kindUnion) && optionalPayload(program, type) === null) {
                    this.arms(program, source, type);
                }
            }
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                if (selected.facts.index.body(i)) {
                    this.body(program, selected, source, routines, new Id<InstanceKey>(i));
                }
            }
        }
        this.supply(program, selected, source, routines.policies());
        for (let i: uint32 = 0; i < this.members.len(); i += 1) {
            const member = this.members[i];
            const call: borrow<OpenCall | null> = member === 0 ? null : routines.openCall(member);
            let variables: TypeId[] = [];
            if (call !== null) {
                for (const type of call.variables) {
                    variables.push(type);
                }
            }
            this.header = new Header(move(variables));
            const sample = member === 0 ? null : routines.sample(member);
            if (call !== null && sample !== null) {
                this.signature(
                    program,
                    source,
                    null,
                    new Signature(call.signature, selected.body(sample.position, new Host())),
                );
            }
            this.headers.push(replace(this.header, null) ?? new Header([]));
        }
    }

    // Whether the signature of this member needs the policy of a parameter of its interface.
    needs(member: uint32, variable: uint32): boolean {
        const header: borrow<Header> = this.headers[this.place(member)];
        return header.needs.contains(header.variables[variable].position);
    }

    // What that signature asks of the policy.
    needed(member: uint32, variable: uint32): uint32[] {
        const header: borrow<Header> = this.headers[this.place(member)];
        let result: uint32[] = [];
        for (const row of this.members) {
            if (header.asked.lookup(header.variables[variable].position, row) !== null) {
                result.push(row);
            }
        }
        return move(result);
    }

    // The arguments of such a bound.
    neededWith(member: uint32, variable: uint32, asked: uint32): borrow<BoundArgument[] | null, this> {
        const header: borrow<Header> = this.headers[this.place(member)];
        const at = header.bound.lookup(header.variables[variable].position, asked);
        return at === null ? null : this.tuples[at];
    }

    private place(member: uint32): uint32 {
        for (let i: uint32 = 0; i < this.members.len(); i += 1) {
            if (this.members[i] === member) {
                return i;
            }
        }
        throw new Error("Missing a policy member");
    }

    // The arguments that this parameter gives to the interface of a member. Null if the interface has none.
    passed(declaration: uint32, position: uint32, member: uint32): borrow<BoundArgument[] | null, this> {
        const row = this.rows.lookup(declaration, position);
        const at = row === null ? null : this.bound.lookup(row, member);
        return at === null ? null : this.tuples[at];
    }

    // The same for the policy of a closed type.
    supplies(type: uint32, member: uint32): borrow<BoundArgument[] | null, this> {
        const at = this.given.lookup(type, member);
        return at === null ? null : this.tuples[at];
    }

    has(declaration: uint32, position: uint32): boolean {
        return this.rows.lookup(declaration, position) !== null;
    }

    // The members that a parameter asks of its policy.
    bounds(declaration: uint32, position: uint32): uint32[] {
        const row = this.rows.lookup(declaration, position);
        let result: uint32[] = [];
        for (const member of this.members) {
            if (row !== null && this.asked.lookup(row, member) !== null) {
                result.push(member);
            }
        }
        return move(result);
    }

    // The members that the one policy of a closed type has beside copy and end.
    extra(type: uint32): uint32[] {
        let result: uint32[] = [];
        for (const member of this.members) {
            if (this.supplied.lookup(type, member) !== null) {
                result.push(member);
            }
        }
        return move(result);
    }

    // A closed type has every member that one of its parameters asks for.
    private supply(
        this: mut<Policies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        policies: AppliedPolicies,
    ): void {
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const use = argumentsOf(program, source, new Written(null, type, 0));
            for (const argument of use) {
                for (const member of this.bounds(argument.declaration, argument.position)) {
                    const actual = argument.actual.type.position;
                    if (this.applies(program, source, policies, argument.actual.type, member)) {
                        continue;
                    }
                    this.supplied.insert(actual, member, 1);
                    const rows = this.ofType(program, null, use, argument, member);
                    if (rows !== null) {
                        this.give(actual, member, move(rows));
                    }
                }
            }
        }
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const declaration = program.generic(id);
            if (declaration === null || !selected.facts.index.body(i)) {
                continue;
            }
            const subject = routineSubject(program, selected, id);
            for (let j = subject.offset; j < subject.count; j += 1) {
                const at = j - subject.offset;
                for (const member of this.bounds(declaration.position, at)) {
                    const actual = subject.actual(program, j).position;
                    if (this.applies(program, source, policies, subject.actual(program, j), member)) {
                        continue;
                    }
                    this.supplied.insert(actual, member, 1);
                    const rows = this.ofInstance(program, subject, new Place(declaration.position, at), member);
                    if (rows !== null) {
                        this.give(actual, member, move(rows));
                    }
                }
            }
        }
    }

    // The policy of a generic class has the member for all applications.
    private applies(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        policies: AppliedPolicies,
        type: TypeId,
        member: uint32,
    ): boolean {
        const form = generic(program, source, type) ? formKey(program, source, type) : null;
        if (form === null || member === 0 || !policies.has(form)) {
            return false;
        }
        this.applied.insert(form, member, 1);
        return true;
    }

    // The members of that policy, and none for any other class.
    shared(form: uint32): uint32[] {
        let result: uint32[] = [];
        for (const member of this.members) {
            if (this.applied.lookup(form, member) !== null) {
                result.push(member);
            }
        }
        return move(result);
    }

    private fields(this: mut<Policies>, program: Program, source: Definitions, type: TypeId): void {
        const fields = fieldRun(program, type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const declared = openField(program, source, type, i);
            const field = program.field(program.at(fields, i));
            const written = new Written(declared, field.type, 0);
            if (field.content.owned()) {
                this.stores(program, source, null, written);
            } else {
                this.names(program, source, null, written);
            }
        }
    }

    private arms(this: mut<Policies>, program: Program, source: Definitions, type: TypeId): void {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const arm = program.types.member(type, i);
            this.stores(program, source, null, new Written(openArm(program, source, type, arm), arm, 0));
        }
    }

    private body(
        this: mut<Policies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        routines: Routines,
        id: Id<InstanceKey>,
    ): void {
        const subject = routineSubject(program, selected, id);
        // A closed body names closed types, whose policies need no parameter.
        if (subject.count === 0 || !routines.open(id.position)) {
            return;
        }
        const body = selected.body(id.position, new Host());
        const caller = new Caller(id, subject, body);
        this.names(program, source, subject, new Written(source.result(id), body.signature.result.type, 0));
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const row = rowAt(body.bindings, i);
            this.names(program, source, subject, new Written(row.declared, row.type, 0));
        }
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            if (body.expression(ref).reachable) {
                this.names(program, source, subject, this.expression(source, caller, ref));
            }
        }
        this.operations(program, source, caller);
        this.calls(program, selected, source, caller);
        this.choices(program, selected, source, routines, caller);
    }

    private expression(source: Definitions, caller: Caller, ref: ExpressionRef): Written {
        return new Written(source.expression(caller.id, ref), caller.body.expression(ref).type, 0);
    }

    // The values that the body itself ends, copies or compares.
    private operations(this: mut<Policies>, program: Program, source: Definitions, caller: Caller): void {
        const subject = caller.subject;
        const sites = source.operations(caller.id);
        for (let i: uint32 = 0; i < rowCount(sites.ends); i += 1) {
            const end = rowAt(sites.ends, i);
            let root: BindingRef | null = null;
            if (is<EndValue>(end)) {
                const start = end.value.root;
                root = is<BindingRef>(start) ? start : null;
            } else if (is<EndRange>(end)) {
                root = end.source;
            }
            if (root !== null) {
                const row = caller.body.binding(root);
                this.stores(program, source, subject, new Written(row.declared, row.type, 0));
            }
        }
        for (let i: uint32 = 0; i < rowCount(sites.copies); i += 1) {
            this.stores(program, source, subject, this.expression(source, caller, rowAt(sites.copies, i)));
        }
    }

    // The comparisons, the chosen functions and the functions of an interface in a body with parameters.
    private choices(
        this: mut<Policies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        routines: Routines,
        caller: Caller,
    ): void {
        const id = caller.id;
        const subject = caller.subject;
        const body: borrow<SelectedBody> = caller.body;
        const sites = source.operations(id);
        for (let i: uint32 = 0; i < rowCount(sites.comparisons); i += 1) {
            const left = compared(body, rowAt(sites.comparisons, i));
            const declared = left === null ? null : source.expression(id, left);
            if (declared !== null) {
                this.member(program, subject, declared, 0, null);
            }
        }
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const key = body.expression(ref).reachable ? routines.requirement(program, source, id, ref) : null;
            const target = key === null ? null : instanceTarget(body.expression(ref).kind);
            if (key !== null && target !== null) {
                const member = routines.member(program, key);
                const asked = new Asked(key, target, member, routines.openCall(member) !== null);
                this.requirement(program, selected, source, caller, asked);
            }
        }
        for (let i: uint32 = 0; i < rowCount(sites.calls); i += 1) {
            const ref = rowAt(sites.calls, i);
            const target = instanceTarget(body.expression(ref).kind);
            const key = target === null ? null : source.call(id, ref);
            const first = target === null ? null : routines.chosen(target);
            if (key !== null && first !== null) {
                this.member(program, subject, program.types.argument(key.actuals, 0), first.position + 1, null);
            }
        }
    }

    private member(
        this: mut<Policies>,
        program: Program,
        subject: Subject | null,
        type: TypeId,
        member: uint32,
        bound: owned<BoundArgument[] | null>,
    ): void {
        const shape = program.types.at(type).shape;
        if (!is<Variable>(shape)) {
            // Union<Q> has the policy of its class, which every closed application asks for too.
            return;
        }
        const row = this.demand(program, subject, type, shape);
        const next = this.tuples.len();
        let header: mut<Header | null> = this.header;
        if (header !== null) {
            header.asked.insert(type.position, member, 1);
            if (bound !== null && header.bound.insert(type.position, member, next) === null) {
                this.tuples.push(move(bound));
            }
        } else if (row !== null) {
            this.ask(row, member);
            if (bound !== null && this.bound.insert(row, member, next) === null) {
                this.tuples.push(move(bound));
            }
        }
    }

    // A call through a bound. The caller needs the policies that the signature names.
    private requirement(
        this: mut<Policies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        caller: Caller,
        asked: Asked,
    ): void {
        const subject = caller.subject;
        if (!asked.open) {
            this.member(program, subject, asked.key.owner, asked.member, null);
            return;
        }
        let rows: BoundArgument[] = [];
        for (const type of openArguments(program, asked.key)) {
            rows.push(boundOf(program, subject, type));
        }
        this.member(program, subject, asked.key.owner, asked.member, move(rows));
        const answer = selected.body(asked.target.position, new Host());
        this.signature(program, source, subject, new Signature(asked.key.signature, answer));
    }

    private signature(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        subject: Subject | null,
        call: Signature,
    ): void {
        const answer: borrow<SelectedBody> = call.answer;
        for (let i: uint32 = 0; i < rowCount(answer.signature.parameters); i += 1) {
            const closed = answer.binding(rowAt(answer.signature.parameters, i)).type;
            const open = program.types.parameterType(call.open, i);
            this.names(program, source, subject, new Written(open, closed, 0));
        }
        const open = program.types.resultType(call.open);
        this.names(program, source, subject, new Written(open, answer.signature.result.type, 0));
    }

    private give(this: mut<Policies>, type: uint32, member: uint32, rows: owned<BoundArgument[]>): void {
        if (this.given.insert(type, member, this.tuples.len()) === null) {
            this.tuples.push(move(rows));
        }
    }

    // What the arguments of a member are where its declaration is applied: Walk<Q, K> for a class.
    private ofType(
        program: Program,
        subject: Subject | null,
        use: Argument[],
        argument: Argument,
        member: uint32,
    ): BoundArgument[] | null {
        const rows = this.passed(argument.declaration, argument.position, member);
        if (rows === null) {
            return null;
        }
        let result: BoundArgument[] = [];
        for (const row of rows) {
            let type = row.closed;
            for (const other of use) {
                if (type === null && other.declaration === row.declaration && other.position === row.position) {
                    type = other.actual.declared ?? other.actual.type;
                }
            }
            if (type === null) {
                throw new Error("A bound that names a parameter of another declaration");
            }
            result.push(boundOf(program, subject, type));
        }
        return move(result);
    }

    // The same for the closed types of one application of a function.
    private ofInstance(program: Program, subject: Subject, place: Place, member: uint32): BoundArgument[] | null {
        const rows = this.passed(place.declaration, place.position, member);
        if (rows === null) {
            return null;
        }
        let result: BoundArgument[] = [];
        for (const row of rows) {
            const first = row.declaration === place.declaration ? subject.offset : 0;
            result.push(new BoundArgument(row.closed ?? subject.actual(program, first + row.position), 0, 0));
        }
        return move(result);
    }

    // The same for a call.
    private ofCall(
        program: Program,
        subject: Subject | null,
        key: InstanceKey,
        place: Place,
        member: uint32,
    ): BoundArgument[] | null {
        const rows = this.passed(place.declaration, place.position, member);
        if (rows === null) {
            return null;
        }
        let result: BoundArgument[] = [];
        for (const row of rows) {
            result.push(boundOf(program, subject, argumentOf(program, key, place.declaration, row)));
        }
        return move(result);
    }

    private ask(this: mut<Policies>, row: uint32, member: uint32): void {
        this.asked.insert(row, member, 1);
        for (const known of this.members) {
            if (known === member) {
                return;
            }
        }
        this.members.push(member);
    }

    private calls(
        this: mut<Policies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        caller: Caller,
    ): void {
        const id = caller.id;
        const subject = caller.subject;
        const body: borrow<SelectedBody> = caller.body;
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const key = target === null ? null : source.call(id, ref);
            if (target === null || key === null) {
                continue;
            }
            const closed = program.instance(target).application;
            const inner = key.owner;
            const owner = closed.owner;
            if (owner !== null) {
                this.names(program, source, subject, new Written(inner, owner, 0));
            }
            const callee = program.generic(target);
            const own = routineSubject(program, selected, target);
            for (let j: uint32 = own.offset; callee !== null && j < own.count; j += 1) {
                const at = j - own.offset;
                if (this.has(callee.position, at)) {
                    const actual = program.types.argument(key.actuals, at);
                    this.stores(program, source, subject, new Written(actual, program.at(closed.actuals, at), 0));
                    for (const member of this.bounds(callee.position, at)) {
                        const place = new Place(callee.position, at);
                        const rows = this.ofCall(program, subject, key, place, member);
                        this.member(program, subject, actual, member, move(rows));
                    }
                }
            }
        }
    }

    // A value of this type is stored, ended, copied or compared.
    private stores(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        subject: Subject | null,
        written: Written,
    ): void {
        const declared = written.declared;
        if (declared === null || !program.types.open(declared)) {
            return;
        }
        const shape = program.types.at(declared).shape;
        if (is<Variable>(shape)) {
            this.demand(program, subject, declared, shape);
            return;
        }
        const payload = payloadOf(program, written);
        if (payload !== null) {
            this.stores(program, source, subject, payload);
            return;
        }
        this.names(program, source, subject, written);
    }

    // The name of a type contains the policies of its elements: ListBlock<K, KItems>, Row<K, V, KItems>, Job<T, TItems>.
    private names(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        subject: Subject | null,
        written: Written,
    ): void {
        const declared = written.declared;
        if (declared === null || !program.types.open(declared) || is<Variable>(program.types.at(declared).shape)) {
            return;
        }
        const payload = payloadOf(program, written);
        if (payload !== null) {
            this.names(program, source, subject, payload);
            return;
        }
        const use = argumentsOf(program, source, written);
        if (use.len() !== 0) {
            for (const argument of use) {
                if (this.has(argument.declaration, argument.position)) {
                    this.stores(program, source, subject, argument.actual);
                    const open = argument.actual.declared;
                    for (const member of this.bounds(argument.declaration, argument.position)) {
                        if (open !== null) {
                            const rows = this.ofType(program, subject, use, argument, member);
                            this.member(program, subject, open, member, move(rows));
                        }
                    }
                } else {
                    this.names(program, source, subject, argument.actual);
                }
            }
            return;
        }
        if (!applied(program, declared)) {
            return;
        }
        const kind = program.types.kind(declared);
        if (kind.same(kindUnion) || !kind.same(program.types.kind(written.type))) {
            return;
        }
        const carrier = program.types.carrier(written.type);
        const cell = carrier !== null && carrierUnsafeCell.same(carrier.kind);
        const keeps = cell || kind.same(kindList) || kind.same(kindArray) || produces(kind);
        for (let i: uint32 = 0; i < program.types.argumentCount(declared); i += 1) {
            const open = program.types.argument(declared, i);
            const part = new Written(open, program.types.argument(written.type, i), 0);
            if (keeps && i === 0) {
                this.stores(program, source, subject, part);
            } else {
                this.names(program, source, subject, part);
            }
        }
    }

    // get<U>(this: Map<K, U>) names the parameter V of the class as U, so the class gets the policy.
    private demand(
        this: mut<Policies>,
        program: Program,
        subject: Subject | null,
        type: TypeId,
        shape: Variable,
    ): uint32 | null {
        if (shape.asked) {
            return null;
        }
        let header: mut<Header | null> = this.header;
        if (header !== null) {
            header.needs.insert(type.position);
            return null;
        }
        const owner = subject === null ? null : subject.owner;
        const position = subject === null ? null : subject.position(program, type);
        const next = this.rows.count();
        if (subject !== null && owner !== null && position !== null && position < subject.offset) {
            return this.rows.insert(program.types.nominalOwner(owner).position, position, next) ?? next;
        }
        return this.rows.insert(shape.declaration.position, shape.position, next) ?? next;
    }
}

function compared(body: SelectedBody, ref: ExpressionRef): ExpressionRef | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
    return is<Compare<Use>>(kind) ? kind.left.expression : null;
}
