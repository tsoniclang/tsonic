import { IdList } from "../../base/identity/list.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { rowAt, appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import { type Span, compareSpans } from "../../source/span.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { Error, move, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { TypeId, TypeRange, TypeRow } from "./type-rows.js";

export class Environment implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly owner: DeclarationId;
    readonly self: TypeId | null;
    readonly actuals: TypeRange;
    readonly domain: uint32;
    readonly count: uint32;
    // Whether it replaces what a call asks for, and leaves the parameters of the declaration.
    readonly asked: boolean;
    // Body-only answers are separate from the public arguments.
    readonly local: boolean;

    constructor(scope: uint32, owner: DeclarationId, self: TypeId | null, actuals: TypeRange, asked: boolean | null) {
        this.scope = scope;
        this.asked = asked ?? false;
        this.local = asked === null;
        this.owner = owner;
        this.self = self;
        this.actuals = actuals;
        this.domain = actuals.domain;
        this.count = actuals.count;
    }
}

// A receiver's arguments may have the same prefix as a claim ending with
// self. They describe different substitutions, so keep distinct indices.
export class Environments {
    private ordinary: PairIndex;
    private claims: PairIndex;
    private open: PairIndex;
    private bodies: PairIndex;
    private rows: Arena<Environment>;

    constructor() {
        this.ordinary = new PairIndex();
        this.claims = new PairIndex();
        this.open = new PairIndex();
        this.bodies = new PairIndex();
        this.rows = new Arena<Environment>();
    }

    private known(position: uint32 | null): Environment | null {
        return position === null ? null : this.rows.at(new Id<Environment>(position));
    }

    lookup(owner: DeclarationId, key: uint32, self: TypeId | null): Environment | null {
        return this.known(
            self === null ? this.ordinary.lookup(owner.position, key) : this.claims.lookup(owner.position, key),
        );
    }

    knownBody(owner: DeclarationId, domain: uint32): Environment | null {
        return this.known(this.bodies.lookup(owner.position, domain));
    }

    knownAnswers(owner: DeclarationId, domain: uint32): Environment | null {
        return this.known(this.open.lookup(owner.position, domain));
    }

    body(this: mut<Environments>, owner: DeclarationId, range: TypeRange): Environment {
        const position = this.rows.count();
        this.bodies.insert(owner.position, range.domain, position);
        const value = new Environment(position, owner, null, range, null);
        this.rows.add(value);
        return value;
    }

    answers(this: mut<Environments>, owner: DeclarationId, range: TypeRange): Environment {
        const position = this.rows.count();
        this.open.insert(owner.position, range.domain, position);
        const value = new Environment(position, owner, null, range, true);
        this.rows.add(value);
        return value;
    }

    add(
        this: mut<Environments>,
        owner: DeclarationId,
        key: uint32,
        self: TypeId | null,
        range: TypeRange,
    ): Environment {
        const position = this.rows.count();
        if (self === null) {
            this.ordinary.insert(owner.position, key, position);
        } else {
            this.claims.insert(owner.position, key, position);
        }
        const value = new Environment(position, owner, self, range, false);
        this.rows.add(value);
        return value;
    }
}

// Applications are attached to uses, never to the cached answer.
// A path starts at the declaration and follows the enclosing caller.
export class CheckApplication implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly receiver: TypeId | null;
    readonly inputs: TypeRange;
    readonly site: Span;
    readonly caller: uint32 | null;

    constructor(owner: DeclarationId, receiver: TypeId | null, inputs: TypeRange, site: Span, caller: uint32 | null) {
        this.owner = owner;
        this.receiver = receiver;
        this.inputs = inputs;
        this.site = site;
        this.caller = caller;
    }
}

// The checked expression and its use can belong to different files.
export class CalculationSite implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly site: Span;

    constructor(node: NodeId, site: Span) {
        this.node = node;
        this.site = site;
    }
}

export class Request implements ImplicitlyCopyable {
    static value(term: TypeId, environment: Environment, node: NodeId, site: Span): Request {
        return new Request(term, environment, new CalculationSite(node, site), false, null);
    }

