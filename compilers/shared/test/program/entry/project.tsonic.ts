import { Id } from "../../../src/base/identity/id.js";
import type { Body, TemplateTypes } from "../../../src/core/bodies/body.js";
import { Start } from "../../../src/core/bodies/expressions.js";
import type { Child } from "../../../src/core/bodies/links.js";
import { BlockWalk } from "../../../src/core/bodies/walk.js";
import { Call } from "../../../src/core/operations/call.js";
import { Leave, ReturnExit } from "../../../src/core/operations/control.js";
import { Pin, Unpin } from "../../../src/core/operations/transfer.js";
import { type Constant, ScalarConstant } from "../../../src/core/storage/constant.js";
import { Error, is, move, type borrow, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowCount, rowAt } from "../../../src/platform/list.js";
import { type ClosureKey, InstanceKey } from "../../../src/core/storage/key.js";
import type { Program } from "../../../src/program/rows/program.js";
import { listAppend, listAppendOwned, ListAction, MachineTarget } from "../../../src/core/operations/machine.js";
import { typeName } from "../../../src/types/rows/type-names.js";

export function instanceCount(program: Program): uint32 {
    return program.rows.instances.count();
}
export function constantCount(program: Program): uint32 {
    return program.rows.constants.count();
}
export function scalarWords(program: Program): List<uint32> {
    let words = createList<uint32>();
    for (let i: uint32 = 0; i < program.rows.constants.count(); i += 1) {
        const value = program.value(new Id<Constant>(i));
        if (is<ScalarConstant>(value)) {
            appendRow(words, value.value.bits.word3);
        }
    }
    return move(words);
}
export function moduleConstantCount(program: Program): uint32 {
    return program.rows.moduleConstants.count();
}

export function templatePaths(program: Program, index: uint32): List<uint32> {
    let paths = createList<uint32>();
    const owner = new Id<InstanceKey>(index);
    const instance = program.instance(owner);
    if (instance.name !== "visit") {
        return move(paths);
    }
    const host: borrow<TemplateTypes | null> = instance.code.body.rows.template;
    if (host === null) {
        throw new Error("Missing template of visit");
    }
    appendRow(paths, host.path);
    for (let i: uint32 = 0; i < program.rows.closures.count(); i += 1) {
        const arrow = program.closure(new Id<ClosureKey>(i));
        if (arrow.owner.same(owner)) {
            const open: borrow<TemplateTypes | null> = arrow.code.body.rows.template;
            if (open === null) {
                throw new Error("Missing arrow template");
            }
            appendRow(paths, open.path);
        }
    }
    return move(paths);
}

export function declaredCalls(program: Program, index: uint32): List<uint32> {
    let result = createList<uint32>();
    const instance = program.rows.instances.at(new Id<InstanceKey>(index));
    if (instance.name !== "discard") {
        return move(result);
    }
    const body: borrow<Body> = instance.code.body;
    const open: borrow<TemplateTypes | null> = body.rows.template;
    if (
        open === null ||
        rowCount(open.calls) !== rowCount(body.structure().expressions) ||
        open.expressions.count() !== rowCount(open.calls)
    ) {
        return move(result);
    }
    appendRow(result, body.operationCount());
    appendRow(result, open.owner.serial);
    const missing: uint32 = 0;
    for (let i: uint32 = 0; i < open.expressions.count(); i += 1) {
        const key = rowAt(open.calls, i);
        const expression = rowAt(body.structure().expressions, i);
        if (is<Start<Child>>(expression.kind) && expression.kind.background) {
            if (key !== null || !open.expressions.at(i).same(expression.type)) {
                return createList<uint32>();
            }
            continue;
        }
        appendRow(result, open.expressions.at(i).position);
        appendRow<uint32>(result, is<InstanceKey>(key) && !key.made() ? key.declaration().position + 1 : missing);
        appendRow<uint32>(result, is<InstanceKey>(key) ? key.actuals.start : missing);
    }
    return move(result);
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
