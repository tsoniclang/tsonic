import type { Definitions } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import { Declared, Host, type Target, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import type { NativeCalls } from "./raising.js";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type ClosureKey, type ExternalKey, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type origins, type owned, type uint32 } from "@platform/core";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/publication/select";
import { boundReceiver } from "@source/external";
import type { DemandIndex } from "@program/rows/demand";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { DeliveryPart, type TypeContents } from "@program/types/type-contents";
import { kindSequence } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Boxes, placesOf } from "./box.js";
import { Bits } from "./constant.js";
import { Environments } from "./environment.js";
import { LoanForms, Loans } from "./loan.js";
import { Releasing } from "./release.js";
import { Fields } from "./generic/fields.js";
import { Generics } from "./generic/classes.js";
import { StructEnds } from "./generic/ends.js";
import { Closed, type Hook, Open } from "./generic/open.js";
import { Routines } from "./generic/routines.js";
import { MojoMembers } from "./generic/answers.js";
import { type Bound, boundsOf } from "./generic/bounds.js";
import { Contracts } from "./generic/contracts.js";
import { Terms } from "./generic/terms.js";
import { Members } from "@program/targets/needs/members";
import { type List, rowAt, rowCount } from "@platform/list";
import type { BodyId, ClosureId, InstanceId } from "@core/storage/key";
import { Changes } from "./changes.js";
import { tagged } from "./union.js";
import { Views } from "./view.js";

// Mojo must name the origins of loans in field types. Task[T] and AsyncSequence[T] spell T.
// A synchronous sequence is a generated nominal struct with only an address. The environment
// of a function value is a block of its own, so only the loans in its captures need an origin.
// An interface value can also point to a place of its caller.
class Parameters {
    reads: Uint32Vector;
    changes: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        const contents: borrow<TypeContents> = selection.facts.contents;
        const count = program.types.count();
        let reads = zeros(count);
        let changes = zeros(count);
        let fields = new Graph(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            if (contents.reads(type) || contents.interfaces(type)) {
                reads.replace(position, 1);
            }
            if (contents.changes(type)) {
                changes.replace(position, 1);
            }
            for (let cursor = contents.first(type); cursor !== 0; cursor = contents.next(cursor)) {
                const edge = contents.edge(cursor);
                const delivered = is<DeliveryPart>(edge.path) && !program.types.kind(type).same(kindSequence);
                if (edge.owned || edge.support || delivered) {
                    fields.connect(edge.type.position, position);
                }
            }
        }
        fields.spread(reads);
        fields.spread(changes);
        this.reads = move(reads);
        this.changes = move(changes);
    }
}

function returned(program: Program, bodies: BodyList, body: uint32): TypeId {
    if (body < bodies.instances) {
        return program.instance(new Id<InstanceKey>(body)).signature.result;
    }
    return program.closure(new Id<ClosureKey>(body - bodies.instances)).signature.result;
}

// Bits for a function type in the inputs of a foreign function.
const launchedInput: uint32 = 1;
const ownedInput: uint32 = 2;

// The function types that a foreign function invokes on a thread of its own or takes over.
function foreignInputs(program: Program, selection: Selection): Uint32Vector {
    let result = zeros(program.types.count());
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        if (!selection.facts.index.external(id)) {
            continue;
        }
        const row = program.external(id);
        for (let j: uint32 = 0; j < row.signature.inputs.count; j += 1) {
            const rule = row.rules.input(j);
            const executor = rule.executor;
            const grant = rule.bound;
            const scoped = grant !== null && grant.same(boundReceiver);
            const input = program.input(program.at(row.signature.inputs, j));
            const type = input.type.position;
            let uses = result.at(type);
            if (executor !== null ? executor.fresh : scoped) {
                uses = uses | launchedInput;
            }
            if (input.content.owned()) {
                uses = uses | ownedInput;
            }
            result.replace(type, uses);
        }
    }
    return move(result);
}

// What shared says about the declarations with parameters.
export class Templates {
    readonly source: borrow<Definitions, source>;
    readonly requirements: borrow<Requirements, requirements>;
    readonly written: borrow<WrittenDefinitions, written>;
    constructor(source: Definitions, requirements: Requirements, written: WrittenDefinitions) {
        this.source = source;
        this.requirements = requirements;
        this.written = written;
    }
}

export class LayoutOrder {
    readonly bodies: borrow<Uint32Vector, bodies>;
    readonly types: borrow<Uint32Vector, types>;
    constructor(bodies: Uint32Vector, types: Uint32Vector) {
        this.bodies = bodies;
        this.types = types;
    }
}

