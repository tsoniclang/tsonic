import { occupied } from "../slots/space.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Direct, Arm, type Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { Copy, type Write } from "@core/operations/transfer";
import type { Slot } from "@core/storage/slot";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { ListAction, MachineTarget, SliceAction, listPush, slicePart } from "@core/operations/machine";

import type { Outline } from "@program/rows/outline";
import type { Run } from "../../tree/run.js";
import { kindChar, kindBoolean, kindList, kindUnion } from "@types/domains/domains";
import { Binding } from "../../tree/binding.js";
import { Instruction } from "../../tree/expression.js";
import { Address, type Expression, TextValue } from "../../tree/expression.js";
import { smallLiteral } from "../../tree/literal.js";
import { Assign, Evaluate, Hold, Declare, Group, Grow, PrefixArm, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Parameter, Type } from "../../tree/type.js";
import type { Frame } from "../frame/frame.js";
import { Access, place } from "../values/place.js";
import { Forms } from "../types/typing.js";
import { tag } from "../values/union.js";

// A fixed suffix needs one local per addition. Link the additions by
// their supplied predecessor, independently of the order of prefix rows.
function fixed(code: Verified, write: OperationId, outline: Outline, program: Program): boolean {
    const op = code.body.row(write).operation;
    if (!is<Write>(op)) {
        return false;
    }
    const type = code.body.place(op.place).type;
    if (!program.types.kind(type).same(kindList)) {
        return false;
    }
    const kind = program.types.kind(program.types.argument(type, 0));
    if (!kind.numeric() && !kind.same(kindChar) && !kind.same(kindBoolean)) {
        return false;
    }
    const block = outline.spot(write).block;
    const steps = code.prefix(write);
    for (let i: uint32 = 0; i < steps.count; i += 1) {
        const row = code.prefixRow(code.at(steps, i));
        if (outline.spot(row.step).block !== block) {
            return false;
        }
        const fill = code.body.row(row.step).operation;
        if (!is<Call>(fill) || row.canGive) {
            continue;
        }
        const target = fill.target;
        if (!is<MachineTarget>(target)) {
            return false;
        }
        const op = target.operation;
        if (is<SliceAction>(op) && slicePart.same(op.action)) {
            continue;
        }
        if (!is<ListAction>(op) || !listPush.same(op.action) || code.fails(row.step) || row.sources.count !== 1) {
            return false;
        }
    }
    return true;
}

function scalarFills(
    tree: mut<Tree>,
    code: Verified,
    write: OperationId,
    next: mut<Uint32Vector>,
    saved: mut<Uint32Vector>,
): void {
    const steps = code.prefix(write);
    for (let i: uint32 = 0; i < steps.count; i += 1) {
        const row = code.prefixRow(code.at(steps, i));
        const fill = code.body.row(row.step).operation;
        if (!is<Call>(fill)) {
            continue;
        }
        const target = fill.target;
        if (!is<MachineTarget>(target)) {
            continue;
        }
        const op = target.operation;
        if (!is<ListAction>(op) || !listPush.same(op.action)) {
            continue;
        }
        const before = code.source(code.at(row.sources, 0));
        if (!is<Direct>(before)) {
            throw new Error("Expected a straight list suffix");
        }
        next.replace(before.step.position, row.step.position + 1);
        saved.replace(row.step.position, tree.bindings.add(new Binding(null, null, false, null)).position + 1);
    }
}

// Record only the source which actually ran. A choice starts a fresh
// visit even if a previous iteration failed before reaching Replace.
export class Prefixes {
    private readonly given: Uint32Vector;
    private readonly reset: Uint32Vector;

    private readonly next: Uint32Vector;
    private readonly saved: Uint32Vector;

