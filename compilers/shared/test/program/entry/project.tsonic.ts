import { Id } from "../../../src/base/identity/id.js";
import type { Body } from "../../../src/core/bodies/body.js";
import { BlockWalk } from "../../../src/core/bodies/walk.js";
import { Call } from "../../../src/core/operations/call.js";
import { Leave, ReturnExit } from "../../../src/core/operations/control.js";
import { Pin, Unpin } from "../../../src/core/operations/transfer.js";
import { type Constant, ScalarConstant } from "../../../src/core/storage/constant.js";
import { is, move, type borrow, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List } from "../../../src/platform/list.js";
import type { Program } from "../../../src/program/rows/program.js";
import { listAppend, listAppendOwned, ListAction, MachineTarget } from "../../../src/core/operations/machine.js";
import { typeName } from "../../../src/types/rows/type-names.js";

export function instanceCount(program: Program): uint32 {
    return program.rows.instances.count();
}
export function constantCount(program: Program): uint32 {
    return program.rows.constants.count();
}
export function moduleConstantCount(program: Program): uint32 {
    return program.rows.moduleConstants.count();
}

export function returnPosition(program: Program): uint32 | null {
    const main = program.main;
    if (main === null) {
        return null;
    }
    const body: borrow<Body> = program.rows.instances.at(main).code.body;
    const block = body.root;
    const last = body.rows.operations.at(body.rows.operation(block, block.count - 1));
    const operation = last.operation;
    if (!is<Leave>(operation) || !is<ReturnExit>(operation.exit)) {
        return null;
    }
    return program.site(last.origin).start;
}

export function startResult(program: Program): string | null {
    const main = program.main;
    return main === null ? null : typeName(program.types.kind(program.rows.instances.at(main).signature.result));
}

export function classCount(program: Program): uint32 {
    return program.rows.classes.count();
}
export function cleanupCount(program: Program): uint32 {
    return program.rows.cleanups.count();
}

// The second argument of each append in main, in execution order.
export function appendCounts(program: Program): List<uint32> {
    let counts = createList<uint32>();
    const main = program.main;
    if (main === null) {
        return move(counts);
    }
    const body: borrow<Body> = program.rows.instances.at(main).code.body;
    let blocks = new BlockWalk(body);
    while (blocks.more()) {
        const block = blocks.next(body).block;
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const op = body.rows.operations.at(body.operation(block, i)).operation;
            if (!is<Call>(op)) {
                continue;
            }
            const target = op.target;
            if (!is<MachineTarget>(target) || !is<ListAction>(target.operation)) {
                continue;
            }
            if (!(listAppend.same(target.operation.action) || listAppendOwned.same(target.operation.action))) {
                continue;
            }
            const count = body.rows.taken.at(body.rows.pool.at(op.inputs, 1));
            if (!is<Id<Constant>>(count)) {
                continue;
            }
            const value = program.value(count);
            if (is<ScalarConstant>(value)) {
                appendRow(counts, value.value.bits.word3);
            }
        }
    }
    return move(counts);
}

export function holdSites(program: Program): List<uint32> {
    let sites = createList<uint32>();
    const main = program.main;
    if (main === null) {
        return move(sites);
    }
    const body: borrow<Body> = program.rows.instances.at(main).code.body;
    let blocks = new BlockWalk(body);
    while (blocks.more()) {
        const block = blocks.next(body).block;
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const row = body.rows.operations.at(body.operation(block, i));
            if (!is<Pin | Unpin>(row.operation)) {
                continue;
            }
            const site = program.site(row.origin);
            appendRow(sites, site.start);
            appendRow(sites, site.end);
        }
    }
    return move(sites);
}