// How a program is represented in Mojo. It is computed once, before any body is emitted.
export class Layout {
    readonly selected: borrow<Selection, selection>;
    readonly source: borrow<Definitions, source>;
    readonly requirements: borrow<Requirements, requirements>;
    readonly generics: Generics;
    readonly fields: Fields;
    readonly routines: Routines;
    readonly terms: Terms;
    // The functions for all types, and the traits of own interfaces.
    readonly members: Members;
    readonly contracts: Contracts;
    // The origins for change in the heads of the structs.
    readonly changing: Changes;
    readonly forms: LoanForms;
    private readonly open: Open;
    // What the heads of the structs say about their ends.
    readonly ends: StructEnds;
    readonly demand: borrow<DemandIndex, selection>;
    readonly bodies: borrow<BodyList, selection>;
    readonly contents: borrow<TypeContents, selection>;
    readonly outside: borrow<Outside, selection>;
    readonly boxes: Boxes;
    readonly places: Graph;
    readonly environments: origins<Environments, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly loans: Loans;
    readonly bits: Bits;
    readonly views: Views;

    readonly native: NativeCalls;
    private readonly foreign: Uint32Vector;

    constructor(
        program: Program,
        selection: Selection,
        externals: owned<NativeCalls>,
        order: LayoutOrder,
        templates: Templates,
    ) {
        this.selected = selection;
        const source: borrow<Definitions> = templates.source;
        const requirements: borrow<Requirements> = templates.requirements;
        const generics = new Generics(program, source);
        const fields = new Fields(program, source, generics);
        const bodies: borrow<BodyList> = selection.facts.bodies;
        let environments = new Environments(selection);
        const places = placesOf(program.types.count(), selection.facts.contents);
        this.demand = selection.facts.index;
        this.contents = selection.facts.contents;
        this.outside = selection.facts.outside;
        const parameters = new Parameters(program, selection);
        const boxes = new Boxes(program, generics, fields);
        const bits = new Bits(program, selection, places, boxes, order.types);
        this.boxes = move(boxes);
        const releasing = new Releasing(program, selection);
        const closed = new Closed(move(parameters.reads), move(parameters.changes), releasing, selection);
        const terms = new Terms(program, generics, requirements);
        const open = new Open(program, generics, fields, requirements, terms, closed);
        const members = new Members(program, requirements, new MojoMembers(program, requirements));
        this.contracts = new Contracts(program, members);
        this.members = move(members);
        this.forms = new LoanForms(program, generics);
        const routines = new Routines(program, selection, requirements, templates.written);
        for (let i: uint32 = 0; i < order.bodies.count(); i += 1) {
            const number = order.bodies.at(i);
            if (number >= bodies.instances && routines.first(number) === number) {
                const key = new Id<ClosureKey>(number - bodies.instances);
                environments.capture(program, key, routines.body(number), open, releasing);
            }
        }
        this.routines = move(routines);
        this.ends = new StructEnds(program, generics, fields, open, releasing);
        this.open = move(open);
        this.loans = new Loans(program, order.types, places);
        this.places = move(places);
        const views = new Views(program, selection);
        this.changing = new Changes(program, generics, fields, terms, views, selection.facts.contents);
        this.views = move(views);
        this.terms = move(terms);
        this.native = move(externals);
        this.bits = move(bits);
        this.source = source;
        this.requirements = requirements;
        this.fields = move(fields);
        this.generics = move(generics);
        this.releasing = move(releasing);
        this.environments = move(environments);
        this.bodies = selection.facts.bodies;
        this.foreign = foreignInputs(program, selection);
    }

    // Whether a thread of its own invokes values of the function type. Its
    // jobs have no caller, but another value of the type can need one.
    launched(type: TypeId): boolean {
        return (this.foreign.at(type.position) & launchedInput) !== 0 && this.valueLooped(type);
    }

    // The written body behind a call, by its number.
    directBody(call: Invocation): uint32 | null {
        if (!is<Host>(call.domain)) {
            return null;
        }
        const target: borrow<Target> = call.target;
        const id = this.called(target);
        if (id !== null) {
            return id.position;
        }
        return is<Id<ClosureKey>>(target) ? this.routines.first(this.bodies.closure(target)) : null;
    }

    // The function behind a call, also where a body with parameters names it by its declaration: find<K>. Every function has
    // the name, the inputs and the result of its first application. Null for an arrow, a bound member and a native function.
    called(target: Target): InstanceId | null {
        if (is<Id<InstanceKey>>(target)) {
            return new Id<InstanceKey>(this.routines.first(target.position));
        }
        const key = is<Declared>(target) ? target.key : null;
        return is<InstanceKey>(key) && !key.made()
            ? new Id<InstanceKey>(this.routines.written(key.declaration()))
            : null;
    }

