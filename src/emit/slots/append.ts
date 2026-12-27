import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Direct } from "@core/bodies/verified";
import { Join } from "@core/operations/build";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Copy, Write } from "@core/operations/transfer";
import { is, type mut, type uint32 } from "@platform/core";
import type { Source } from "../frame/source.js";

// A single direct join can emit its prepared suffix into the destination at Replace.
export class Appends {
    private omitted: Uint32Vector;
    private joins: Uint32Vector;

    constructor(source: mut<Source>) {
        const count: uint32 = source.code.prefixRowCount() === 0 ? 0 : source.code.body.operationCount();
        this.omitted = zeros(count);
        this.joins = zeros(count);
        if (count === 0) return;
        for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
            if (!is<Write>(source.code.body.row(id).operation)) continue;
            const prefix = source.code.prefix(id);
            if (prefix.count !== 2) continue;
            const first = source.code.prefixRow(source.code.at(prefix, 0));
            const second = source.code.prefixRow(source.code.at(prefix, 1));
            const read = first.canGive ? first : second;
            const build = first.canGive ? second : first;
            if (!read.canGive || build.sources.count !== 1) continue;
            const link = source.code.source(source.code.at(build.sources, 0));
            if (!is<Direct>(link) || !link.step.same(read.step)) continue;
            const copy = source.code.body.row(read.step).operation;
            const operation = source.code.body.row(build.step).operation;
            if (!is<Copy>(copy) || !is<Join>(operation)) continue;
            source.hold(copy.result);
            source.hold(operation.result);
            this.omitted.replace(read.step.position, 1);
            this.omitted.replace(build.step.position, 1);
            this.joins.replace(id.position, build.step.position + 1);
        }
    }

    skip(id: OperationId): boolean { return this.omitted.count() !== 0 && this.omitted.at(id.position) !== 0; }

    extension(id: OperationId): OperationId | null {
        const step: uint32 = this.joins.count() === 0 ? 0 : this.joins.at(id.position);
        return step === 0 ? null : new Id<OperationRow>(step - 1);
    }
}
