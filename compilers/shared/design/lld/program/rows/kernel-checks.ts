/** [lld]
 * Owns: checked device literals and choices, launch guards, required features and uses of captured storage
 * Leaves to others: checking the source
 */

import { design } from "../../design.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { Origin } from "../../core/storage/origin.js";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";

export class FeatureTest implements ImplicitlyCopyable {
    readonly name: string;
    readonly positive: boolean;

    constructor(name: owned<string>, positive: boolean) {
        design();
    }
}

export class KernelChecks {
    constructor() {
        design();
    }

    /** [lld] Keep the original checked text constant for a device has or fail call. */
    noteLiteral(this: mut<KernelChecks>, operation: OperationId, value: ConstantId): void {
        design();
    }

    /** [lld] Resolve the exact operand identity without an additional search by text. */
    literal(operation: OperationId): ConstantId | null {
        design();
    }

    noteChoice(this: mut<KernelChecks>, operation: OperationId, test: FeatureTest): void {
        design();
    }

    choice(operation: OperationId): FeatureTest | null {
        design();
    }
}

export class FeatureGuard implements ImplicitlyCopyable {
    readonly name: string;
    readonly positive: boolean;
    readonly outer: uint32;

    constructor(name: owned<string>, positive: boolean, outer: uint32) {
        design();
    }
}

export class FeatureUse implements ImplicitlyCopyable {
    readonly name: string;
    readonly guard: uint32;

    constructor(name: owned<string>, guard: uint32) {
        design();
    }
}

export class CaptureField implements ImplicitlyCopyable {
    readonly outer: uint32;
    readonly position: uint32;

    constructor(outer: uint32, position: uint32) {
        design();
    }
}

export class KernelAccess implements ImplicitlyCopyable {
    readonly capture: uint32;
    readonly path: uint32;
    readonly role: string;
    readonly guard: uint32;
    readonly site: Origin;

    constructor(capture: uint32, path: uint32, role: owned<string>, guard: uint32, site: Origin) {
        design();
    }
}

export class KernelPlan {
    queries: List<FeatureUse>;
    guards: List<FeatureGuard>;
    requirements: List<FeatureUse>;
    fields: List<CaptureField>;
    accesses: List<KernelAccess>;

    constructor() {
        design();
    }

    noteCall(this: mut<KernelPlan>, device: uint32, operation: OperationId): void {
        design();
    }

    usesCall(device: uint32, operation: OperationId): boolean {
        design();
    }

    part(outer: uint32, position: uint32): uint32 | null {
        design();
    }

    field(this: mut<KernelPlan>, outer: uint32, position: uint32): uint32 {
        design();
    }

    firstAccess(capture: uint32, path: uint32): uint32 {
        design();
    }
    nextAccess(link: uint32): uint32 {
        design();
    }

    record(this: mut<KernelPlan>, use: KernelAccess): void {
        design();
    }

    query(this: mut<KernelPlan>, name: string, guard: uint32): void {
        design();
    }

    answer(answers: Uint32Vector, name: string): boolean | null {
        design();
    }

    enabled(answers: Uint32Vector, guard: uint32): boolean {
        design();
    }

    question(answers: Uint32Vector): uint32 | null {
        design();
    }

    guard(this: mut<KernelPlan>, outer: uint32, name: string, positive: boolean): uint32 | null {
        design();
    }

    require(this: mut<KernelPlan>, name: string, guard: uint32): void {
        design();
    }
}
