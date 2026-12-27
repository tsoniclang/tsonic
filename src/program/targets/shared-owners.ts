import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { ExternalKey } from "../../core/storage/key.js";
import type { CallSignature } from "../../core/storage/signature.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { kindShared, kindWeak } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./selection/selection.js";

// Only the selected boundary can expose an owner. Exposure includes loans,
// function signatures and concrete implementations as well as owned parts.
export class SharedOwners {
    private outside: Uint32Vector;
    private crossing: Uint32Vector;

    constructor(program: Program, selected: Selection) {
        const count = program.types.count();
        this.outside = zeros(count);
        this.crossing = zeros(count);
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            const id = new Id<ExternalKey>(i);
            if (!selected.index.external(id)) continue;
            const external = program.external(id);
            this.signature(program, external.signature);
            const owner = external.application.owner;
            if (owner !== null) this.outside.replace(owner.position, 1);
            const actuals = external.application.actuals;
            for (let j: uint32 = 0; j < actuals.count; j += 1) this.outside.replace(program.at(actuals, j).position, 1);
        }
        if (program.main === null) {
            for (let i: uint32 = 0; i < rowCount(selected.entries); i += 1) {
                const entry = rowAt(selected.entries, i);
                this.signature(program, program.instance(entry.instance).signature);
            }
        }
        selected.contents.exposure().spread(this.outside);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (this.outside.at(i) === 0) continue;
            const type = new Id<TypeRow>(i);
            const kind = program.types.kind(type);
            if (kind.same(kindShared) || kind.same(kindWeak)) this.crossing.replace(program.types.argument(type, 0).position, 1);
        }
    }

    reached(type: TypeId): boolean { return this.outside.at(type.position) !== 0; }
    cross(payload: TypeId): boolean { return this.crossing.at(payload.position) !== 0; }

    private signature(this: mut<SharedOwners>, program: Program, signature: CallSignature): void {
        this.outside.replace(signature.result.position, 1);
        for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
            this.outside.replace(program.input(program.at(signature.inputs, i)).type.position, 1);
        }
    }
}
