import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import type { DeclarationId } from "../names/declaration.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import type { TypeId, TypeRange } from "./type-rows.js";

export class Environment implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly owner: DeclarationId;
    readonly self: TypeId | null;
    readonly actuals: TypeRange;
    readonly domain: uint32;
    readonly count: uint32;

    constructor(scope: uint32, owner: DeclarationId, self: TypeId | null, actuals: TypeRange) {
        this.scope = scope;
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
    private rows: Arena<Environment>;

    constructor() {
        this.ordinary = new PairIndex();
        this.claims = new PairIndex();
        this.rows = new Arena<Environment>();
    }

    at(id: Id<Environment>): Environment { return this.rows.at(id); }

    lookup(owner: DeclarationId, key: uint32, self: TypeId | null): Environment | null {
        const known = self === null ? this.ordinary.lookup(owner.position, key) : this.claims.lookup(owner.position, key);
        return known === null ? null : this.at(new Id<Environment>(known));
    }

    add(this: mut<Environments>, owner: DeclarationId, key: uint32, self: TypeId | null, range: TypeRange): Environment {
        const position = this.rows.count();
        if (self === null) this.ordinary.insert(owner.position, key, position);
        else this.claims.insert(owner.position, key, position);
        const value = new Environment(position, owner, self, range);
        this.rows.add(value);
        return value;
    }
}
