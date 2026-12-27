import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros } from "@base/identity/uint32-vector";
import { Call, externalOfTarget } from "@core/operations/call";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { is, type mut, type uint32 } from "@platform/core";
import { appendRow, rowAt, rowCount } from "@platform/list";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import type { ModuleId } from "@source/project";

// Body and ordinal to a specialized host. Empty environments keep the ordinary binding.
export class HostInstances {
    private rows: PairIndex;

    constructor(program: Program) {
        this.rows = new PairIndex();
        if (rowCount(program.kernels.hosts) === 0) return;
        let counts = zeros(program.rows.instances.count() + program.rows.closures.count());
        for (let i: uint32 = 0; i < rowCount(program.kernels.hosts); i += 1) {
            const host = rowAt(program.kernels.hosts, i);
            if (host.bindings === 0) continue;
            const next = counts.at(host.body);
            this.rows.insert(host.body, next, i);
            counts.replace(host.body, next + 1);
        }
    }

    at(body: uint32, index: uint32): uint32 | null { return this.rows.lookup(body, index); }
}

export function homeOf(program: Program, body: uint32): ModuleId {
    const count = program.rows.instances.count();
    const id = body < count ? new Id<InstanceKey>(body) : program.rows.closures.at(new Id<ClosureKey>(body - count)).owner;
    return program.rows.instances.at(id).module;
}

// The shared program has already selected the device bodies. They contribute types and native links to this
// output. For an arrow the host needs its environment even when the device is the only caller.
export function includeDevices(program: Program, reach: mut<Reach>): void {
    if (rowCount(program.kernels.launches) === 0) return;
    const bodies = new BodyList(program);
    let used = zeros(bodies.count);
    let linked = zeros(program.rows.externals.count());
    for (let i: uint32 = 0; i < reach.bodies.count(); i += 1) used.replace(reach.bodies.at(i), 1);
    for (let i: uint32 = 0; i < reach.externals.count(); i += 1) linked.replace(reach.externals.at(i).position, 1);
    for (let i: uint32 = 0; i < rowCount(program.kernels.devices); i += 1) {
        const body = rowAt(program.kernels.devices, i).body;
        if (used.at(body) !== 0) continue;
        used.replace(body, 1);
        reach.bodies.append(body);
        reach.homes.append(homeOf(program, body));
        const code = bodies.code(program, body);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const row = code.body.rows.operations.at(id);
            const op = row.operation;
            if (!is<Call>(op)) continue;
            const external = externalOfTarget(op.target);
            if (external === null || linked.at(external.position) !== 0) continue;
            const device = program.rows.externals.at(external).rules.effects.device;
            const role = device === null ? "" : device.role ?? "";
            if (role === "has" || role === "fail") continue;
            linked.replace(external.position, 1);
            reach.externals.append(external);
            appendRow(reach.origins, row.origin);
        }
    }
}
