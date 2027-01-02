import { Id } from "../../../src/base/identity/id.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import { PairIndex } from "../../../src/base/identity/pair-index.js";
import {
    type Body,
    type TemplateTypes,
    omittedQuotes,
    omittedSelection,
    omittedView,
} from "../../../src/core/bodies/body.js";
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
import { Slot } from "../../../src/core/storage/slot.js";
import type { Release } from "../../../src/core/bodies/release.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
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

export function templatePresence(program: Program, name: string): List<uint32> {
    let result = createList<uint32>();
    let present: uint32 = 0;
    let omitted: uint32 = 0;
    for (let i: uint32 = 0; i < instanceCount(program); i += 1) {
        const instance = program.instance(new Id<InstanceKey>(i));
        if (instance.name === name) {
            if (instance.code.body.rows.template === null) {
                omitted += 1;
            } else {
                present += 1;
            }
        }
    }
    appendRow(result, present);
    appendRow(result, omitted);
    return move(result);
}

export function templateOmissions(program: Program): List<uint32> {
    let result = createList<uint32>();
    let quotes: uint32 = 0;
    let views: uint32 = 0;
    let selected: uint32 = 0;
    const rows: borrow<PairIndex> = program.rows.omissions;
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        const mask = rows.valueAt(i);
        if ((mask & omittedQuotes) !== 0) {
            quotes += 1;
        }
        if ((mask & omittedView) !== 0) {
            views += 1;
        }
        if ((mask & omittedSelection) !== 0) {
            selected += 1;
        }
    }
    appendRow(result, rows.count());
    appendRow(result, quotes);
    appendRow(result, views);
    appendRow(result, selected);
    return move(result);
}

export function templateSites(program: Program, index: uint32): List<uint32> {
    let result = createList<uint32>();
    const instance = program.instance(new Id<InstanceKey>(index));
    if (instance.name !== "visit") {
        return move(result);
    }
    const body: borrow<Body> = instance.code.body;
    const open: borrow<TemplateTypes | null> = body.rows.template;
    if (open === null) {
        throw new Error("Missing template of visit");
    }
    for (let i: uint32 = 0; i < open.slots.count(); i += 1) {
        const name = body.slot(new Id<Slot>(i)).name;
        const text = name === null ? null : name.text;
        if (text !== null && (text === "first" || text === "second")) {
            appendRow(result, i);
            appendRow(result, open.sourceSlot(i));
        }
    }
    for (let i: uint32 = 0; i < rowCount(open.calls); i += 1) {
        if (rowAt(open.calls, i) !== null) {
            appendRow(result, i);
            appendRow(result, open.sourceExpression(i));
        }
    }
    return move(result);
}

// Look up named declarations through their bindings. Slot numbers and binding numbers
// are different coordinates, even when one particular input assigns them in the same order.
export function templateLocals(program: Program, index: uint32): List<uint32> {
    let result = createList<uint32>();
    const instance = program.instance(new Id<InstanceKey>(index));
    if (instance.name !== "visit") {
        return move(result);
    }
    const body: borrow<Body> = instance.code.body;
    const open: borrow<TemplateTypes | null> = body.rows.template;
    if (open === null) {
        throw new Error("Missing template of visit");
    }
    const tree = body.structure();
    if (open.statementCount > rowCount(tree.statements) || open.bindingCount > rowCount(tree.bindings)) {
        throw new Error("Declared prefix exceeds the local structure");
    }
    for (let i: uint32 = 0; i < open.statementCount; i += 1) {
        const mapped = open.localStatement(open.sourceStatement(i));
        if (mapped === null || mapped !== i) {
            throw new Error("Statement without inverse");
        }
    }
    for (let i: uint32 = 0; i < open.expressions.count(); i += 1) {
        const mapped = open.localExpression(open.sourceExpression(i));
        if (mapped === null || mapped !== i) {
            throw new Error("Expression without inverse");
        }
    }
    for (let i: uint32 = 0; i < open.bindingCount; i += 1) {
        const local = rowAt(tree.bindings, i);
        const original = open.sourceBinding(i);
        const mapped = open.localBinding(original);
        if (mapped === null || mapped !== i) {
            throw new Error("Binding without inverse");
        }
        const name = body.slot(local.slot).name;
        const text = name === null ? null : name.text;
        if (text !== null && (text === "first" || text === "second")) {
            const declaration = local.declaration;
            if (declaration === null) {
                throw new Error("Missing declaration of a named local");
            }
            appendRow(result, i);
            appendRow(result, original);
            appendRow(result, declaration.position);
            appendRow(result, open.sourceStatement(declaration.position));
        }
    }
    return move(result);
}

