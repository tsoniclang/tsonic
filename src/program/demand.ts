import { Range } from "../typing/requests.js";
import { Answers } from "./answers.js";
import { PairIndex } from "../base/pair-index.js";
import { Table } from "../base/table.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import { ordinaryForm } from "../core/function.js";
import { ClosureKey, type DeliveryId, DeliveryKey, type ExternalId, ExternalKey, type InstanceId, InstanceKey } from "../core/key.js";
import { Delivery } from "../core/delivery.js";
import { Slot } from "../core/slot.js";
import type { Reports } from "../diagnostics/reports.js";
import { Keys } from "../instances/keys.js";
import { Arrows } from "../lowering/closures.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type borrow, type origins, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import { CallableHeader } from "../signatures/publication.js";
import type { Span } from "../source/span.js";
import { Call } from "../syntax/expression.js";
import type { Node, NodeId } from "../syntax/node.js";
import { kindCallable, kindInterface, kindNominal } from "../types/domains.js";
import { noArguments, ParameterList, type TypeId, TypeRow } from "../types/type-rows.js";
import type { TypedBody, TypedRows } from "../typing/body.js";
import { ArrowValue, Building, DirectCall, FunctionReference, Shown, type TypedExpression } from "../typing/expressions.js";
import type { Local } from "../typing/locals.js";
import { declaredOwner, Selected } from "../typing/targets.js";
import { Conversion } from "../instances/template.js";
import { selectedKey, signature } from "./applications.js";
import { formOf, publishExternal } from "./declarations.js";
import { Deliveries, implementations, requirements } from "./deliveries.js";
import { Externals } from "./externals.js";
import { Layouts } from "./layouts.js";
import type { ProgramRows } from "./program.js";
import { Promises } from "./promises.js";
import { reliedMethods, Reliances } from "./reliances.js";

// One instance per closed application. Reserve before checking the body, so recursion uses the same id.
export class Demand {
    readonly bindings: borrow<Bindings, bindings>;
    layouts: origins<Layouts, bindings>;
    promises: Promises;
    externals: Externals;
    deliveries: Deliveries;
    reliances: Reliances;
    // The types whose methods must not depend on their thread, and how many of them have been asked for their methods.
    private relied: IdList<TypeRow>;
    private asked: uint32;
    readonly symbolic: boolean;
    private receivers: PairIndex;
    private methods: PairIndex;
    answers: Answers;
    private keys: Keys;
    private requests: Table<InstanceKey, Span>;
    private results: PairIndex;
    private signatures: Table<InstanceKey, CallableHeader>;
    private published: uint32 | null;
    // The arrows of all bodies, and the declared functions that are used as values.
    arrows: Arrows;
    conversions: List<Conversion>;

    constructor(bindings: Bindings, symbolic: boolean) {
        this.symbolic = symbolic;
        this.bindings = bindings;
        this.layouts = new Layouts(bindings);
        this.promises = new Promises();
        this.externals = new Externals();
        this.deliveries = new Deliveries();
        this.reliances = new Reliances();
        this.relied = new IdList<TypeRow>();
        this.asked = 0;
        this.receivers = new PairIndex();
        this.methods = new PairIndex();
        this.answers = new Answers();
        this.keys = new Keys();
        this.requests = new Table<InstanceKey, Span>();
        this.results = new PairIndex();
        this.signatures = new Table<InstanceKey, CallableHeader>();
        this.published = null;
        this.arrows = new Arrows(0);
        this.conversions = createList<Conversion>();
    }

    count(): uint32 { return this.keys.count(); }
    at(position: uint32): DeclarationId { return this.keys.at(position).declaration; }

    key(position: uint32): InstanceKey { return this.keys.at(position); }

    selected(position: uint32): Selected {
        const key = this.key(position);
        const header = this.signatures.at(new Id<InstanceKey>(position));
        return new Selected(key.declaration, key.owner, key.actuals, header, null);
    }

    close(this: mut<Demand>): uint32 {
        if (this.published !== null) throw new Error("Instance set closed twice");
        const count = this.count();
        this.published = count;
        return count;
    }

    reserveDefinition(this: mut<Demand>, headers: Headers, declaration: DeclarationId,
        reports: mut<Reports>): InstanceId | null {
        const owner = declaredOwner(this.bindings, headers, declaration);
        const key = new InstanceKey(declaration, owner, noArguments);
        // Private ordinary definitions are checked once regardless of reachability.
        const site = this.span(this.bindings.nameNode(declaration));
        const charge = this.published === null;
        return this.enter(key, site, charge, reports);
    }

