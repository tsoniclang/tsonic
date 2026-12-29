import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import type { ExternalKey, InstanceId } from "@core/storage/key";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { FailurePlan } from "@program/targets/selection/failure";
import { Providers } from "@program/targets/selection/providers";
import { MachineTarget, ErrorAction } from "@core/operations/machine";
import type { TypeId } from "@types/rows/type-rows";

export class FailureKind implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: TypeId;

    constructor(name: string, type: TypeId) {
        this.name = name;
        this.type = type;
    }
}

// Snapshot the selected identities, never a second enumeration of the source union.
export class Report {
    factory: InstanceId | null;
    kinds: List<FailureKind>;

    constructor() {
        this.factory = null;
        this.kinds = createList<FailureKind>();
    }

    plan(this: mut<Report>, source: FailurePlan): void {
        this.factory = source.factory;
        for (let i: uint32 = 0; i < source.count(); i += 1) {
            appendRow(this.kinds, new FailureKind(source.name(i), source.kind(i)));
        }
    }

    takePlan(this: mut<Report>, source: Report): void {
        this.factory = source.factory;
        for (let i: uint32 = 0; i < rowCount(source.kinds); i += 1) {
            appendRow(this.kinds, rowAt(source.kinds, i));
        }
    }
}

export function reportProviders(program: Program, factory: InstanceId | null): Providers {
    let requests = new Providers();
    if (factory === null) {
        return move(requests);
    }
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        const effects = program.external(id).rules.effects;
        if (effects.mayFail || effects.executionMayFail || (effects.runtime ?? "") === "failure.claim") {
            requests.adapter(id, factory);
        }
    }
    const bodies = new BodyList(program);
    for (let b: uint32 = 0; b < bodies.count; b += 1) {
        const code: borrow<Verified> = bodies.code(program, b);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const row = code.body.row(id).operation;
            if (!is<Call>(row)) {
                continue;
            }
            const target = row.target;
            if (is<MachineTarget>(target) && is<ErrorAction>(target.operation)) {
                requests.operation(b, id, factory);
            }
        }
    }
    return move(requests);
}