export function droppedSites(
    program: Program,
    index: uint32,
    binding: uint32,
    statement: uint32,
    expression: uint32,
): boolean {
    const open: borrow<TemplateTypes | null> = program.instance(new Id<InstanceKey>(index)).code.body.rows.template;
    return (
        open !== null &&
        open.localBinding(binding) === null &&
        open.localStatement(statement) === null &&
        open.localExpression(expression) === null
    );
}

export function templateSuffix(program: Program, index: uint32, binding: boolean): List<uint32> {
    let result = createList<uint32>();
    const instance = program.instance(new Id<InstanceKey>(index));
    if (instance.name !== "visit") {
        return move(result);
    }
    const body: borrow<Body> = instance.code.body;
    const open: borrow<TemplateTypes | null> = body.rows.template;
    if (open === null) {
        throw new Error("Missing template of visit");
    }
    const count = binding ? open.bindingCount : open.statementCount;
    const tree = body.structure();
    const total = binding ? rowCount(tree.bindings) : rowCount(tree.statements);
    if (total < count) {
        throw new Error("Generated suffix overlaps the template");
    }
    appendRow(result, total - count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const source = binding ? open.sourceBinding(i) : open.sourceStatement(i);
        const mapped = binding ? open.localBinding(source) : open.localStatement(source);
        if (mapped === null || mapped !== i) {
            throw new Error("Missing retained position before a generated suffix");
        }
        appendRow(result, source);
    }
    for (let i = count; i < total; i += 1) {
        const mapped = binding ? open.localBinding(i) : open.localStatement(i);
        if (mapped !== null && mapped >= count) {
            throw new Error("A generated row received a source position");
        }
    }
    return move(result);
}

export function generatedSite(program: Program, index: uint32, binding: boolean): uint32 {
    const open: borrow<TemplateTypes | null> = program.instance(new Id<InstanceKey>(index)).code.body.rows.template;
    if (open === null) {
        throw new Error("Missing template of visit");
    }
    return binding ? open.sourceBinding(open.bindingCount) : open.sourceStatement(open.statementCount);
}

export function joinedArrows(program: Program): List<uint32> {
    let seen = new PairIndex();
    let result = createList<uint32>();
    const bodies = new BodyList(program);
    for (let i = bodies.instances; i < bodies.count; i += 1) {
        const original: borrow<Verified> = bodies.code(program, i);
        if (original.body.rows.joined !== null) {
            throw new Error("A closed arrow acquired extra obligations");
        }
        const extra: borrow<Verified> = bodies.written(program, i);
        const body: borrow<Body> = extra.body;
        if (seen.insert(body.rows.owner.serial, 0, i) !== null) {
            continue;
        }
        const open: borrow<TemplateTypes | null> = body.rows.template;
        if (open === null) {
            throw new Error("Missing template of a joined arrow");
        }
        // An exact member can supply the proof. Its actual failures matter even
        // when it needed no additional marks to satisfy the other applications.
        let fails = body.rows.joinedFailures();
        for (let j: uint32 = 0; j < body.operationCount(); j += 1) {
            const op = new Id<OperationRow>(j);
            if (is<Call>(body.row(op).operation) && extra.fails(op)) {
                fails = true;
            }
        }
        const input = body.rows.pool.at<Slot>(body.inputs, 0);
        let end: uint32 = 0;
        for (let j: uint32 = 0; j < extra.releaseCount(); j += 1) {
            const work = extra.release(new Id<Release>(j));
            const root = body.place(work.place).root;
            if (is<Id<Slot>>(root) && root.same(input)) {
                end = body.rows.joinedEnd(input) === 2 ? 2 : 1;
            }
        }
        if (end !== 0 || fails) {
            appendRow(result, open.path);
            appendRow(result, end);
            const failure: uint32 = fails ? 1 : 0;
            appendRow(result, failure);
        }
    }
    return move(result);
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
