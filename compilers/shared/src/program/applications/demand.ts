import { kindRefined } from "../../types/domains/domains.js";
import { Clones, copyKey, requestedCopy } from "./clones.js";
import { Range } from "../../typing/context/requests.js";
import { Answers } from "../projection/answers.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Arena } from "../../base/identity/arena.js";
import { Table } from "../../base/identity/table.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import {
    type DeliveryId,
    DeliveryKey,
    type ExternalId,
    ExternalKey,
    type InstanceId,
    InstanceKey,
} from "../../core/storage/key.js";
import type { Body } from "../../core/bodies/body.js";
import { InterfaceUse, publishInterface } from "./requirements.js";
import { Delivery } from "../../core/storage/delivery.js";
import type { Slot } from "../../core/storage/slot.js";
import { issueLINK10 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Keys } from "../../instances/keys.js";
import { Arrows } from "../../lowering/expressions/closures.js";
import { type DeclarationId, libraryName } from "../../names/declarations/declaration.js";
import { parameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type borrow,
    type origins,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { checkPairedBody } from "../../signatures/relations/form.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Asked, TypeSearch } from "../../signatures/descriptions/described.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import type { Span } from "../../source/span.js";
import { Call } from "../../syntax/nodes/expression.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Quotation } from "../../types/formation/quotations.js";
import { DescribedCall, Descriptions } from "../../types/rows/described.js";
import { kindCallable, kindError, kindInterface } from "../../types/domains/domains.js";
import { noArguments, type TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { TypedBody, TypedRows } from "../../typing/rows/body.js";
import {
    ArrowValue,
    Building,
    DirectCall,
    FunctionReference,
    Required,
    ScalarView,
    ResourceCall,
    Shown,
    type TypedExpression,
} from "../../typing/rows/expressions.js";
import { Settling, Store, type TypedStatement } from "../../typing/rows/statements.js";
import { declaredOwner, Selected } from "../../typing/rows/targets.js";
import { Conversion } from "../../instances/template.js";
import { constructedType, selectedKey, signature } from "../projection/applications.js";
import { publishExternal } from "../types/declarations.js";
import { Deliveries, implementations } from "../projection/deliveries.js";
import { Externals } from "../rows/externals.js";
import { Layouts } from "../types/layouts.js";
import type { ProgramRows } from "../rows/program.js";
import { Promises } from "../loans/promises.js";

// What a set of instances is for.
export class DemandRole implements ImplicitlyCopyable {
    private readonly rank: uint32;

    constructor(rank: uint32) {
        this.rank = rank;
    }
    same(other: DemandRole): boolean {
        return this.rank === other.rank;
    }
}

// Bodies of the program. Each of their requests has its answer.
export const demandCode = new DemandRole(0);
// The proof of generic definitions. Its applications can be open, and nobody pays for them.
export const demandProof = new DemandRole(1);
// The search for the requests of all applications. Its bodies are dropped.
export const demandSearch = new DemandRole(2);
// Bodies that run while the compiler runs. They have the answers too, but no function that `code` made.
export const demandGroup = new DemandRole(3);

// What asked for an instance first. The site is that of a finding in the instance: the call in a function that is not generic,
// from which everything else follows. The place is the call itself, in the body of the asker. This one is null for a definition,
// for a root, and for what a claim about threads needs.
export class Reason implements ImplicitlyCopyable {
    readonly site: Span;
    readonly place: Span;
    readonly asker: uint32 | null;

    constructor(site: Span, place: Span, asker: uint32 | null) {
        this.site = site;
        this.place = place;
        this.asker = asker;
    }
}

// The applications of a set.
export class Followed {
    clones: Clones;
    keys: Keys;
    requests: Table<InstanceKey, Reason>;

    constructor() {
        this.clones = new Clones();
        this.keys = new Keys();
        this.requests = new Table<InstanceKey, Reason>();
    }
}

// One instance per closed application. Reserve before checking the body, so recursion uses the same id.
export class Demand {
    plainJob: InstanceId | null;
    readonly bindings: borrow<Bindings, bindings>;
    layouts: origins<Layouts, bindings>;
    promises: Promises;
    externals: Externals;
    deliveries: Deliveries;
    readonly symbolic: boolean;
    // A request has no answer yet.
    readonly asks: boolean;
    // A `code` in these bodies stays open, and ends the computation that comes to it.
    readonly early: boolean;
    // Nobody keeps what it finds.
    private readonly searches: boolean;
    private receivers: PairIndex;
    private methods: PairIndex;
    answers: Answers;
    // A search can begin with those of an earlier one.
    followed: Followed;
    // The instance whose body is followed, if a search follows one.
    asker: uint32 | null;
    private results: PairIndex;
    private signatures: Table<InstanceKey, CallableHeader>;
    private published: uint32 | null;
    private error: TypeId | null;
    // The arrows of all bodies, and the declared functions that are used as values.
    arrows: Arrows;
    conversions: List<Conversion>;
    // Of the types whose AST a call of `ast` gives. There is always one row, so that the program can take it.
    private descriptions: List<Descriptions>;

    constructor(bindings: Bindings, role: DemandRole) {
        this.plainJob = null;
        this.symbolic = role.same(demandProof);
        this.asks = this.symbolic || role.same(demandSearch);
        this.early = role.same(demandGroup);
        this.searches = role.same(demandSearch);
        this.bindings = bindings;
        this.layouts = new Layouts(bindings);
        this.promises = new Promises();
        this.externals = new Externals();
        this.deliveries = new Deliveries();
        this.receivers = new PairIndex();
        this.methods = new PairIndex();
        this.answers = new Answers();
        this.followed = new Followed();
        this.asker = null;
        this.results = new PairIndex();
        this.signatures = new Table<InstanceKey, CallableHeader>();
        this.published = null;
        this.error = null;
        this.arrows = new Arrows(0);
        this.conversions = createList<Conversion>();
        this.descriptions = createList<Descriptions>();
        appendRow(this.descriptions, new Descriptions());
    }

    count(): uint32 {
        return this.followed.keys.count();
    }
    at(position: uint32): DeclarationId {
        return this.key(position).declaration();
    }
    key(position: uint32): InstanceKey {
        return this.followed.keys.at(position);
    }
    header(position: uint32): CallableHeader {
        return this.signatures.at(new Id<InstanceKey>(position));
    }
    selected(position: uint32): Selected {
        const key = this.key(position);
        const header = this.header(position);
        // A request uses the enclosing application to substitute its expression, but its private body is a free function.
        const owner = this.results.lookup(position, 0) === null ? key.owner : null;
        return new Selected(key.declaration(), owner, key.actuals, header, null);
    }

    close(this: mut<Demand>): uint32 {
        if (this.published !== null) {
            throw new Error("Instance set closed twice");
        }
        const count = this.count();
        this.published = count;
        return count;
    }

    reserveDefinition(
        this: mut<Demand>,
        headers: Headers,
        declaration: DeclarationId,
        reports: mut<Reports>,
    ): InstanceId | null {
        const owner = declaredOwner(this.bindings, headers, declaration);
        const key = new InstanceKey(declaration, owner, noArguments, null);
        // Private ordinary definitions are checked once regardless of reachability. The search has the unused ones too, and
        // cannot tell which they are.
        const site = this.span(this.bindings.nameNode(declaration));
        const charge = this.published === null && !this.searches;
        return this.enter(key, site, site, charge, reports);
    }

    reserve(this: mut<Demand>, key: InstanceKey, reports: mut<Reports>): InstanceId | null {
        const site = this.span(this.bindings.nameNode(key.declaration()));
        return this.enter(key, site, site, true, reports);
    }

    requested(position: uint32): Span {
        return this.followed.requests.at(new Id<InstanceKey>(position)).site;
    }

    request(this: mut<Demand>, key: InstanceKey, site: Span, reports: mut<Reports>): InstanceId | null {
        return this.enter(key, site, site, true, reports);
    }

    // A call in a generic body that this instance has.
    requestAt(this: mut<Demand>, key: InstanceKey, site: Span, place: Span, reports: mut<Reports>): InstanceId | null {
        return this.enter(key, site, place, true, reports);
    }

    // Only a refused application needs a materialized path of requests.
    private exhausted(place: Span, reports: mut<Reports>): void {
        let inner = createList<Span>();
        let position = this.asker;
        while (position !== null) {
            const edge = this.followed.requests.at(new Id<InstanceKey>(position));
            appendRow(inner, edge.place);
            position = edge.asker;
        }
        let requests = createList<Span>();
        for (let i = rowCount(inner); i > 0; i -= 1) {
            appendRow(requests, rowAt(inner, i - 1));
        }
        reports.instanceLimit(place, requests);
    }

    // An application of the evaluation. The program checks it and does not have it.
    review(this: mut<Demand>, key: InstanceKey, site: Span, reports: mut<Reports>): void {
        this.enter(key, site, site, false, reports);
    }

    private enter(
        this: mut<Demand>,
        key: InstanceKey,
        site: Span,
        place: Span,
        charge: boolean,
        reports: mut<Reports>,
    ): InstanceId | null {
        const previous = this.followed.keys.lookup(key);
        if (previous !== null) {
            return previous;
        }
        // A private definition can still request an unbounded family of applications.
        if (charge && !this.symbolic && !reports.takeInstance()) {
            this.exhausted(place, reports);
            return null;
        }
        this.followed.requests.append(new Reason(site, place, this.asker));
        return this.followed.keys.intern(key);
    }

    fragment(this: mut<Demand>, id: DeclarationId, result: TypeId): InstanceId {
        const key = new InstanceKey(id, null, noArguments, null);
        const site = this.span(this.bindings.nameNode(id));
        return this.reserveFragment(key, result, site);
    }

    reserveFragment(this: mut<Demand>, key: InstanceKey, result: TypeId, site: Span): InstanceId {
        this.followed.requests.append(new Reason(site, site, null));
        const root = this.followed.keys.fragment(key);
        this.results.insert(root.position, 0, result.position);
        return root;
    }

    copy(
        this: mut<Demand>,
        headers: Headers,
        type: TypeId,
        converting: boolean,
        node: NodeId,
        reports: mut<Reports>,
    ): boolean {
        if (this.symbolic || this.followed.clones.has(type, converting)) {
            return true;
        }
        const site = this.span(node);
        const key = converting
            ? new InstanceKey(null, type, noArguments, null)
            : copyKey(this.bindings, headers, type, site, reports);
        const id = key === null ? null : this.request(key, site, reports);
        if (reports.stopped() || (key !== null && id === null)) {
            return false;
        }
        this.followed.clones.record(type, converting, id, node);
        return true;
    }

    // A method of a library that supplies an interface keeps to its contract too. The place is the one that asks for the instance.
    supplies(
        headers: Headers,
        declaration: DeclarationId,
        header: CallableHeader,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        const rules = header.external;
        const reason = rules === null || this.symbolic ? null : headers.rules(rules).effects.unsupported;
        if (reason === null) {
            return true;
        }
        const syntax = this.bindings.syntax();
        const name = libraryName(syntax, this.bindings.definition(declaration), this.bindings.nameNode(declaration));
        return reports.report(Finding.unavailable(issueLINK10, site, name, reason));
    }

    // Error is an implicit body input on failure, even when no source
    // mentions its type. Reserve it before closing the layout demand.
    includeError(this: mut<Demand>, headers: mut<Headers>): void {
        if (this.error !== null) {
            return;
        }
        const type = headers.editTypes().library(kindError, new IdList<TypeRow>());
        this.layouts.include(headers, type);
        this.error = type;
    }

    errorType(): TypeId {
        const id = this.error;
        if (id === null) {
            throw new Error("Failure type was not demanded");
        }
        return id;
    }

    contracts(this: mut<Demand>, headers: mut<Headers>, reports: mut<Reports>): boolean {
        this.includeError(headers);
        for (let i = this.signatures.count(); i < this.count(); i += 1) {
            const key = this.key(i);
            const fragment = this.results.lookup(i, 0);
            const result = fragment === null ? (key.made() ? key.owner : null) : new Id<TypeRow>(fragment);
            if (result !== null) {
                const place = this.requested(i);
                const generated = key.made()
                    ? this.promises.copy(this.bindings, headers, result, place, reports)
                    : this.promises.fragment(headers, result);
                if (generated === null) {
                    return false;
                }
                this.signatures.append(generated);
                continue;
            }
            const site = this.span(this.bindings.nameNode(key.declaration()));
            const header = signature(this.bindings, headers, key, site, reports);
            if (header === null || !this.supplies(headers, key.declaration(), header, this.requested(i), reports)) {
                return false;
            }
            this.signatures.append(header);
            const target = this.selected(i);
            if (!this.promises.declare(this.bindings, headers, target, reports)) {
                return false;
            }
        }
        return true;
    }

    private receive(this: mut<Demand>, rows: TypedRows, row: TypedExpression, call: DirectCall): void {
        const input = rows.expressions.at(rows.argument(call.first, 0));
        if (!is<Building>(input.meaning)) {
            return;
        }
        const receiver = input.node;
        const written = this.bindings.syntax().production(row.node);
        if (!is<Call>(written)) {
            throw new Error("Missing receiver call");
        }
        const callee = written.callee.of(row.node);
        const method = this.bindings.nameNode(call.target.declaration);
        this.receivers.insert(receiver.position, 0, callee.position);
        this.methods.insert(callee.position, 0, method.position);
    }

    private enlist(
        this: mut<Demand>,
        headers: mut<Headers>,
        target: Selected,
        site: Span,
        reports: mut<Reports>,
    ): InstanceId | ExternalId | null {
        if (target.header.external !== null) {
            return this.external(headers, target, new Asked(site, null), reports);
        }
        return this.request(selectedKey(target, null), site, reports);
    }

    // A call that gives arrows to `ast` parameters.
    private quote(
        this: mut<Demand>,
        headers: mut<Headers>,
        row: TypedExpression,
        call: DirectCall,
        reports: mut<Reports>,
    ): boolean {
        const quotes = call.quotes;
        if (quotes === null) {
            return true;
        }
        const key = selectedKey(call.target, quotes);
        const site = this.asking(row.node, call);
        if (this.request(key, site, reports) === null) {
            return false;
        }
        // Every other set of instances builds this one.
        if (this.symbolic) {
            this.quoted(headers, key, site, reports);
        }
        return !reports.stopped();
    }

    // The chosen signature can still name a whole subtree of a generic
    // field. Complete the fields before projecting the result for this use.
    private finish(
        this: mut<Demand>,
        headers: mut<Headers>,
        target: Selected,
        site: Span,
        reports: mut<Reports>,
    ): Selected | null {
        this.layouts.signature(headers, target.header.signature);
        if (!this.layouts.components(headers, site, null, reports)) {
            return null;
        }
        const header = headers.resultContract(target.header, constructedType(target), site, reports);
        return header === null
            ? null
            : new Selected(target.declaration, target.owner, target.actuals, header, target.bound);
    }

    // An external operation has an id here, and a contract instead of a body.
    private implementation(key: InstanceKey, device: boolean): InstanceKey | null {
        const body = this.bindings.pairedBody(key.declaration(), device);
        return body === null ? null : new InstanceKey(body, null, key.actuals, null);
    }

    external(
        this: mut<Demand>,
        headers: mut<Headers>,
        target: Selected,
        asked: Asked,
        reports: mut<Reports>,
    ): ExternalId | null {
        const header = target.header;
        if (header.external === null) {
            throw new Error("Missing contract of an external operation");
        }
        const key = selectedKey(target, null);
        const prior = this.externals.find(key);
        if (prior !== null) {
            return prior;
        }
        this.layouts.application(headers, key);
        const selected = this.finish(headers, target, asked.site, reports);
        if (selected === null || !this.promises.external(this.bindings, headers, selected, reports)) {
            return null;
        }
        const body = this.implementation(key, true);
        if (body !== null && this.request(body, asked.site, reports) === null) {
            return null;
        }
        if (this.early) {
            const computation = this.implementation(key, false);
            if (
                computation !== null &&
                (!checkPairedBody(this.bindings, headers, key.declaration(), computation.declaration(), reports) ||
                    this.request(computation, asked.site, reports) === null)
            ) {
                return null;
            }
        }
        const id = this.externals.intern(key, selected.header, headers.rules(header.external));
        if (!this.searches && this.bindings.ofLanguage(target.declaration)) {
            this.describe(headers, selected, id, asked, reports);
        }
        return reports.stopped() ? null : id;
    }

    // The place that asks. For `ast<T>()` it is the written type.
    private asking(node: NodeId, call: DirectCall): Span {
        const data = this.bindings.syntax().production(node);
        const written = is<Call>(data) && this.bindings.ofLanguage(call.target.declaration) ? data.typeArguments : null;
        return this.span(written === null ? node : this.bindings.syntax().child(written.of(node), 0));
    }

    // Follows the types in the arrows of a call, because `ast(r)` can ask for each of them. An open one waits for the instance, where
    // `site` is the call that asks for it. If the arrow is written in this call, its own place is enough.
    quoted(this: mut<Demand>, headers: mut<Headers>, key: InstanceKey, site: Span, reports: mut<Reports>): void {
        const quotes = key.quotes;
        if (quotes === null || this.searches) {
            return;
        }
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        let output: mut<Descriptions> = editRow(this.descriptions, 0);
        for (let i: uint32 = 0; i < quotes.count; i += 1) {
            const id = headers.types().quoted.at(quotes, i);
            if (!is<Id<Quotation>>(id)) {
                continue;
            }
            const quotation: Quotation = headers.types().quoted.rows.at(id);
            const written = headers.types().quoted.place(quotes, i);
            const arrow = syntax.span(written);
            const direct =
                site.key().compare(arrow.key()) === 0 && site.start() <= arrow.start() && arrow.end() <= site.end();
            let list = new IdList<TypeRow>();
            headers.types().quoted.rows.collect(id, list);
            const inputs = parameters(syntax, written);
            for (let position: uint32 = 0; position < list.count(); position += 1) {
                if (headers.types().open(list.at(position))) {
                    continue;
                }
                const own =
                    inputs === null || position >= quotation.inputCount || position >= inputs.count
                        ? written
                        : syntax.child(written, inputs.first + position);
                const place = syntax.span(own);
                let search = new TypeSearch(bindings, direct ? new Asked(place, null) : new Asked(site, place));
                if (!search.follow(headers, list.at(position), output, reports)) {
                    return;
                }
            }
        }
    }

    // Follows the type whose AST the call gives. An open one waits for the instance. The rest is collected also after a finding.
    private describe(
        this: mut<Demand>,
        headers: mut<Headers>,
        target: Selected,
        id: ExternalId,
        asked: Asked,
        reports: mut<Reports>,
    ): void {
        const subject = target.actuals.count === 0 ? null : headers.types().argument(target.actuals, 0);
        if (subject !== null && headers.types().open(subject)) {
            return;
        }
        let output: mut<Descriptions> = editRow(this.descriptions, 0);
        if (subject !== null) {
            let search = new TypeSearch(this.bindings, asked);
            if (!search.follow(headers, subject, output, reports)) {
                return;
            }
        }
        output.addCall(id.position, new DescribedCall(headers.types().resultType(target.header.signature), subject));
    }

    delivered(headers: Headers, id: DeliveryId): IdList<InstanceKey> {
        let functions = new IdList<InstanceKey>();
        if (this.symbolic) {
            return move(functions);
        }
        const methods = implementations(this.bindings, headers, this.deliveries.at(id), this.deliveries.claim(id));
        for (let slot: uint32 = 0; slot < rowCount(methods); slot += 1) {
            functions.append(this.required(rowAt(methods, slot)));
        }
        return move(functions);
    }

    // Whoever sees the class through the interface can call every function of it. A template only lists the pair.
    deliver(
        this: mut<Demand>,
        headers: Headers,
        key: DeliveryKey,
        claim: NodeId,
        site: Span,
        reports: mut<Reports>,
    ): DeliveryId | null {
        const count = this.deliveries.count();
        const id = this.deliveries.intern(key, claim);
        if (this.symbolic || this.deliveries.count() === count) {
            return id;
        }
        const methods = implementations(this.bindings, headers, key, claim);
        for (let i: uint32 = 0; i < rowCount(methods); i += 1) {
            if (this.request(rowAt(methods, i), site, reports) === null) {
                return null;
            }
        }
        return id;
    }

    references(
        this: mut<Demand>,
        headers: mut<Headers>,
        rows: TypedRows,
        range: Range,
        reports: mut<Reports>,
    ): boolean {
        for (let i = range.first; i < range.end; i += 1) {
            if (rows.hasRequests) {
                i = range.next(i);
            }
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            this.layouts.include(headers, row.type);
            const meaning = row.meaning;
            if (is<ResourceCall>(meaning)) {
                const input = meaning.input;
                if (input !== null && input.view !== null) {
                    this.layouts.include(headers, input.view);
                }
            }
            const site = this.span(row.node);
            const converting =
                is<ScalarView>(meaning) &&
                meaning.required === null &&
                headers.types().kind(row.type).same(kindRefined);
            const copy = converting ? row.type : requestedCopy(headers, row);
            if (copy !== null && !this.copy(headers, copy, converting, row.node, reports)) {
                return false;
            }
            if (is<FunctionReference>(meaning)) {
                const target = this.enlist(headers, meaning.target, site, reports);
                if (target === null) {
                    return false;
                }
                appendRow(this.conversions, new Conversion(target, row.type, site));
            }
            if (is<Shown>(meaning)) {
                const key = new DeliveryKey(rows.expressions.at(meaning.source).type, row.type);
                const head = meaning.head;
                if (head === null && !this.symbolic) {
                    throw new Error("Open interface conversion in a closed body");
                }
                if (this.deliver(headers, key, head ?? row.node, site, reports) === null) {
                    return false;
                }
            }
            if (is<Required>(meaning) && meaning.made && !this.takesMade(row.node, site, reports)) {
                return false;
            }
            if (!is<DirectCall>(meaning)) {
                continue;
            }
            const owner = meaning.target.owner;
            const quotes = meaning.quotes;
            if (owner !== null && headers.types().kind(owner).same(kindInterface)) {
                this.layouts.include(headers, owner);
            } else if (meaning.target.bound !== null) {
                const selected = this.finish(headers, meaning.target, site, reports);
                if (selected === null) {
                    return false;
                }
                if (!this.promises.bound(this.bindings, headers, selected, meaning.target.header.signature, reports)) {
                    return false;
                }
            } else if (quotes !== null) {
                if (!this.quote(headers, row, meaning, reports)) {
                    return false;
                }
            } else {
                const asking = this.asking(row.node, meaning);
                if (this.enlist(headers, meaning.target, asking, reports) === null) {
                    return false;
                }
            }
            if (meaning.target.header.receiver !== null) {
                this.receive(rows, row, meaning);
            }
        }
        if (rowCount(rows.arrows) === 0) {
            return true;
        }
        for (let i = range.first; i < range.end; i += 1) {
            if (rows.hasRequests) {
                i = range.next(i);
            }
            const arrow = rows.expressions.at(rows.expressionAt(i)).meaning;
            if (is<ArrowValue>(arrow) && !this.read(headers, rowAt(rows.arrows, arrow.body), reports)) {
                return false;
            }
        }
        return true;
    }

    // The function that `code` made for this place, if this set runs in the program.
    private takesMade(this: mut<Demand>, node: NodeId, site: Span, reports: mut<Reports>): boolean {
        const found = this.answers.made.find(node, null);
        if (found === null) {
            return true;
        }
        const target = this.request(found.key, site, reports);
        if (target === null) {
            return false;
        }
        appendRow(this.conversions, new Conversion(target, found.form, site));
        return true;
    }

    // The types and the targets of one body and of the arrows inside.
    private read(this: mut<Demand>, headers: mut<Headers>, body: TypedBody, reports: mut<Reports>): boolean {
        this.layouts.include(headers, body.result.type);
        const rows: borrow<TypedRows> = body.rows;
        // A write can release a narrowed value that no expression reads.
        for (let i: uint32 = 0; i < rows.statements.count(); i += 1) {
            const action = rows.statements.at(new Id<TypedStatement>(i)).action;
            const store = is<Store>(action) ? action : is<Settling>(action) ? action.store : null;
            if (store !== null && store.view !== null) {
                this.layouts.include(headers, store.view);
            }
        }
        const range = new Range(rows, 0, rows.expressions.count());
        return this.references(headers, rows, range, reports);
    }

    calls(
        this: mut<Demand>,
        headers: mut<Headers>,
        declaration: DeclarationId,
        body: TypedBody,
        reports: mut<Reports>,
    ): boolean {
        const start = this.layouts.count();
        return this.read(headers, body, reports) && this.expand(headers, declaration, start, reports);
    }

    // The types that callers see. The body of a generator has no value of its result.
    declares(this: mut<Demand>, headers: mut<Headers>, declaration: DeclarationId, reports: mut<Reports>): boolean {
        const header = headers.at(declaration);
        if (!is<CallableHeader>(header)) {
            throw new Error("Missing signature of a function");
        }
        const start = this.layouts.count();
        this.layouts.signature(headers, header.signature);
        return this.expand(headers, declaration, start, reports);
    }

    // What the lowered bodies store. A declared name that nothing uses has no slot, so its type needs no layout.
    stores(
        this: mut<Demand>,
        headers: mut<Headers>,
        declaration: DeclarationId,
        bodies: List<Body>,
        reports: mut<Reports>,
    ): boolean {
        const start = this.layouts.count();
        for (let i: uint32 = 0; i < rowCount(bodies); i += 1) {
            const slots: borrow<Arena<Slot>> = rowAt(bodies, i).rows.slots;
            for (let slot: uint32 = 0; slot < slots.count(); slot += 1) {
                this.layouts.include(headers, slots.at(new Id<Slot>(slot)).type);
            }
        }
        return this.expand(headers, declaration, start, reports);
    }

    expand(
        this: mut<Demand>,
        headers: mut<Headers>,
        declaration: DeclarationId,
        start: uint32,
        reports: mut<Reports>,
    ): boolean {
        const site = this.span(this.bindings.nameNode(declaration));
        return this.settle(headers, start, site, reports);
    }

    private examine(
        this: mut<Demand>,
        headers: mut<Headers>,
        type: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        if (!this.promises.loans.include(this.bindings, headers, type, site, reports)) {
            return false;
        }
        const kind = headers.types().kind(type);
        if (kind.same(kindInterface)) {
            const use = new InterfaceUse(this.bindings, site, type);
            if (!use.members(headers, this.layouts, this.promises, null, reports)) {
                return false;
            }
        }
        if (kind.same(kindCallable) && !this.promises.callable(this.bindings, headers, type, site, reports)) {
            return false;
        }
        const hook = this.layouts.hook(headers, type);
        if (hook === null) {
            return true;
        }
        if (this.promises.loans.count(type) !== 0) {
            this.layouts.markReader(type);
        }
        return this.reserve(new InstanceKey(hook, type, noArguments, null), reports) !== null;
    }

    // Completes the layouts from this position on. The members of an interface can name further types.
    settle(this: mut<Demand>, headers: mut<Headers>, start: uint32, other: Span, reports: mut<Reports>): boolean {
        for (let next = start; next < this.layouts.count(); next += 1) {
            if (!this.layouts.components(headers, other, null, reports)) {
                return false;
            }
            const type = this.layouts.at(next);
            const site = this.layouts.siteOf(headers, type, other);
            if (!this.examine(headers, type, site, reports)) {
                return false;
            }
        }
        this.layouts.propagate();
        return true;
    }

    // The rows of the descriptions go with the program. What only a check asks for later is not a part of it.
    publish(this: mut<Demand>, headers: Headers, rows: mut<ProgramRows>): void {
        rows.descriptions = exchangeRow(this.descriptions, 0, new Descriptions());
        for (let i: uint32 = 0; i < this.layouts.count(); i += 1) {
            const type = this.layouts.at(i);
            const hook = this.layouts.hook(headers, type);
            const instance = hook === null ? null : this.required(new InstanceKey(hook, type, noArguments, null));
            if (headers.types().kind(type).same(kindInterface)) {
                publishInterface(this.bindings, this.promises, headers, type, rows);
            }
            this.layouts.publish(headers, type, instance, true, rows);
        }
        for (let i: uint32 = 0; i < this.externals.count(); i += 1) {
            const id = new Id<ExternalKey>(i);
            const key = this.externals.at(id);
            const body = this.implementation(key, true);
            const target = new Selected(key.declaration(), key.owner, key.actuals, this.externals.header(id), null);
            publishExternal(this.bindings, headers, target, body === null ? null : this.required(body), rows);
        }
        for (let i: uint32 = 0; i < this.deliveries.count(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            const key = this.deliveries.at(id);
            const functions = this.delivered(headers, id);
            rows.deliveries.append(new Delivery(key.concrete, key.seen, rows.pool.run(functions)));
        }
    }

    comptimeBody(id: ExternalId): InstanceId | null {
        const body = this.implementation(this.externals.at(id), false);
        return body === null ? null : this.required(body);
    }

    instance(key: InstanceKey): InstanceId | null {
        return this.followed.keys.lookup(key);
    }

    required(key: InstanceKey): InstanceId {
        const instance = this.instance(key);
        if (instance === null) {
            throw new Error("Call was not reserved");
        }
        return instance;
    }

    // The grant names the whole callee. A related finding names the chosen declaration.
    receiver(node: NodeId): NodeId | null {
        const position = this.receivers.lookup(node.position, 0);
        return position === null ? null : new Id<Node>(position);
    }

    method(callee: NodeId): Span {
        const position = this.methods.lookup(callee.position, 0);
        if (position === null) {
            throw new Error("Missing selected method");
        }
        return this.span(new Id<Node>(position));
    }

    span(node: NodeId): Span {
        return this.bindings.syntax().span(node);
    }
}