    readonly term: TypeId;
    readonly environment: Environment;
    readonly node: NodeId;
    readonly site: Span;

    readonly requireTrue: boolean;
    readonly path: uint32 | null;

    constructor(
        term: TypeId,
        environment: Environment,
        origin: CalculationSite,
        requireTrue: boolean,
        path: uint32 | null,
    ) {
        this.path = path;
        this.requireTrue = requireTrue;
        this.term = term;
        this.environment = environment;
        this.node = origin.node;
        this.site = origin.site;
    }
}

export class CalculationMark implements ImplicitlyCopyable {
    readonly requests: uint32;
    readonly fits: uint32;

    readonly paths: uint32;

    readonly deferred: uint32;
    readonly origins: uint32;

    constructor(requests: uint32, fits: uint32, paths: uint32, deferred: uint32, origins: uint32) {
        this.deferred = deferred;
        this.origins = origins;
        this.paths = paths;
        this.requests = requests;
        this.fits = fits;
    }
}

// A request belongs to its use. Only the closed answer belongs to the term.
export class Calculations {
    checks: IdList<Node>;
    private pending: List<Request>;
    private paths: List<CheckApplication>;
    private fits: List<Span>;
    private fitIndex: PairIndex;
    private first: uint32;
    private deferredUses: PairIndex;
    private owners: PairIndex;
    private counts: Uint32Vector;
    private sites: PairIndex;
    private patterns: PairIndex;
    private answers: PairIndex;
    private origins: PairIndex;
    resolving: boolean;
    blocked: Request | null;

    constructor() {
        this.checks = new IdList<Node>();
        this.pending = createList<Request>();
        this.paths = createList<CheckApplication>();
        this.fits = createList<Span>();
        this.fitIndex = new PairIndex();
        this.first = 0;
        this.deferredUses = new PairIndex();
        this.owners = new PairIndex();
        this.counts = new Uint32Vector(0xffff_ffff);
        this.sites = new PairIndex();
        this.patterns = new PairIndex();
        this.answers = new PairIndex();
        this.origins = new PairIndex();
        this.resolving = false;
        this.blocked = null;
    }

    publish(this: owned<Calculations>, target: mut<Calculations>): void {
        const empty = new PairIndex();
        const answers = move(this.answers);
        this.answers = move(empty);
        target.answers = move(answers);
    }

    // The node identifies the initializer path. It does not key a value.
    locate(this: mut<Calculations>, term: TypeId, node: NodeId): void {
        this.origins.insert(term.position, 0, node.position);
    }
    origin(term: TypeId): NodeId | null {
        const position = this.origins.lookup(term.position, 0);
        return position === null ? null : new Id<Node>(position);
    }

    through(this: mut<Calculations>, step: CheckApplication): uint32 {
        const position = rowCount(this.paths);
        appendRow(this.paths, step);
        return position;
    }

    path(position: uint32): CheckApplication {
        return rowAt(this.paths, position);
    }

    request(this: mut<Calculations>, use: Request): void {
        appendRow(this.pending, use);
    }

    // The most recent request is the one currently being fitted. A rolled
    // back trial has already withdrawn its suffix. Never cache by syntax.
    input(node: NodeId): TypeId | null {
        for (let end = rowCount(this.pending); end > this.first; end -= 1) {
            const request: Request = rowAt(this.pending, end - 1);
            if (request.node.same(node)) {
                return request.term;
            }
        }
        const index = this.sites.lookup(node.position, 0);
        return index === null ? null : rowAt(this.pending, index).term;
    }

    at(index: uint32): Request {
        return rowAt(this.pending, index);
    }

    pattern(this: mut<Calculations>, use: Request): void {
        const index = rowCount(this.pending);
        this.request(use);
        this.patterns.insert(index, 0, 0);
        this.defer(index);
    }