    constructor(code: Verified, tree: mut<Tree>, out: mut<IdList<Statement>>, program: Program, outline: Outline) {
        const allOperations = code.body.operationCount();
        const count: uint32 = code.prefixRowCount() === 0 ? 0 : allOperations;
        let given = zeros(count);
        let reset = zeros(count);
        let next = zeros(count);
        let saved = zeros(count);
        if (count !== 0) {
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const steps = code.prefix(id);
                let grant = false;
                let choice = false;
                for (let i: uint32 = 0; i < steps.count; i += 1) {
                    const row = code.prefixRow(code.at(steps, i));
                    if (row.canGive) {
                        grant = true;
                    }
                    for (let j: uint32 = 0; j < row.sources.count; j += 1) {
                        if (is<Arm>(code.source(code.at(row.sources, j)))) {
                            choice = true;
                        }
                    }
                }
                if (!grant) {
                    continue;
                }
                if (!choice && fixed(code, id, outline, program)) {
                    scalarFills(tree, code, id, next, saved);
                }
                let marker: uint32 = 1;
                if (choice) {
                    const name = tree.bindings.add(new Binding(null, null, false, null));
                    const type = new Type("u32", null, null, null);
                    out.append(tree.addStatement(new Declare(new Parameter(name, type))));
                    marker = name.position + 2;
                }
                for (let i: uint32 = 0; i < steps.count; i += 1) {
                    const row = code.prefixRow(code.at(steps, i));
                    if (row.canGive) {
                        given.replace(row.step.position, marker);
                    }
                    for (let j: uint32 = 0; j < row.sources.count; j += 1) {
                        const source = code.source(code.at(row.sources, j));
                        if (is<Arm>(source)) {
                            reset.replace(source.choice.position, marker);
                        }
                    }
                }
            }
        }
        this.given = move(given);
        this.reset = move(reset);
        this.next = move(next);
        this.saved = move(saved);
    }

    fill(tree: Tree, id: OperationId, statement: Statement): Statement {
        const name: uint32 = this.saved.count() === 0 ? 0 : this.saved.at(id.position);
        if (name === 0) {
            return statement;
        }
        if (!is<Evaluate>(statement)) {
            throw new Error("Expected a list addition");
        }
        const value = tree.expressions.at(statement.value);
        if (!is<Instruction>(value) || value.inputs.count !== 2) {
            throw new Error("Expected a two-input machine instruction");
        }
        const operation = value.operation;
        if (!is<ListAction>(operation) || !listPush.same(operation.action)) {
            throw new Error("Expected a list push instruction");
        }
        return new Hold(new Id<Binding>(name - 1), tree.expressions.item(value.inputs, 1));
    }

    private elements(tree: mut<Tree>, id: OperationId): Run<Expression> {
        let items = new IdList<Expression>();
        for (let at = this.next.at(id.position); at !== 0; at = this.next.at(at - 1)) {
            items.append(tree.read(new Id<Binding>(this.saved.at(at - 1) - 1)));
        }
        return tree.expressions.run(items);
    }

    // Preserve all ordinary operand evaluation and the source itself.
    // Join builds a suffix. A copying spread leaves the fresh Vec empty.
    prepare(tree: mut<Tree>, frame: Frame, code: Verified, id: OperationId, out: mut<IdList<Statement>>): boolean {
        if (this.given.count() === 0) {
            return false;
        }
        const before = this.reset.at(id.position);
        if (before > 1) {
            out.append(mark(tree, before, 0));
        }
        const marker = this.given.at(id.position);
        if (marker === 0) {
            return false;
        }
        if (marker > 1) {
            out.append(mark(tree, marker, id.position + 1));
        }
        const op = code.body.row(id).operation;
        if (is<Copy>(op)) {
            const empty = tree.expressions.add(new TextValue("", true));
            const result = frame.name(op.result);
            if (tree.bindings.at(result).manual) {
                out.append(tree.addStatement(new Assign(result, empty)));
            } else {
                tree.substitute(result, empty);
            }
        } else if (!is<Call>(op)) {
            throw new Error("Expected a checked copying append");
        }
        return true;
    }

    replace(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, id: OperationId): Id<Statement> | null {
        const steps = code.prefix(id);
        if (steps.count === 0) {
            return null;
        }
        let work = new IdList<Statement>();
        for (let i: uint32 = 0; i < steps.count; i += 1) {
            const row = code.prefixRow(code.at(steps, i));
            if (!row.canGive) {
                continue;
            }
            const marker = this.given.at(row.step.position);
            const active = marker > 1 ? new PrefixArm(new Id<Binding>(marker - 2), row.step.position + 1) : null;
            const op = code.body.row(id).operation;
            if (!is<Write>(op)) {
                throw new Error("Prefix without Write");
            }
            const elements = is<Call>(code.body.row(row.step).operation) ? this.elements(tree, row.step) : null;
            const growth = grow(tree, frame, program, code, new Replace(op, row.step, active, elements));
            work.append(tree.addStatement(growth));
        }
        if (work.count() === 0) {
            return null;
        }
        if (work.count() === 1) {
            return work.at(0);
        }
        const group = tree.block(work);
        return tree.addStatement(new Group(group));
    }
}

function mark(tree: mut<Tree>, marker: uint32, source: uint32): Id<Statement> {
    const value = tree.expressions.add(smallLiteral(new Type("u32", null, null, null), source));
    return tree.addStatement(new Assign(new Id<Binding>(marker - 2), value));
}

class Replace implements ImplicitlyCopyable {
    readonly write: Write;
    readonly source: OperationId;
    readonly active: PrefixArm | null;
    readonly elements: Run<Expression> | null;
    constructor(write: Write, source: OperationId, active: PrefixArm | null, elements: Run<Expression> | null) {
        this.elements = elements;
        this.write = write;
        this.source = source;
        this.active = active;
    }
}

function grow(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, at: Replace): Grow {
    const op = code.body.row(at.source).operation;
    const value = at.write.value;
    if (!is<Id<Slot>>(value)) {
        throw new Error("Missing prefix value");
    }
    const target = place(tree, frame, program, code, new Access(at.write.place, true, false));
    if (target === null) {
        throw new Error("Missing prefix destination");
    }
    const name = frame.name(value);
    // Grow swaps the two values. A live slot keeps its occupancy through the exchange.
    const manual = tree.bindings.at(name).manual;
    const incoming = tree.place(name, !manual, false);
    const suffix = manual ? occupied(tree, incoming, true) : incoming;
    const old = tree.expressions.add(new Address(target, true, true));
    const next = tree.expressions.add(new Address(suffix, true, true));
    const type = code.body.slot(value).type;
    const forms = new Forms(program, frame.layout);
    if (is<Copy>(op)) {
        const member = code.body.place(op.place).type;
        return new Grow(
            old,
            next,
            at.active,
            program.types.kind(type).same(kindUnion) ? tag(tree, forms, type, member, false) : null,
            null,
        );
    }
    if (!is<Call>(op)) {
        throw new Error("Missing prefix append");
    }
    const call = op.target;
    if (!is<MachineTarget>(call) || !is<ListAction>(call.operation)) {
        throw new Error("Expected a list append");
    }
    const arm = program.types.kind(type).same(kindUnion) ? tag(tree, forms, type, call.type, false) : null;
    return new Grow(old, next, at.active, arm, at.elements);
}
