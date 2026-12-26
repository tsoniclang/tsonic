import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, Error, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { ExternalRules, RulesId } from "../../source/external.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { ResultMode } from "../../types/rows/origins.js";
import type { ClassRule } from "./categories.js";
import type { ReturnSource } from "./results.js";
import { type ParameterList, type PassingMode, type TypeId, TypeRow } from "../../types/rows/type-rows.js";

export class CallableHeader implements ImplicitlyCopyable {
    readonly signature: TypeId;
    readonly receiver: PassingMode | null;
    readonly bodyResult: TypeId;
    // The contract of a function without a body.
    readonly external: RulesId | null;
    // `async` and `*` before the function.
    readonly suspension: FunctionModifier | null;

    constructor(signature: TypeId, receiver: PassingMode | null, bodyResult: TypeId, external: RulesId | null,
        suspension: FunctionModifier | null) {
        this.signature = signature;
        this.receiver = receiver;
        this.bodyResult = bodyResult;
        this.external = external;
        this.suspension = suspension;
    }
}

// The header of a function whose result comes from its body. It has no type before that.
export class OpenFunction {
    readonly id: DeclarationId;
    readonly receiver: PassingMode | null;
    readonly inputs: ParameterList;

    constructor(id: DeclarationId, receiver: PassingMode | null, inputs: owned<ParameterList>) {
        this.id = id;
        this.receiver = receiver;
        this.inputs = move(inputs);
    }
}

export class ClassHeader implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly fields: uint32;
    readonly reference: boolean;
    // Null for a class of the program.
    readonly rule: ClassRule | null;

    constructor(type: TypeId, fields: uint32, reference: boolean, rule: ClassRule | null) {
        this.type = type;
        this.fields = fields;
        this.reference = reference;
        this.rule = rule;
    }

    // Two values can be asked whether they are the same object.
    compares(): boolean { return this.reference || (this.rule !== null && this.rule.identity); }
}

export class InterfaceHeader implements ImplicitlyCopyable {
    readonly self: TypeId;

    constructor(self: TypeId) { this.self = self; }
}

export class FieldHeader implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly type: TypeId;
    readonly access: ResultMode;
    // It is `readonly`.
    readonly frozen: boolean;

    constructor(owner: DeclarationId, type: TypeId, access: ResultMode, frozen: boolean) {
        this.owner = owner;
        this.type = type;
        this.access = access;
        this.frozen = frozen;
    }
}

// One part of the result of an external operation, as the declaration writes it.
export class Place implements ImplicitlyCopyable {
    // The number of an input of a function that the operation gives. Null for a part that the text does not open: a type
    // parameter, a class or an interface.
    readonly number: uint32 | null;
    readonly type: TypeId;
    // How the function gets the input.
    readonly access: ResultMode;
    // The program can put something into this part.
    readonly given: boolean;

    constructor(number: uint32 | null, type: TypeId, access: ResultMode, given: boolean) {
        this.number = number;
        this.type = type;
        this.access = access;
        this.given = given;
    }
}

export class AliasHeader implements ImplicitlyCopyable {
    readonly target: TypeId;

    constructor(target: TypeId) { this.target = target; }
}

export class ConstantHeader implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

export type Header = CallableHeader | ClassHeader | InterfaceHeader | FieldHeader | AliasHeader | ConstantHeader;

export class Declarations {
    private headers: Table<Declaration, Header | null>;
    // The functions without a written result, and those of them that have no result yet.
    private opened: PairIndex;
    private openings: List<OpenFunction>;
    private refused: PairIndex;
    private contracts: Table<ExternalRules, ExternalRules>;
    // The contracts of applications: by the contract and the arguments of the class, and then by those of the operation.
    private families: PairIndex;
    // The parts of the result, by the contract of the declaration.
    private results: PairIndex;
    // The `return` expressions of each function whose body gave its result.
    private returns: List<List<ReturnSource>>;
    private given: PairIndex;
    private places: List<List<Place>>;
    private applied: PairIndex;
    private terms: PairIndex;
    private modules: PairIndex;
    // The value of a local by its declaration, and of a request by its call.
    private answers: PairIndex;
    private applications: PairIndex;
    hooks: PairIndex;

