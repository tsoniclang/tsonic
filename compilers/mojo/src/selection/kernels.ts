import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import type { uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { SelectedKernels } from "@program/targets/selection/selection";
import type { ModuleId } from "@source/project";

// Body and ordinal to a specialized host. Empty environments keep the ordinary binding.
export class HostInstances {
    private rows: PairIndex;

    constructor(program: Program, selected: SelectedKernels) {
        this.rows = new PairIndex();
        if (selected.hosts.count() === 0) {
            return;
        }
        let counts = zeros(program.instances() + program.closures());
        for (let i: uint32 = 0; i < selected.hosts.count(); i += 1) {
            const index = selected.hosts.at(i).position;
            const host = rowAt(program.kernels.hosts, index);
            if (host.bindings === 0) {
                continue;
            }
            const next = counts.at(host.body);
            this.rows.insert(host.body, next, index);
            counts.replace(host.body, next + 1);
        }
    }

    at(body: uint32, index: uint32): uint32 | null {
        return this.rows.lookup(body, index);
    }
}

export function homeOf(program: Program, body: uint32): ModuleId {
    const count = program.instances();
    const id = body < count ? new Id<InstanceKey>(body) : program.closure(new Id<ClosureKey>(body - count)).owner;
    return program.instance(id).module;
}