    reserve(this: mut<Demand>, key: InstanceKey, reports: mut<Reports>): InstanceId | null {
        const site = this.span(this.bindings.nameNode(key.declaration));
        return this.enter(key, site, true, reports);
    }

    requested(position: uint32): Span { return this.requests.at(new Id<InstanceKey>(position)); }

    request(this: mut<Demand>, key: InstanceKey, site: Span, reports: mut<Reports>): InstanceId | null {
        return this.enter(key, site, true, reports);
    }

    private enter(this: mut<Demand>, key: InstanceKey, site: Span, charge: boolean, reports: mut<Reports>): InstanceId | null {
        const previous = this.keys.lookup(key);
        if (previous !== null) return previous;
        // A private definition can still request an unbounded family of applications.
        if (charge && !this.symbolic && !reports.admitInstance(site)) return null;
        this.requests.append(site);
        return this.keys.intern(key);
    }

    // Fragments share the numbering of their group without becoming callable.
    fragment(this: mut<Demand>, id: DeclarationId, result: TypeId): InstanceId {
        const key = new InstanceKey(id, null, noArguments);
        const site = this.span(this.bindings.nameNode(id));
        return this.reserveFragment(key, result, site);
    }

    reserveFragment(this: mut<Demand>, key: InstanceKey, result: TypeId, site: Span): InstanceId {
        this.requests.append(site);
        const root = this.keys.fragment(key);
        this.results.insert(root.position, 0, result.position);
        return root;
    }

    private contract(this: mut<Demand>, headers: mut<Headers>, result: TypeId): void {
        let types = headers.editTypes();
        const binding = types.ownedBinding();
        const signature = types.callable(new ParameterList(), result, binding);
        this.signatures.append(new CallableHeader(signature, null, result, null));
        this.promises.fragment();
    }

    contracts(this: mut<Demand>, headers: mut<Headers>, reports: mut<Reports>): boolean {
        for (let i = this.signatures.count(); i < this.count(); i += 1) {
            const result = this.results.lookup(i, 0);
            if (result !== null) {
                this.contract(headers, new Id<TypeRow>(result));
                continue;
            }
            const key = this.key(i);
            const site = this.span(this.bindings.nameNode(key.declaration));
            const header = signature(this.bindings, headers, key, site, reports);
            if (header === null) return false;
            this.signatures.append(header);
            const target = this.selected(i);
            if (!this.promises.declare(this.bindings, headers, target, reports)) return false;
        }
        return true;
    }

    private receive(this: mut<Demand>, rows: TypedRows, row: TypedExpression, call: DirectCall): void {
        const input = rows.expressions.at(rows.argument(call.first, 0));
        if (!is<Building>(input.meaning)) return;
        const receiver = input.node;
        const written = this.bindings.syntax().production(row.node);
        if (!is<Call>(written)) throw new Error("Missing receiver call");
        const callee = written.callee.of(row.node);
        const method = this.bindings.nameNode(call.target.declaration);
        this.receivers.insert(receiver.position, 0, callee.position);
        this.methods.insert(callee.position, 0, method.position);
    }

    private enlist(this: mut<Demand>, headers: Headers, target: Selected, site: Span, reports: mut<Reports>): InstanceId | ExternalId | null {
        if (target.header.external !== null) return this.external(headers, target, reports);
        return this.request(selectedKey(target), site, reports);
    }

    // An external operation has an id here, and a contract instead of a body.
    external(this: mut<Demand>, headers: Headers, target: Selected, reports: mut<Reports>): ExternalId | null {
        const header = target.header;
        if (header.external === null) throw new Error("Missing contract of an external operation");
        const count = this.externals.count();
        const id = this.externals.intern(selectedKey(target), header, headers.rules(header.external));
        if (this.externals.count() === count) return id;
        this.layouts.signature(headers, header.signature);
        for (let slot: uint32 = 0; slot < target.actuals.count; slot += 1) {
            this.layouts.include(headers, headers.types().argument(target.actuals, slot));
        }
        return this.promises.external(this.bindings, headers, target, reports) ? id : null;
    }

    // Whoever sees the class through the interface can call every function of it. A template only lists the pair.
    deliver(this: mut<Demand>, headers: Headers, key: DeliveryKey, claim: NodeId, site: Span, reports: mut<Reports>): DeliveryId | null {
        const count = this.deliveries.count();
        const id = this.deliveries.intern(key, claim);
        if (this.symbolic || this.deliveries.count() === count) return id;
        const methods = implementations(this.bindings, headers, key, claim);
        for (let i: uint32 = 0; i < rowCount(methods); i += 1) {
            if (this.request(rowAt(methods, i), site, reports) === null) return null;
        }
        return id;
    }

