import { Uint32Vector } from "@base/identity/uint32-vector";
import { PairIndex } from "@base/identity/pair-index";
import type { Block } from "../../tree/block.js";
import type { Tree } from "../../tree/tree.js";
import { routineStorage } from "../types/generic.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { mut, uint32 } from "@platform/core";
import { ConstructorBody } from "@program/targets/control/bodies";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Forms, contentType } from "../types/typing.js";
import { array } from "../values/array.js";
import { identity, needsStride } from "../../layout/class.js";
import { initializer } from "../types/packing.js";
import { type Initializer, ObjectValue, Variable } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { Assign, Declare, Hold, Installed, Return, Evaluate, type Statement } from "../../tree/statement.js";
import { Parameter } from "../../tree/type.js";

export function completeReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): ExpressionId {
    const type = page.bindingStorage(receiver);
    const kind = page.program.types.kind(type);
    if (kind.same(kindList)) {
        return frame.local(receiver);
    }
    if (kind.same(kindArray)) {
        let elements = new IdList<Expression>();
        const length = page.program.types.size(page.program.types.extent(type));
        if (length === null) {
            throw new Error("Missing closed Rust array length");
        }
        for (let i: uint32 = 0; i < length; i += 1) {
            const part = frame.part(page, receiver, i);
            elements.append(frame.tree.read(part));
        }
        return array(frame, page, type, elements);
    }
    const fields = page.program.fieldsOf(type);
    const forms = new Forms(page.program, page.layout);
    let initializers = new IdList<Initializer>();
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const part = frame.part(page, receiver, i);
            const value = frame.tree.receiverUse(part, true, false);
            const stored = initializer(frame.tree, forms, type, i, value);
            initializers.append(frame.tree.initializers.add(stored));
        }
    }
    const values = frame.tree.initializers.run(initializers);
    const path = page.layout.structs.path(type);
    frame.tree.usage.name(path);
    const marker = page.layout.families.marker(page.program, page.layout.fields, type);
    const explicit = marker !== null || (values.count === 0 && page.layout.families.applied(type));
    const actuals = explicit ? frame.type(page, receiver).actuals : null;
    return frame.expression(
        new ObjectValue(path, values, needsStride(page.program, page.layout.boxes, type), marker, actuals),
    );
}

// A class without a field and without an end is its own name in Rust, so a constructor needs no variable for it.
function emptyReceiver(page: Source, type: TypeId): boolean {
    const fields = page.program.fieldsOf(type);
    return (
        fields !== null &&
        fields.count === 0 &&
        !identity(page.program, type) &&
        !page.layout.carriesLoan(type) &&
        !page.layout.releasing.has(type)
    );
}

// The receiver and its separate fields become options: a way reaches this place with only some of them.
export function markReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
    const whole = frame.name(receiver);
    frame.tree.markMixed(whole);
    const fields = page.program.fieldsOf(page.bindingStorage(receiver));
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const part = frame.part(page, receiver, i);
            frame.tree.markMixed(part);
        }
    }
}

export function assembleReceiver(frame: mut<Frame>, page: Source, conditional: boolean): void {
    const form = page.body.form;
    if (!is<ConstructorBody>(form)) {
        throw new Error("Receiver completion outside a constructor");
    }
    const target = frame.name(form.receiver);
    if (emptyReceiver(page, page.bindingStorage(form.receiver))) {
        frame.assembled = true;
        return;
    }
    if (conditional) {
        markReceiver(frame, page, form.receiver);
    }
    const value = completeReceiver(frame, page, form.receiver);
    let assignment = new Assign(target, value);
    assignment.assembly = true;
    frame.statement(assignment);
    frame.assembled = true;
}

export function declareReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
    const name = frame.name(receiver);
    const owner = page.bindingStorage(receiver);
    if (emptyReceiver(page, owner)) {
        const whole = completeReceiver(frame, page, receiver);
        frame.tree.substitute(name, whole);
        return;
    }
    const whole = frame.type(page, receiver);
    frame.statement(new Declare(new Parameter(name, whole)));
    const fields = page.program.fieldsOf(owner);
    if (fields === null) {
        return;
    }
    const forms = new Forms(page.program, page.layout);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = page.program.field(page.program.at(fields, i));
        const type = contentType(frame.tree, forms, field.type, field.content, false);
        if (type === null) {
            throw new Error("Missing Rust constructor field type");
        }
        const slot = frame.part(page, receiver, i);
        const storage = routineStorage(frame.tree, page, field.declared, field.type, type);
        frame.statement(new Declare(new Parameter(slot, storage)));
    }
}

// A hold is only a spelling of the next installation if nothing else
// can observe it and no annotation, pattern or authored name is lost.
function installedValue(tree: Tree, hold: Hold | null, install: Installed): ExpressionId | null {
    if (hold === null) {
        return install.value;
    }
    const value = tree.expressionAt(install.value);
    if (
        !is<Variable>(value) ||
        !value.name.same(hold.target) ||
        value.write ||
        tree.mixed(value.name) ||
        tree.bindings.at(value.name).manual ||
        tree.reads(value.name) !== 1 ||
        hold.authored ||
        hold.annotation !== null ||
        hold.variant !== null
    ) {
        return null;
    }
    return hold.value;
}