    constructor(count: uint32) {
        this.headers = new Table<Declaration, Header | null>();
        this.opened = new PairIndex();
        this.openings = createList<OpenFunction>();
        this.refused = new PairIndex();
        this.contracts = new Table<ExternalRules, ExternalRules>();
        this.families = new PairIndex();
        this.results = new PairIndex();
        this.returns = createList<List<ReturnSource>>();
        this.given = new PairIndex();
        this.places = createList<List<Place>>();
        this.applied = new PairIndex();
        this.terms = new PairIndex();
        this.modules = new PairIndex();
        this.answers = new PairIndex();
        this.applications = new PairIndex();
        this.hooks = new PairIndex();
        for (let index: uint32 = 0; index < count; index += 1) this.headers.append(null);
    }

    extend(this: mut<Declarations>, count: uint32): void {
        while (this.headers.count() < count) this.headers.append(null);
    }

    count(): uint32 { return this.headers.count(); }
    at(id: DeclarationId): Header | null { return this.headers.at(id); }

    contract(this: mut<Declarations>, rules: owned<ExternalRules>): RulesId {
        const id = new Id<ExternalRules>(this.contracts.count());
        this.contracts.append(move(rules));
        return id;
    }

    rules(id: owned<RulesId>): borrow<ExternalRules> { return this.contracts.at(id); }

    // No program can use the operation, for this reason.
    refuse(this: mut<Declarations>, id: RulesId, reason: string): void {
        const rules = this.contracts.at(id);
        const refused = rules.applied(rules.effects.refused(reason));
        this.contracts.exchange(id, move(refused));
    }

    split(this: mut<Declarations>, id: RulesId, places: owned<List<Place>>): void {
        const position = rowCount(this.places);
        if (this.results.insert(id.position, 0, position) !== null) throw new Error("Repeated result");
        appendRow(this.places, move(places));
    }

    placeCount(id: RulesId): uint32 {
        const position = this.results.lookup(id.position, 0);
        return position === null ? 0 : rowCount(rowAt(this.places, position));
    }

    place(id: RulesId, index: uint32): Place {
        const position = this.results.lookup(id.position, 0);
        if (position === null) throw new Error("Missing result");
        return rowAt(rowAt(this.places, position), index);
    }

    application(rules: RulesId, owner: uint32, actuals: uint32): RulesId | null {
        const family = this.families.lookup(rules.position, owner);
        const known = family === null ? null : this.applied.lookup(family, actuals);
        return known === null ? null : new Id<ExternalRules>(known);
    }

    apply(this: mut<Declarations>, rules: RulesId, owner: uint32, actuals: uint32, closed: owned<ExternalRules>): RulesId {
        const next = this.families.count();
        const family = this.families.insert(rules.position, owner, next) ?? next;
        const id = this.contract(move(closed));
        this.applied.insert(family, actuals, id.position);
        return id;
    }

    publish(this: mut<Declarations>, id: DeclarationId, header: Header): void {
        if (this.at(id) !== null) throw new Error("Header already published");
        this.headers.exchange(id, header);
    }

    open(this: mut<Declarations>, header: owned<OpenFunction>): void {
        const id = header.id;
        if (this.at(id) !== null || this.opened.insert(id.position, 0, rowCount(this.openings)) !== null) throw new Error("Header already published");
        appendRow(this.openings, move(header));
    }

    // The body gave the result with these `return` expressions.
    give(this: mut<Declarations>, id: DeclarationId, returns: owned<List<ReturnSource>>): void {
        if (this.given.insert(id.position, 0, rowCount(this.returns)) !== null) throw new Error("Repeated result");
        appendRow(this.returns, move(returns));
    }

    returnCount(id: DeclarationId): uint32 {
        const row = this.given.lookup(id.position, 0);
        return row === null ? 0 : rowCount(rowAt(this.returns, row));
    }

    returnAt(id: DeclarationId, position: uint32): ReturnSource {
        const row = this.given.lookup(id.position, 0);
        if (row === null) throw new Error("The function has a written result");
        return rowAt(rowAt(this.returns, row), position);
    }

    // Whether the function has no result, because its body was not checked or was refused.
    unfinished(id: DeclarationId): boolean { return this.opened.lookup(id.position, 0) !== null && this.at(id) === null; }

    // Whether the function waits for the result of its body.
    waits(id: DeclarationId): boolean { return this.unfinished(id) && this.refused.lookup(id.position, 0) === null; }

