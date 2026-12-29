import { rowAt, appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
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

// A projection that needs the answer before it can compare the enclosing types.
export class RequiredSize implements ImplicitlyCopyable {
    readonly site: uint32;
    readonly actuals: TypeRange;
    readonly use: Span;

    constructor(site: uint32, actuals: TypeRange, use: Span) {
        this.site = site;
        this.actuals = actuals;
        this.use = use;
    }
}

export class Calculations {
    computations: PairIndex;
    bySite: PairIndex;
    conversions: PairIndex;
    private applications: PairIndex;
    private answers: PairIndex;
    private members: PairIndex;
    private projected: PairIndex;
    private receivers: PairIndex;
    private demands: PairIndex;
    private uses: List<Span>;
    private queue: List<RequiredSize>;
    pending: RequiredSize | null;

    constructor() {
        this.computations = new PairIndex();
        this.bySite = new PairIndex();
        this.conversions = new PairIndex();
        this.applications = new PairIndex();
        this.answers = new PairIndex();
        this.members = new PairIndex();
        this.projected = new PairIndex();
        this.receivers = new PairIndex();
        this.pending = null;
        this.demands = new PairIndex();
        this.uses = createList<Span>();
        this.queue = createList<RequiredSize>();
    }

    // Fields and signatures need their sizes at formation. A read in a body belongs to the method instead.
    operand(this: mut<Calculations>, site: uint32): void {
        this.members.insert(site, 2, 0);
    }
    required(site: uint32): boolean {
        return this.members.lookup(site, 2) !== null;
    }

    input(site: uint32): Span | null {
        const index = this.members.lookup(site, 3);
        return index === null ? null : rowAt(this.uses, index);
    }

    declaration(site: uint32): DeclarationId | null {
        const index = this.members.lookup(site, 1);
        return index === null ? null : new Id<Declaration>(index);
    }

    demand(this: mut<Calculations>, owner: DeclarationId, site: uint32, member: DeclarationId, location: Span): void {
        this.members.insert(site, 1, member.position);
        if (this.members.insert(site, 3, rowCount(this.uses)) === null) {
            appendRow(this.uses, location);
        }
        let slot: uint32 = 0;
        for (; ; slot += 1) {
            const prior = this.demands.insert(owner.position, slot, site);
            if (prior === null || prior === site) {
                break;
            }
        }
    }

    require(this: mut<Calculations>, owner: DeclarationId, actuals: TypeRange, use: Span): void {
        if (actuals.open || this.demands.count() === 0) {
            return;
        }
        for (let i: uint32 = 0; ; i += 1) {
            const site = this.demands.lookup(owner.position, i);
            if (site === null) {
                return;
            }
            if (!this.required(site) && this.calculated(site, null, actuals.domain) === null) {
                appendRow(this.queue, new RequiredSize(site, actuals, use));
            }
        }
    }

    defer(this: mut<Calculations>): boolean {
        const size = this.pending;
        if (size === null) {
            return false;
        }
        this.pending = null;
        appendRow(this.queue, size);
        return true;
    }

    waiting(): boolean {
        return rowCount(this.queue) !== 0;
    }

    next(this: mut<Calculations>): RequiredSize | null {
        while (rowCount(this.queue) !== 0) {
            const size = popRow(this.queue);
            if (!this.required(size.site) && this.calculated(size.site, null, size.actuals.domain) === null) {
                return size;
            }
        }
        return null;
    }

    member(this: mut<Calculations>, site: uint32, scalar: boolean): void {
        this.members.insert(site, 0, 0);
        if (!scalar) {
            this.operand(site);
        }
    }
    associated(site: uint32): boolean {
        return this.members.lookup(site, 0) !== null;
    }

    receiver(type: TypeId): TypeId | null {
        const id = this.receivers.lookup(type.position, 0);
        return id === null ? null : new Id<TypeRow>(id);
    }

    project(this: mut<Calculations>, term: TypeId, receiver: TypeId, next: uint32): TypeId | null {
        const known = this.projected.insert(term.position, receiver.position, next);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        this.receivers.insert(next, 0, receiver.position);
        return null;
    }

    // An answer is local to the site, the applied receiver and the ordered arguments.
    calculated(site: uint32, owner: TypeId | null, domain: uint32): TypeId | null {
        const application = this.applications.lookup(owner === null ? 0 : owner.position + 1, domain);
        if (application === null) {
            return null;
        }
        const known = this.answers.lookup(site, application);
        return known === null ? null : new Id<TypeRow>(known);
    }

    supply(this: mut<Calculations>, site: uint32, owner: TypeId | null, domain: uint32, term: TypeId): void {
        const next = this.applications.count();
        const prior = this.applications.insert(owner === null ? 0 : owner.position + 1, domain, next);
        this.answers.insert(site, prior ?? next, term.position);
    }
}