    // Everything in a slot can live across a suspension. Verification needs an answer for each type, and has no budget for it.
    // The first body is that of the function. The arrows inside follow, and `first` is the number of the first one.
    suspending(this: mut<Demand>, headers: Headers, declaration: DeclarationId, first: uint32, bodies: List<Body>,
        reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < rowCount(bodies); i += 1) {
            const inside = i !== 0;
            const node = inside ? this.arrows.node(new Id<ClosureKey>(first + i - 1)) : this.bindings.definition(declaration);
            if (formOf(this.bindings, node).same(ordinaryForm)) continue;
            const site = this.span(inside ? node : this.bindings.nameNode(declaration));
            if (!this.crossing(headers, rowAt(bodies, i), site, reports)) return false;
        }
        return true;
    }

    private crossing(this: mut<Demand>, headers: Headers, body: Body, site: Span, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < body.rows.slots.count(); i += 1) {
            if (!this.reliable(headers, body.rows.slots.at(new Id<Slot>(i)).type, site, reports)) return false;
        }
        return true;
    }

    references(this: mut<Demand>, headers: Headers, rows: TypedRows, range: Range, reports: mut<Reports>): boolean {
        for (let i = range.first; i < range.end; i += 1) {
            if (rows.hasRequests) i = range.next(i);
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            this.layouts.include(headers, row.type);
            const meaning = row.meaning;
            const site = this.span(row.node);
            if (is<FunctionReference>(meaning)) {
                const target = this.enlist(headers, meaning.target, site, reports);
                if (target === null) return false;
                appendRow(this.conversions, new Conversion(target, row.type, site));
            }
            if (is<Shown>(meaning)) {
                const key = new DeliveryKey(rows.expressions.at(meaning.source).type, row.type);
                if (this.deliver(headers, key, meaning.head, site, reports) === null) return false;
            }
            if (!is<DirectCall>(meaning)) continue;
            const owner = meaning.target.owner;
            if (owner !== null && headers.types().kind(owner).same(kindInterface)) this.layouts.include(headers, owner);
            else if (meaning.target.bound !== null) {
                if (!this.promises.bound(this.bindings, headers, meaning.target, reports)) return false;
            } else if (this.enlist(headers, meaning.target, site, reports) === null) return false;
            if (meaning.target.header.receiver !== null) this.receive(rows, row, meaning);
        }
        if (rowCount(rows.arrows) === 0) return true;
        for (let i = range.first; i < range.end; i += 1) {
            if (rows.hasRequests) i = range.next(i);
            const arrow = rows.expressions.at(rows.expressionAt(i)).meaning;
            if (is<ArrowValue>(arrow) && !this.read(headers, rowAt(rows.arrows, arrow.body), reports)) return false;
        }
        return true;
    }

    // The types and the targets of one body and of the arrows inside.
    private read(this: mut<Demand>, headers: Headers, body: TypedBody, reports: mut<Reports>): boolean {
        this.layouts.include(headers, body.result.type);
        const rows: borrow<TypedRows> = body.rows;
        for (let i: uint32 = 0; i < rows.locals.count(); i += 1) {
            this.layouts.include(headers, rows.locals.at(new Id<Local>(i)).type);
        }
        const range = new Range(rows, 0, rows.expressions.count());
        return this.references(headers, rows, range, reports);
    }

    calls(this: mut<Demand>, headers: mut<Headers>, declaration: DeclarationId, body: TypedBody, reports: mut<Reports>): boolean {
        const start = this.layouts.count();
        return this.read(headers, body, reports) && this.expand(headers, declaration, start, reports);
    }

    expand(this: mut<Demand>, headers: mut<Headers>, declaration: DeclarationId, start: uint32,
        reports: mut<Reports>): boolean {
        const site = this.span(this.bindings.nameNode(declaration));
        return this.settle(headers, start, site, reports);
    }

    private siteOf(headers: Headers, type: TypeId, other: Span): Span {
        if (!headers.types().kind(type).same(kindNominal)) return other;
        return this.span(this.bindings.nameNode(headers.types().nominalOwner(type)));
    }

    // What a call through each position of an interface promises.
    private members(this: mut<Demand>, headers: mut<Headers>, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        const members = requirements(this.bindings, headers.types().nominalOwner(type));
        for (let slot: uint32 = 0; slot < members.count(); slot += 1) {
            const member = members.at(slot);
            const header = signature(this.bindings, headers, new InstanceKey(member, type, noArguments), site, reports);
            if (header === null) return false;
            const target = new Selected(member, type, noArguments, header, null);
            if (!this.promises.slot(this.bindings, headers, target, slot, reports)) return false;
            this.layouts.signature(headers, header.signature);
        }
        return true;
    }

    private examine(this: mut<Demand>, headers: mut<Headers>, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        if (!this.promises.loans.include(this.bindings, headers, type, site, reports)) return false;
        const kind = headers.types().kind(type);
        if (kind.same(kindInterface) && !this.members(headers, type, site, reports)) return false;
        if (kind.same(kindCallable) && !this.promises.callable(this.bindings, headers, type, site, reports)) return false;
        const hook = this.layouts.hook(headers, type);
        if (hook === null) return true;
        if (this.promises.loans.count(type) !== 0) this.layouts.markReader(type);
        return this.reserve(new InstanceKey(hook, type, noArguments), reports) !== null;
    }

    // Completes the layouts from this position on.
    settle(this: mut<Demand>, headers: mut<Headers>, start: uint32, other: Span, reports: mut<Reports>): boolean {
        let expanded = start;
        for (let next = start; next < this.layouts.count(); next += 1) {
            // An origin path can cross the field of an application that an earlier projection added. The members of an
            // interface can name further types.
            for (; expanded < this.layouts.count(); expanded += 1) {
                const type = this.layouts.at(expanded);
                const site = this.siteOf(headers, type, other);
                if (!this.layouts.expand(headers, type, site, reports) || !this.layouts.paid(site, reports)) return false;
            }
            const type = this.layouts.at(next);
            const site = this.siteOf(headers, type, other);
            if (!this.examine(headers, type, site, reports)) return false;
        }
        this.layouts.propagate();
        return true;
    }

    // A value of the type can go to another thread, if the type allows it. False if the work is refused.
    reliable(this: mut<Demand>, headers: Headers, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        if (this.reliances.known(type)) return true;
        if (!this.reliances.include(this.bindings, headers, type, site, reports)) return false;
        if (this.reliances.sendable(type)) this.relied.append(type);
        return true;
    }

    // Requests the methods of the types that were noted since the last call. Nobody has to call them.
    rely(this: mut<Demand>, headers: Headers, reports: mut<Reports>): boolean {
        while (this.asked < this.relied.count()) {
            const methods = reliedMethods(this.bindings, headers, this.layouts, this.relied.at(this.asked), true);
            this.asked += 1;
            for (let position: uint32 = 0; position < rowCount(methods); position += 1) {
                if (this.reserve(rowAt(methods, position), reports) === null) return false;
            }
        }
        return true;
    }

    publish(headers: Headers, rows: mut<ProgramRows>): void {
        for (let i: uint32 = 0; i < this.layouts.count(); i += 1) {
            const type = this.layouts.at(i);
            const hook = this.layouts.hook(headers, type);
            const instance = hook === null ? null : this.required(new InstanceKey(hook, type, noArguments));
            this.layouts.publish(headers, type, instance, rows);
        }
        for (let i: uint32 = 0; i < this.externals.count(); i += 1) {
            const id = new Id<ExternalKey>(i);
            publishExternal(this.bindings, headers, this.externals.at(id), this.externals.header(id), rows);
        }
        for (let i: uint32 = 0; i < this.deliveries.count(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            const key = this.deliveries.at(id);
            const methods = implementations(this.bindings, headers, key, this.deliveries.claim(id));
            let functions = new IdList<InstanceKey>();
            for (let slot: uint32 = 0; slot < rowCount(methods); slot += 1) functions.append(this.required(rowAt(methods, slot)));
            rows.deliveries.append(new Delivery(key.concrete, key.seen, rows.pool.run(functions)));
        }
    }

    instance(target: Selected): InstanceId { return this.required(selectedKey(target)); }

    required(key: InstanceKey): InstanceId {
        const instance = this.keys.lookup(key);
        if (instance === null) throw new Error("Call was not reserved");
        return instance;
    }

    // The grant names the whole callee. A related finding names the chosen declaration.
    receiver(node: NodeId): NodeId | null {
        const position = this.receivers.lookup(node.position, 0);
        return position === null ? null : new Id<Node>(position);
    }

    method(callee: NodeId): Span {
        const position = this.methods.lookup(callee.position, 0);
        if (position === null) throw new Error("Missing selected method");
        return this.span(new Id<Node>(position));
    }

    span(node: NodeId): Span { return this.bindings.syntax().span(node); }
}
