/** [lld]
 * Owns: Check a source once and lower it for a given table of targets
 * Excludes: Choosing the roots
 */

import { design } from "../../design.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Arena } from "../../base/identity/arena.js";
import type { Body } from "../../core/bodies/body.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { InstanceKey } from "../../core/storage/key.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type ReturnSource } from "../../signatures/types/results.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { RequiredSize } from "../../types/rows/environments.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedBody, TypedRows } from "../../typing/rows/body.js";
import { Unresolved } from "../../typing/rows/returned.js";
import type { Demand } from "./demand.js";

export function generic(bindings: Bindings, headers: Headers, id: DeclarationId): boolean {
    design();
}

export function symbolic(bindings: Bindings, headers: Headers, key: InstanceKey): boolean {
    design();
}

export function stored(
    headers: mut<Headers>,
    demand: mut<Demand>,
    declaration: DeclarationId,
    lowered: owned<List<Body>>,
    reports: mut<Reports>,
): List<Body> | null {
    design();
}

export class Source {
    readonly declaration: DeclarationId;
    readonly body: TypedBody;

    constructor(declaration: DeclarationId, body: owned<TypedBody>) {
        design();
    }

    rows(): borrow<TypedRows, this> {
        design();
    }

    result(): TypeId {
        design();
    }

    returns(): List<ReturnSource> {
        design();
    }

    scalar(): Scalar | null {
        design();
    }

    translate(
        headers: mut<Headers>,
        demand: mut<Demand>,
        constants: mut<Arena<Constant>>,
        reports: mut<Reports>,
    ): List<Body> | null {
        design();
    }

    define(
        headers: mut<Headers>,
        demand: mut<Demand>,
        constants: mut<Arena<Constant>>,
        reports: mut<Reports>,
    ): List<Body> | null {
        design();
    }
}

export function request(
    bindings: Bindings,
    headers: mut<Headers>,
    id: DeclarationId,
    reports: mut<Reports>,
): Source | Unresolved | null {
    design();
}

export class Question implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly owner: DeclarationId;
    readonly needed: boolean;

    readonly size: RequiredSize | null;

    static required(bindings: Bindings, size: RequiredSize): Question {
        design();
    }

    answered(headers: Headers): boolean {
        design();
    }

    key(): uint32 {
        design();
    }

    record(headers: mut<Headers>, term: TypeId): void {
        design();
    }

    constructor(node: NodeId, owner: DeclarationId, needed: boolean, size: RequiredSize | null) {
        design();
    }
}

export function ask(
    bindings: Bindings,
    headers: mut<Headers>,
    step: Question,
    reports: mut<Reports>,
): Source | Unresolved | null {
    design();
}

export function check(
    bindings: Bindings,
    headers: mut<Headers>,
    id: DeclarationId,
    reports: mut<Reports>,
): Source | Unresolved | null {
    design();
}

export function components(
    headers: mut<Headers>,
    demand: mut<Demand>,
    position: uint32,
    reports: mut<Reports>,
): boolean {
    design();
}

export function generated(
    headers: mut<Headers>,
    demand: mut<Demand>,
    position: uint32,
    reports: mut<Reports>,
): List<Body> | null {
    design();
}
