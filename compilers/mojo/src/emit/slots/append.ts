import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Arm, Direct, type Prefix } from "@core/bodies/verified";
import { Join } from "@core/operations/build";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Copy, Write } from "@core/operations/transfer";
import type { Run, VerifiedPool } from "@core/storage/run";
import type { Slot } from "@core/storage/slot";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicUInt32 } from "../../tree/intrinsic.js";
import { Assign, Variable } from "../../tree/statement.js";
import { type ExpressionId, integer, reference } from "../frame/expression.js";
import { is, move, type mut, type uint32 } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

// Every giving read prepares a suffix at its own cut. All forwarding,
// suspension, joins and normal cleanup continue to use the original slots.
export class Appends {
    private omitted: Uint32Vector;
    private joins: Uint32Vector;
    private reads: Uint32Vector;
    private writes: Uint32Vector;
    private selectors: Uint32Vector;
    private deliveries: Uint32Vector;
    private count: uint32;

    constructor(source: mut<Source>) {
        const allOperations = source.code.body.operationCount();
        const size: uint32 = source.code.prefixRowCount() === 0 ? 0 : allOperations;
        this.omitted = zeros(size);
        this.joins = zeros(size);
        this.reads = zeros(size);
        this.writes = zeros(size);
        this.selectors = zeros(size);
        this.deliveries = zeros(size);
        let positions = zeros(size);
        this.count = 0;
        if (size === 0) {
            return;
        }
        for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
            const write = source.code.body.row(id).operation;
            if (!is<Write>(write)) {
                continue;
            }
            const prefix = source.code.prefix(id);
            if (prefix.count === 0) {
                continue;
            }
            if (this.direct(source, id, prefix)) {
                continue;
            }
            for (let i: uint32 = 0; i < prefix.count; i += 1) {
                const row = source.code.prefixRow(source.code.at(prefix, i));
                positions.replace(row.step.position, i);
            }
            this.link(source, id, write, prefix, positions);
        }
    }

    // With no forwarding a native += can take its parts directly at Replace.
    private direct(
        this: mut<Appends>,
        source: mut<Source>,
        id: OperationId,
        prefix: Run<Prefix, VerifiedPool>,
    ): boolean {
        if (prefix.count !== 2) {
            return false;
        }
        const first = source.code.prefixRow(source.code.at(prefix, 0));
        const second = source.code.prefixRow(source.code.at(prefix, 1));
        const read = first.canGive ? first : second;
        const build = first.canGive ? second : first;
        if (!read.canGive || build.sources.count !== 1) {
            return false;
        }
        const link = source.code.source(source.code.at(build.sources, 0));
        if (!is<Direct>(link) || !link.step.same(read.step)) {
            return false;
        }
        const copy = source.code.body.row(read.step).operation;
        const operation = source.code.body.row(build.step).operation;
        if (!is<Copy>(copy) || !is<Join>(operation)) {
            return false;
        }
        source.hold(copy.result);
        source.hold(operation.result);
        this.omitted.replace(read.step.position, 1);
        this.omitted.replace(build.step.position, 1);
        this.joins.replace(id.position, build.step.position + 1);
        return true;
    }

    private link(
        this: mut<Appends>,
        source: mut<Source>,
        id: OperationId,
        write: Write,
        prefix: Run<Prefix, VerifiedPool>,
        positions: Uint32Vector,
    ): void {
        let choice = false;
        let gives = false;
        for (let i: uint32 = 0; i < prefix.count; i += 1) {
            const row = source.code.prefixRow(source.code.at(prefix, i));
            if (row.canGive) {
                gives = true;
            }
            for (let j: uint32 = 0; j < row.sources.count; j += 1) {
                if (is<Arm>(source.code.source(source.code.at(row.sources, j)))) {
                    choice = true;
                }
            }
        }
        if (!gives) {
            return;
        }
        if (choice) {
            this.count += 1;
            this.selectors.replace(id.position, this.count);
        }
        if (is<Id<Slot>>(write.value)) {
            source.hold(write.value);
        }
        for (let i: uint32 = 0; i < prefix.count; i += 1) {
            const row = source.code.prefixRow(source.code.at(prefix, i));
            if (row.canGive) {
                const read = source.code.body.row(row.step).operation;
                if (is<Copy>(read)) {
                    source.materialize(read.result);
                }
                this.reads.replace(row.step.position, 1);
                this.writes.replace(id.position, 1);
            }
            for (let j: uint32 = 0; j < row.sources.count; j += 1) {
                const link = source.code.source(source.code.at(row.sources, j));
                if (!is<Arm>(link)) {
                    continue;
                }
                const delivery = supplier(source, prefix, positions, link.store);
                if (delivery === null) {
                    continue;
                }
                this.selectors.replace(link.store.position, this.count);
                this.deliveries.replace(link.store.position, delivery);
            }
        }
    }

    skip(id: OperationId): boolean {
        return this.omitted.count() !== 0 && this.omitted.at(id.position) !== 0;
    }
    grows(id: OperationId): boolean {
        return this.writes.count() !== 0 && this.writes.at(id.position) !== 0;
    }
    giving(id: OperationId): boolean {
        return this.reads.count() !== 0 && this.reads.at(id.position) !== 0;
    }

    extension(id: OperationId): OperationId | null {
        const step: uint32 = this.joins.count() === 0 ? 0 : this.joins.at(id.position);
        return step === 0 ? null : new Id<OperationRow>(step - 1);
    }

    // Only a choice on the prefix itself requires a marker. A wait can
    // intervene between the choice and the write, so use enclosing storage.
    declare(frame: mut<Frame>): IdList<Expression> {
        let names = new IdList<Expression>();
        for (let i: uint32 = 0; i < this.count; i += 1) {
            const type = frame.link.plain(intrinsicUInt32);
            const zero = integer(frame.link.tree, 0);
            const field = frame.field("prefix", type, zero);
            if (field !== null) {
                names.append(field);
            } else {
                const binding = frame.link.tree.bindings.add(new Binding("prefix"));
                frame.statement(new Variable(binding, type, null));
                names.append(reference(frame.link.tree, binding));
            }
        }
        return move(names);
    }

    marker(names: IdList<Expression>, id: OperationId): ExpressionId | null {
        const at: uint32 = this.count === 0 ? 0 : this.selectors.at(id.position);
        return at === 0 ? null : names.at(at - 1);
    }

    mark(frame: mut<Frame>, names: IdList<Expression>, id: OperationId): void {
        const name = this.marker(names, id);
        if (name === null || this.grows(id)) {
            return;
        }
        const number = integer(frame.link.tree, this.deliveries.at(id.position));
        frame.statement(new Assign(name, number));
    }
}

// Follow the named first input of this arm. A nested choice assigns the
// selector itself. Zero denotes an ordinary arm, including a constant.
function supplier(
    source: Source,
    prefix: Run<Prefix, VerifiedPool>,
    positions: Uint32Vector,
    store: OperationId,
): uint32 | null {
    let step = store;
    while (true) {
        const at = positions.at(step.position);
        const row = source.code.prefixRow(source.code.at(prefix, at));
        if (row.canGive) {
            return step.position + 1;
        }
        if (row.sources.count === 0) {
            return 0;
        }
        const input = source.code.source(source.code.at(row.sources, 0));
        if (is<Arm>(input)) {
            return null;
        }
        step = input.step;
    }
}
