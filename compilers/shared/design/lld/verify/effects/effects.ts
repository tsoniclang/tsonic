/** [lld]
 * Owns: The summary for each instance, and how a failure, or in a template the doubt about one, gets from callee to
 *   caller
 * Excludes: Target code
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type BodyId } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";

export class Escaped implements ImplicitlyCopyable {
    readonly written: boolean;
    readonly fails: boolean;

    constructor(written: boolean, fails: boolean) {
        design();
    }

    closes(): boolean {
        design();
    }
    onClose(this: mut<Escaped>): void {
        design();
    }

    union(other: Escaped): Escaped {
        design();
    }

    covers(other: Escaped): boolean {
        design();
    }
}

export class Effect implements ImplicitlyCopyable {
    readonly escaped: Escaped;
    readonly completes: boolean;
    readonly contained: boolean;

    constructor(escaped: Escaped, completes: boolean, contained: boolean) {
        design();
    }
}

export type EffectId = Id<Effect>;

export class Effects {
    constructor(instances: uint32) {
        design();
    }

    row(body: BodyId): EffectId {
        design();
    }

    count(): uint32 {
        design();
    }

    declare(this: mut<Effects>, completes: boolean, contained: boolean): void {
        design();
    }

    of(row: EffectId): Escaped {
        design();
    }

    fails(body: BodyId): boolean {
        design();
    }
    written(body: BodyId): boolean {
        design();
    }
    executionMayFail(body: BodyId): boolean {
        design();
    }
    closeMayFail(body: BodyId): boolean {
        design();
    }
    doubtful(body: BodyId): boolean {
        design();
    }
    doubted(row: EffectId): boolean {
        design();
    }
    contained(body: BodyId): boolean {
        design();
    }
    completes(body: BodyId): boolean {
        design();
    }

    settled(row: EffectId): boolean {
        design();
    }

    fail(this: mut<Effects>, row: EffectId, escaped: Escaped): boolean {
        design();
    }

    doubt(this: mut<Effects>, row: EffectId): boolean {
        design();
    }
}

export class Summaries {
    effects: Effects;
    callees: IdList<Effect>;

    constructor(instances: uint32) {
        design();
    }

    doubt(this: mut<Summaries>, body: BodyId): void {
        design();
    }

    relies(this: mut<Summaries>, caller: BodyId, callee: BodyId): void {
        design();
    }

    caller(link: uint32): EffectId {
        design();
    }
}

export interface Bodies {
    walk(effects: Effects, body: EffectId, reports: mut<Reports>): Escaped | null;
}

export function solve<B extends Bodies>(summaries: owned<Summaries>, bodies: B, reports: mut<Reports>): Effects | null {
    design();
}