function hasNotes(tree: Tree, block: Block): boolean {
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const position = tree.statementPosition(block, i);
        if (
            tree.notes.lookup(position, 0) !== null ||
            tree.notes.lookup(position, 1) !== null ||
            tree.notes.lookup(position, 2) !== null
        ) {
            return true;
        }
    }
    return false;
}

export function constructorBlock(frame: mut<Frame>, page: Source, receiver: BindingRef, block: Block): Block {
    if (block.count < 3 || hasNotes(frame.tree, block) || frame.tree.mixed(frame.name(receiver))) {
        return block;
    }
    const direct = directRecord(frame, page, receiver, block);
    if (direct.first !== block.first || direct.count !== block.count) {
        return direct;
    }
    return initializedParts(frame.tree, block);
}

// A conditional installation can have an earlier write on just one predecessor.
// Only consume the linear prefix. Its first write precedes every use of that
// receiver part because the selected program verifies initialization.
function initializedParts(tree: mut<Tree>, block: Block): Block {
    let pairs = new PairIndex();
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const row = tree.statement(block, i);
        if (is<Declare>(row) && !row.authored) {
            pairs.insert(row.variable.name.position, 0, i);
            continue;
        }
        if (is<Hold | Evaluate>(row)) {
            continue;
        }
        if (!is<Installed | Assign>(row)) {
            break;
        }
        if ((is<Installed>(row) && row.part.whole) || (is<Assign>(row) && !row.assembly)) {
            break;
        }
        const slot = is<Installed>(row) ? row.part.local : row.target;
        const declaration = pairs.lookup(slot.position, 0);
        if (declaration === null || tree.mixed(slot) || tree.unusedPart(slot) || tree.inlined(slot)) {
            continue;
        }
        if (pairs.insert(declaration, 1, i) === null) {
            pairs.insert(i, 2, declaration);
            count += 1;
        }
    }
    if (count === 0) {
        return block;
    }
    let rows = new IdList<Statement>();
    for (let i: uint32 = 0; i < block.count; i += 1) {
        if (pairs.lookup(i, 1) !== null) {
            continue;
        }
        const row = tree.statement(block, i);
        if (pairs.lookup(i, 2) !== null && is<Installed | Assign>(row)) {
            const name = is<Installed>(row) ? row.part.local : row.target;
            const value = is<Installed>(row) ? row.value : row.value;
            rows.append(tree.addStatement(new Hold(name, value), 0));
        } else {
            rows.append(new Id<Statement>(tree.statementPosition(block, i)));
        }
    }
    return tree.block(rows);
}

function directRecord(frame: mut<Frame>, page: Source, receiver: BindingRef, block: Block): Block {
    if (frame.observedPart || page.body.signature.fails) {
        return block;
    }
    const name = frame.name(receiver);
    const owner = page.bindingStorage(receiver);
    const fields = page.program.fieldsOf(owner);
    if (fields === null) {
        return block;
    }
    const end = block.count - 2;
    const completion = frame.tree.statement(block, end);
    const tail = frame.tree.statement(block, end + 1);
    if (
        !is<Assign>(completion) ||
        !completion.assembly ||
        !completion.target.same(name) ||
        !is<Return>(tail) ||
        tail.failure ||
        tail.value === null
    ) {
        return block;
    }
    const result = frame.tree.expressionAt(tail.value);
    const record = frame.tree.expressionAt(completion.value);
    if (!is<Variable>(result) || !result.name.same(name) || !is<ObjectValue>(record)) {
        return block;
    }
    const declaration = frame.tree.statement(block, 0);
    if (!is<Declare>(declaration) || !declaration.variable.name.same(name) || end < fields.count + 1) {
        return block;
    }
    let positions = new PairIndex();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const slot = frame.existingPart(receiver, i);
        const row = frame.tree.statement(block, i + 1);
        if (slot === null || !is<Declare>(row) || !row.variable.name.same(slot) || frame.tree.mixed(slot)) {
            return block;
        }
        positions.insert(slot.position, 0, i);
    }
    let order = new Uint32Vector(0xffff_ffff);
    let inputs = new IdList<Expression>();
    let hold: Hold | null = null;
    for (let i = fields.count + 1; i < end; i += 1) {
        const row = frame.tree.statement(block, i);
        if (hold === null && is<Hold>(row)) {
            hold = row;
            continue;
        }
        if (!is<Installed>(row) || row.part.whole || !row.part.owner.same(name)) {
            return block;
        }
        const field = positions.lookup(row.part.local.position, 0);
        const input = installedValue(frame.tree, hold, row);
        if (field === null || input === null || positions.insert(field, 1, 0) !== null) {
            return block;
        }
        order.append(field);
        inputs.append(input);
        hold = null;
    }
    if (hold !== null || inputs.count() !== fields.count) {
        return block;
    }
    const forms = new Forms(page.program, page.layout);
    let items = new IdList<Initializer>();
    for (let i: uint32 = 0; i < inputs.count(); i += 1) {
        const field = order.at(i);
        const init = initializer(frame.tree, forms, owner, field, inputs.at(i));
        items.append(frame.tree.initializers.add(init));
    }
    const values = frame.tree.initializers.run(items);
    const object = frame.expression(
        new ObjectValue(record.name, values, record.identity, record.marker, record.actuals),
    );
    let rows = new IdList<Statement>();
    rows.append(frame.tree.addStatement(new Return(object, tail.success, false), 0));
    return frame.tree.block(rows);
}