    opening(id: DeclarationId): borrow<OpenFunction, this> {
        const row = this.opened.lookup(id.position, 0);
        if (row === null) throw new Error("The function has a written result");
        return rowAt(this.openings, row);
    }

    // The body gives no result, or it cannot run. There is a finding for that.
    refuseBody(this: mut<Declarations>, id: DeclarationId): void { this.refused.insert(id.position, 0, 0); }
    refusedBody(id: DeclarationId): boolean { return this.refused.lookup(id.position, 0) !== null; }

    number(this: mut<Declarations>, id: DeclarationId, position: uint32): void {
        if (this.modules.insert(id.position, 0, position) !== null) throw new Error("Repeated constant declaration");
    }

    module(id: DeclarationId): uint32 | null { return this.modules.lookup(id.position, 0); }

    // The numbers were given in order.
    numbered(position: uint32): DeclarationId | null {
        return position < this.modules.count() ? new Id<Declaration>(this.modules.leftAt(position)) : null;
    }

    term(id: DeclarationId): TypeId | null {
        const position = this.terms.lookup(id.position, 0);
        return position === null ? null : new Id<TypeRow>(position);
    }

    answer(this: mut<Declarations>, id: DeclarationId, term: TypeId): void {
        if (this.terms.insert(id.position, 0, term.position) !== null) throw new Error("Repeated initializer");
    }

    // An answer is local to the site, the applied receiver and the ordered arguments.
    calculated(site: uint32, owner: TypeId | null, domain: uint32): TypeId | null {
        const application = this.applications.lookup(owner === null ? 0 : owner.position + 1, domain);
        if (application === null) return null;
        const known = this.answers.lookup(site, application + 2);
        return known === null ? null : new Id<TypeRow>(known);
    }

    supply(this: mut<Declarations>, site: uint32, owner: TypeId | null, domain: uint32, term: TypeId): void {
        const next = this.applications.count();
        const prior = this.applications.insert(owner === null ? 0 : owner.position + 1, domain, next);
        this.answers.insert(site, (prior ?? next) + 2, term.position);
    }

    learn(this: mut<Declarations>, node: NodeId, term: TypeId): void { this.answers.insert(node.position, 0, term.position); }

    learned(node: NodeId): TypeId | null {
        const position = this.answers.lookup(node.position, 0);
        return position === null ? null : new Id<TypeRow>(position);
    }

    // The request or question at the node has no value: it failed, or the project was refused before.
    refuseAnswer(this: mut<Declarations>, node: NodeId): void { this.answers.insert(node.position, 1, 0); }
    unanswered(node: NodeId): boolean { return this.answers.lookup(node.position, 1) !== null; }

    dropHook(id: DeclarationId): DeclarationId | null {
        const hook = this.hooks.lookup(id.position, 0);
        return hook === null ? null : new Id<Declaration>(hook);
    }

    requiresFinish(id: DeclarationId): boolean { return this.hooks.lookup(id.position, 1) !== null; }
}

// The conformance pass writes evidence once. The pending domain checks
// stay with that pass and do not escape into the result.
export class MemberEvidence {
    private implementations: PairIndex;
    private requirements: PairIndex;

    constructor() {
        this.implementations = new PairIndex();
        this.requirements = new PairIndex();
    }

    implementation(head: NodeId, required: DeclarationId): DeclarationId | null {
        const id = this.implementations.lookup(head.position, required.position);
        return id === null ? null : new Id<Declaration>(id);
    }

    requirement(head: NodeId, required: DeclarationId): TypeId | null {
        const id = this.requirements.lookup(head.position, required.position);
        return id === null ? null : new Id<TypeRow>(id);
    }

    // The pairs of a requirement and the method that supplies it.
    count(): uint32 { return this.implementations.count(); }
    required(pair: uint32): DeclarationId { return new Id<Declaration>(this.implementations.rightAt(pair)); }
    supplier(pair: uint32): DeclarationId { return new Id<Declaration>(this.implementations.valueAt(pair)); }

    recordRequirement(this: mut<MemberEvidence>, head: NodeId, required: DeclarationId, signature: TypeId): void {
        this.requirements.insert(head.position, required.position, signature.position);
    }

    implement(this: mut<MemberEvidence>, head: NodeId, required: DeclarationId, candidate: DeclarationId): void {
        this.implementations.insert(head.position, required.position, candidate.position);
    }
}