    // Whether the module of the shared types has traits, functions for all types or aliases.
    shared(): boolean {
        return this.contracts.count() + this.members.count() + this.terms.count() !== 0;
    }

    // The body that is written under this number: with the parameters of its declaration, except for a device.
    body(number: uint32): borrow<SelectedBody, this> {
        return number < this.bodies.count ? this.routines.body(number) : this.selected.body(number, new Host());
    }

    // Whether the struct of the type has an origin of its own for a loan. The arguments of a struct bring theirs.
    ownReads(program: Program, type: TypeId): boolean {
        return this.heads(program, type, false);
    }
    ownChanges(program: Program, type: TypeId): boolean {
        return this.heads(program, type, true);
    }

    private heads(program: Program, type: TypeId, change: boolean): boolean {
        if (!this.generics.applied(type)) {
            return change ? this.changes(type) : this.reads(type);
        }
        if (tagged(program, type)) {
            const pattern = this.generics.pattern(type);
            for (let i: uint32 = 0; i < program.types.memberCount(pattern); i += 1) {
                const arm = program.types.member(pattern, i);
                if (change ? this.changes(arm) : this.reads(arm)) {
                    return true;
                }
            }
            return false;
        }
        for (let i: uint32 = 0; i < this.fields.count(type); i += 1) {
            const content = this.fields.at(type, i).content;
            const inside = this.fields.declared(type, i);
            if (change ? content.mutable() || this.changes(inside) : content.read() || this.reads(inside)) {
                return true;
            }
        }
        return false;
    }

    // Whether a foreign function takes over a value of the function type. Its adapter ends the value.
    handed(type: TypeId): boolean {
        return (this.foreign.at(type.position) & ownedInput) !== 0;
    }

    // The arrow whose body stands for this one.
    firstArrow(id: ClosureId): ClosureId {
        const first = this.routines.first(this.bodies.instances + id.position);
        return new Id<ClosureKey>(first - this.bodies.instances);
    }

    bounds(program: Program, parameter: TypeId): List<Bound> {
        return boundsOf(program, this.contracts, parameter);
    }

    functionObject(type: TypeId): boolean {
        return this.environments.functionObject(type, this.outside);
    }
    reads(type: TypeId): boolean {
        return this.open.reads(type);
    }
    changes(type: TypeId): boolean {
        return this.open.changes(type);
    }

    // Whether Mojo may not end the value by itself, whether its end can fail, and whether it can use the executor.
    requiresPlan(type: TypeId): boolean {
        return this.open.requiresPlan(type);
    }
    throws(type: TypeId): boolean {
        return this.open.throws(type);
    }
    releaseLooped(type: TypeId): boolean {
        return this.open.executor(type);
    }

    copyable(program: Program, type: TypeId): boolean {
        return program.implicit(type) || this.bits.has(type);
    }

    // Neither copying the words nor ending the union calls an operation for these values.
    bitsOnly(type: TypeId): boolean {
        return this.bits.whole(type) && !this.releasing.has(type);
    }

    // All bodies for which one is written, by its number. A body of a device has no others.
    applications(body: uint32): Uint32Vector {
        let result = new Uint32Vector(0xffff_ffff);
        if (body >= this.bodies.count) {
            result.append(body);
            return move(result);
        }
        const members = this.requirements.groups().members(this.routines.identity(this.routines.first(body)));
        for (let i: uint32 = 0; i < rowCount(members); i += 1) {
            const id = rowAt<BodyId>(members, i);
            result.append(is<Id<InstanceKey>>(id) ? this.bodies.instance(id) : this.bodies.closure(id));
        }
        return move(result);
    }

    // What a call of the body gives.
    result(program: Program, body: uint32): TypeId {
        return returned(program, this.bodies, body);
    }

    looped(body: uint32): boolean {
        return this.selected.facts.needsExecutor(body);
    }
    valueLooped(type: TypeId): boolean {
        return this.selected.facts.needsExecutorValue(type);
    }
    requirementLooped(program: Program, type: TypeId, position: uint32): boolean {
        return this.selected.facts.needsExecutorRequirement(program.requirementAt(type, position));
    }

    // The hook that the struct of a type runs first.
    hook(type: TypeId): Hook {
        return this.open.hook(this.generics, type);
    }

    // Whether the end of a value can go to any depth. Only its argument says it for a type with parameters.
    deepens(program: Program, type: TypeId): boolean {
        return program.types.open(type) ? this.requiresPlan(type) : this.releasing.deep(type);
    }

    // Whether the end of the value does something, also where Mojo does it.
    ended(type: TypeId): boolean {
        return this.open.requiresPlan(type) || this.releasing.has(type);
    }
}
