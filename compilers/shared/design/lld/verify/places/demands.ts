/** [lld]
 * Owns: The graph over all bodies: nodes, edges, findings that wait for a node, and the solver.
 *   `verify/releases/handover` (03) and `verify/releases/retention` use it.
 * Excludes: What a node stands for
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { type BodyId, type ClosureId, type InstanceId } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { ComparisonAnswers } from "../state/evidence.js";
import type { Misuse } from "./journal.js";

export class Owner implements ImplicitlyCopyable {
    readonly number: uint32;

    constructor(number: uint32) {
        design();
    }
}

export function instanceOwner(id: InstanceId): Owner {
    design();
}
export function closureOwner(id: ClosureId): Owner {
    design();
}
export function ownerOf(id: BodyId): Owner {
    design();
}

export function bodyOf(owner: Owner): BodyId {
    design();
}

export function captureNumber(position: uint32): uint32 {
    design();
}

export class Demand implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type DemandId = Id<Demand>;

export const partLoan: uint32 = 0;
export const partBehind: uint32 = 1;
export const partFirst: uint32 = 2;
export const partKept: uint32 = 4294967295;

export class Demands {
    constructor() {
        design();
    }

    node(this: mut<Demands>, owner: Owner, input: uint32, part: uint32): DemandId {
        design();
    }

    mark(this: mut<Demands>, node: DemandId): void {
        design();
    }

    pass(this: mut<Demands>, callee: DemandId, caller: DemandId): void {
        design();
    }

    refuse(this: mut<Demands>, callee: DemandId | null, finding: Misuse, request: Span | null): void {
        design();
    }

    solve(this: mut<Demands>, reports: mut<Reports>): boolean {
        design();
    }
}

export class ComparisonPurpose implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: ComparisonPurpose): boolean {
        design();
    }
}

export const compareAccess = new ComparisonPurpose("access");
export const compareParent = new ComparisonPurpose("parent");
export const compareTransfer = new ComparisonPurpose("transfer");
export const compareRetained = new ComparisonPurpose("retained");

export class Request implements ImplicitlyCopyable {
    readonly point: uint32;
    readonly left: uint32;
    readonly right: uint32;
    readonly kind: ComparisonPurpose;

    constructor(point: uint32, left: uint32, right: uint32, kind: ComparisonPurpose) {
        design();
    }
}

export type RequestId = Id<Request>;

export class Comparisons implements ComparisonAnswers {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(index: uint32): Request {
        design();
    }

    ask(this: mut<Comparisons>, point: uint32, left: uint32, right: uint32, kind: ComparisonPurpose): RequestId {
        design();
    }

    request(point: uint32, left: uint32, right: uint32, kind: ComparisonPurpose): RequestId {
        design();
    }

    reserve(this: mut<Comparisons>, a: uint32, b: uint32, left: uint32, right: uint32): void {
        design();
    }

    simultaneous(a: uint32, b: uint32): boolean {
        design();
    }

    source(by: uint32, other: uint32): uint32 | null {
        design();
    }

    expect(this: mut<Comparisons>, id: RequestId, edge: uint32): void {
        design();
    }

    seed(this: mut<Comparisons>, id: RequestId, edge: uint32): void {
        design();
    }

    offer(this: mut<Comparisons>, id: RequestId, left: uint32, right: uint32): void {
        design();
    }

    exclude(this: mut<Comparisons>, id: RequestId, edge: uint32, proof: uint32): void {
        design();
    }

    require(this: mut<Comparisons>, id: RequestId, edge: uint32, premise: RequestId): void {
        design();
    }

    rename(
        this: mut<Comparisons>,
        id: RequestId,
        edge: uint32,
        premise: RequestId,
        left: uint32 | null,
        right: uint32 | null,
    ): void {
        design();
    }

    reopen(this: mut<Comparisons>, id: RequestId): void {
        design();
    }

    solve(this: mut<Comparisons>): boolean {
        design();
    }

    complete(): boolean {
        design();
    }

    pointAt(index: uint32): uint32 {
        design();
    }
    settledAt(index: uint32): boolean {
        design();
    }

    accounts(index: uint32, edge: uint32): boolean {
        design();
    }

    exclusion(id: RequestId, edge: uint32): uint32 | null {
        design();
    }

    paired(id: RequestId, left: uint32, right: uint32): boolean {
        design();
    }
}
