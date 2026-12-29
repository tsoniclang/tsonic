/** [lld]
 * Data and work: Substitution environments keyed by owner, self and ordered actuals
 * Excludes: lexical scopes
 */

import { design } from "../../design.js";
import type { Span } from "../../source/span.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { TypeId, TypeRange } from "./type-rows.js";

export class Environment implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly owner: DeclarationId;
    readonly self: TypeId | null;
    readonly actuals: TypeRange;
    readonly domain: uint32;
    readonly count: uint32;
    readonly asked: boolean;
    readonly local: boolean;

    constructor(scope: uint32, owner: DeclarationId, self: TypeId | null, actuals: TypeRange, asked: boolean | null) {
        design();
    }
}

export class Environments {
    constructor() {
        design();
    }

    lookup(owner: DeclarationId, key: uint32, self: TypeId | null): Environment | null {
        design();
    }

    knownBody(owner: DeclarationId, domain: uint32): Environment | null {
        design();
    }

    knownAnswers(owner: DeclarationId, domain: uint32): Environment | null {
        design();
    }

    body(this: mut<Environments>, owner: DeclarationId, range: TypeRange): Environment {
        design();
    }

    answers(this: mut<Environments>, owner: DeclarationId, range: TypeRange): Environment {
        design();
    }

    add(
        this: mut<Environments>,
        owner: DeclarationId,
        key: uint32,
        self: TypeId | null,
        range: TypeRange,
    ): Environment {
        design();
    }
}

export class RequiredSize implements ImplicitlyCopyable {
    readonly site: uint32;
    readonly actuals: TypeRange;
    readonly use: Span;

    constructor(site: uint32, actuals: TypeRange, use: Span) {
        design();
    }
}

export class Calculations {
    computations: PairIndex;
    bySite: PairIndex;
    conversions: PairIndex;
    pending: RequiredSize | null;

    constructor() {
        design();
    }

    operand(this: mut<Calculations>, site: uint32): void {
        design();
    }
    required(site: uint32): boolean {
        design();
    }

    input(site: uint32): Span | null {
        design();
    }

    declaration(site: uint32): DeclarationId | null {
        design();
    }

    demand(this: mut<Calculations>, owner: DeclarationId, site: uint32, member: DeclarationId, location: Span): void {
        design();
    }

    require(this: mut<Calculations>, owner: DeclarationId, actuals: TypeRange, use: Span): void {
        design();
    }

    defer(this: mut<Calculations>): boolean {
        design();
    }

    waiting(): boolean {
        design();
    }

    next(this: mut<Calculations>): RequiredSize | null {
        design();
    }

    member(this: mut<Calculations>, site: uint32, scalar: boolean): void {
        design();
    }
    associated(site: uint32): boolean {
        design();
    }

    receiver(type: TypeId): TypeId | null {
        design();
    }

    project(this: mut<Calculations>, term: TypeId, receiver: TypeId, next: uint32): TypeId | null {
        design();
    }

    calculated(site: uint32, owner: TypeId | null, domain: uint32): TypeId | null {
        design();
    }

    supply(this: mut<Calculations>, site: uint32, owner: TypeId | null, domain: uint32, term: TypeId): void {
        design();
    }
}