    defer(this: mut<Calculations>, index: uint32): void {
        const use = this.at(index);
        const owner = use.environment.owner.position;
        // A single alias marker can forward distinct checks to a caller.
        // Value lookups by initializer remain separate at key zero.
        const key = use.requireTrue ? use.term.position : use.node.position;
        if (this.sites.insert(key, use.requireTrue ? owner + 1 : 0, index) !== null) {
            return;
        }
        if (!use.requireTrue) {
            this.origins.insert(use.term.position, owner + 1, use.node.position);
        }
        const next = this.counts.count();
        const row = this.owners.insert(owner, 0, next) ?? next;
        if (row === next) {
            this.counts.append(0);
        }
        const count = this.counts.at(row);
        this.deferredUses.insert(owner, count, index);
        this.counts.replace(row, count + 1);
    }

    deferred(owner: DeclarationId, position: uint32): Request | null {
        const index = this.deferredUses.lookup(owner.position, position);
        return index === null ? null : rowAt(this.pending, index);
    }

    // The initializer of a checked body, separate from the member path
    // at key zero. Projection uses it only with the same formal owner.
    definition(term: TypeId, owner: DeclarationId): NodeId | null {
        const index = this.origins.lookup(term.position, owner.position + 1);
        return index === null ? null : new Id<Node>(index);
    }

    hasDeferred(): boolean {
        return this.deferredUses.count() !== 0;
    }

    waiting(): boolean {
        return this.first < rowCount(this.pending);
    }

    recordFit(this: mut<Calculations>, term: TypeId, site: Span): void {
        const next = rowCount(this.fits);
        const first = this.fitIndex.insert(term.position, 0, next);
        if (first !== null) {
            if (
                compareSpans(rowAt(this.fits, first), site) === 0 ||
                this.fitIndex.insert(term.position, 1, next) !== null
            ) {
                return;
            }
        }
        appendRow(this.fits, site);
    }

    fitSite(term: TypeId): Span | null {
        const first = this.fitIndex.lookup(term.position, 0);
        return first === null || this.fitIndex.lookup(term.position, 1) !== null ? null : rowAt(this.fits, first);
    }

    mark(): CalculationMark {
        return new CalculationMark(
            rowCount(this.pending),
            rowCount(this.fits),
            rowCount(this.paths),
            this.deferredUses.count(),
            this.origins.count(),
        );
    }

    rewind(this: mut<Calculations>, mark: CalculationMark): void {
        if (mark.requests < this.first || mark.requests > rowCount(this.pending) || mark.fits > rowCount(this.fits)) {
            throw new Error("Invalid calculation checkpoint");
        }
        while (this.deferredUses.count() > mark.deferred) {
            const owner = this.deferredUses.leftAt(this.deferredUses.count() - 1);
            const row = this.owners.lookup(owner, 0);
            if (row === null) {
                throw new Error("Missing deferred calculation owner");
            }
            const count = this.counts.at(row) - 1;
            if (count === 0) {
                this.owners.pop();
                this.counts.pop();
            } else {
                this.counts.replace(row, count);
            }
            this.sites.pop();
            this.deferredUses.pop();
        }
        while (this.origins.count() > mark.origins) {
            this.origins.pop();
        }
        while (this.patterns.count() !== 0 && this.patterns.leftAt(this.patterns.count() - 1) >= mark.requests) {
            this.patterns.pop();
        }
        while (rowCount(this.pending) > mark.requests) {
            popRow(this.pending);
        }
        while (rowCount(this.paths) > mark.paths) {
            popRow(this.paths);
        }
        while (rowCount(this.fits) > mark.fits) {
            this.fitIndex.pop();
            popRow(this.fits);
        }
    }

    next(this: mut<Calculations>): Request | null {
        while (this.waiting()) {
            const index = this.first;
            this.first += 1;
            const use = rowAt(this.pending, index);
            // A declaration records a call pattern even if it mentions no binder.
            if (this.patterns.lookup(index, 0) === null) {
                return use;
            }
        }
        return null;
    }

    answer(term: TypeId): TypeId | null {
        const index = this.answers.lookup(term.position, 0);
        return index === null ? null : new Id<TypeRow>(index);
    }

    supply(this: mut<Calculations>, term: TypeId, value: TypeId): void {
        const prior = this.answers.insert(term.position, 0, value.position);
        if (prior !== null && prior !== value.position) {
            throw new Error("Inconsistent static answer");
        }
    }
}
