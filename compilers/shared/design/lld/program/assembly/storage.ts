/** [lld]
 * Owns: the captured source of a device access through parameters and field projections
 * Leaves to others: checking two runtime handles for aliasing
 */

import { design } from "../../design.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Origin } from "../../core/storage/origin.js";
import { type Taken } from "../../core/storage/place.js";
import { type DiagnosticCode } from "../../diagnostics/detail.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type owned, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { BodyList } from "../rows/body-list.js";
import { type KernelPlan } from "../rows/kernel-checks.js";
import type { Program } from "../rows/program.js";

export class Visit implements ImplicitlyCopyable {
    readonly device: uint32;
    readonly parent: uint32;
    readonly call: OperationId;
    readonly fixed: uint32 | null;
    readonly guard: uint32;

    constructor(device: uint32, parent: uint32, call: OperationId, fixed: uint32 | null, guard: uint32) {
        design();
    }
}

class Invocation implements ImplicitlyCopyable {
    readonly caller: uint32;
    readonly id: OperationId;
    readonly child: uint32;

    constructor(caller: uint32, id: OperationId, child: uint32) {
        design();
    }
}

export class Visits {
    readonly program: borrow<Program, program>;
    readonly bindings: borrow<Bindings, bindings>;
    readonly bodies: BodyList;
    readonly launch: uint32;
    calls: PairIndex;
    callbacks: List<Invocation>;

    constructor(program: Program, bindings: Bindings, launch: uint32) {
        design();
    }

    at(index: uint32): Visit {
        design();
    }
    count(): uint32 {
        design();
    }

    mark(this: mut<Visits>, index: uint32, id: OperationId, guard: uint32): void {
        design();
    }
    guard(index: uint32, id: OperationId): uint32 | null {
        design();
    }
    includes(index: uint32, id: OperationId): boolean {
        design();
    }
    child(index: uint32, id: OperationId): uint32 | null {
        design();
    }

    body(visit: uint32): uint32 {
        design();
    }

    site(visit: uint32): Span {
        design();
    }

    refuse(code: DiagnosticCode, origin: Origin, visit: uint32, reports: mut<Reports>): boolean {
        design();
    }

    follow(this: mut<Visits>, parent: uint32, id: OperationId, guard: uint32, key: uint32): void {
        design();
    }

    owner(visit: uint32, fixed: uint32, build: OperationId): uint32 | null {
        design();
    }

    captured(fixed: uint32, position: uint32): uint32 | null {
        design();
    }
}

export class StorageInput implements ImplicitlyCopyable {
    readonly visit: uint32;
    readonly value: Taken;
    readonly role: string;
    readonly guard: uint32;
    readonly origin: Origin;

    constructor(visit: uint32, value: Taken, role: owned<string>, guard: uint32, origin: Origin) {
        design();
    }
}

export function traceStorage(
    visits: Visits,
    inputs: List<StorageInput>,
    plan: mut<KernelPlan>,
    reports: mut<Reports>,
): boolean {
    design();
}
