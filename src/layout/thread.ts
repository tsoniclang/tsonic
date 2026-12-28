import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { ClosureBuild } from "@core/operations/build";
import { Call, externalOfTarget } from "@core/operations/call";
import type { OperationRow } from "@core/operations/operation";
import type { ExternalKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import type { Slot } from "@core/storage/slot";
import { argument } from "@program/rows/function-source";
import { Suppliers } from "@program/targets/suppliers";
import { boundReceiver } from "@source/external";
import { is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Selection } from "@program/targets/selection/selection";
import type { Program } from "@program/rows/program";
import { SharedOwners } from "@program/targets/shared-owners";
import { type Kind, kindGuard, kindMutex } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// The native pointer in a guard names exactly the gate of its mutex. Either boundary can require that gate.
export class Gates {
    private outside: Uint32Vector;

    constructor(count: uint32) { this.outside = zeros(count); }

    record(this: mut<Gates>, kind: Kind, payload: TypeId, reached: boolean): void {
        if (reached && (kind.same(kindGuard) || kind.same(kindMutex))) this.outside.replace(payload.position, 1);
    }

    exposed(payload: TypeId): boolean { return this.outside.at(payload.position) !== 0; }
}

export class Threads {
    private readonly owners: SharedOwners;
    readonly gates: Gates;

    constructor(program: Program, selection: Selection) {
        this.owners = new SharedOwners(program, selection);
        let gates = new Gates(program.types.count());
        for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
            const type = rowAt(selection.demand, i).subject;
            if (!is<Id<TypeRow>>(type)) continue;
            const kind = program.types.kind(type);
            if (!kind.same(kindMutex) && !kind.same(kindGuard)) continue;
            gates.record(kind, program.types.argument(type, 0), this.owners.reached(type));
        }
        this.gates = move(gates);
    }

    atomic(payload: TypeId): boolean { return this.owners.cross(payload); }
    exposed(type: TypeId): boolean { return this.owners.reached(type); }
}

function handsOff(program: Program, selection: Selection): boolean {
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        if (!selection.index.external(id)) continue;
        const site = program.external(id);
        for (let index: uint32 = 0; index < site.signature.inputs.count; index += 1) {
            const bound = site.rules.input(index).bound;
            if (bound !== null && bound.same(boundReceiver)) return true;
        }
    }
    return false;
}

// §37. Resolve each handoff at its use. A job can outlive a helper's frame.
// Keep the environment of each concrete supplier alive until the job ends.
export function forwarded(program: Program, selection: Selection, blocks: mut<Uint32Vector>): Origin | null {
    if (!handsOff(program, selection)) return null;
    const suppliers = new Suppliers(program, selection);
    for (let body: uint32 = 0; body < selection.bodies.count; body += 1) {
        if (!selection.index.body(body)) continue;
        const code = selection.bodies.code(program, body);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const row = code.body.row(id);
            const call = row.operation;
            if (!is<Call>(call)) continue;
            const native = externalOfTarget(call.target);
            if (native === null) continue;
            for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
                const grant = program.external(native).rules.input(i).bound;
                if (grant === null || !grant.same(boundReceiver)) continue;
                const value = argument(code.body.rows, call, i);
                if (is<Id<Slot>>(value) && !suppliers.carriesJob(body, value)) return row.origin;
                const found = suppliers.resolve(program, selection, body, value);
                if (found === null) return row.origin;
                for (let j: uint32 = 0; j < rowCount(found); j += 1) {
                    const supplier = rowAt(found, j);
                    const source = supplier.source;
                    if (!is<Id<OperationRow>>(source)) continue;
                    const creator = selection.bodies.code(program, supplier.body);
                    const build = creator.body.row(source).operation;
                    if (!is<ClosureBuild>(build)) return row.origin;
                    if (build.captures.count !== 0) blocks.replace(build.body.position, 1);
                }
            }
        }
    }
    return null;
}
