import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Arm, type Verified } from "@core/bodies/verified";
import { BuiltInTarget, Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { Copy, type Write } from "@core/operations/transfer";
import type { Slot } from "@core/storage/slot";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindUnion } from "@types/domains/domains";
import { Binding } from "../../tree/binding.js";
import { Address, TextValue } from "../../tree/expression.js";
import { Literal } from "../../tree/literal.js";
import { Assign, Declare, Group, Grow, PrefixArm, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Parameter, Type } from "../../tree/type.js";
import type { Frame } from "../frame/frame.js";
import { Access, place } from "../values/place.js";
import { tag } from "../values/union.js";

// Record only the source which actually ran. A choice starts a fresh
// visit even if a previous iteration failed before reaching Replace.
export class Prefixes {
    private readonly given: Uint32Vector;
    private readonly reset: Uint32Vector;

    constructor(code: Verified, tree: mut<Tree>, out: mut<IdList<Statement>>) {
        const allOperations = code.body.operationCount();
        const count: uint32 = code.prefixRowCount() === 0 ? 0 : allOperations;
        let given = zeros(count);
        let reset = zeros(count);
        if (count !== 0) {
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const steps = code.prefix(id);
                let grant = false;
                let choice = false;
                for (let i: uint32 = 0; i < steps.count; i += 1) {
                    const row = code.prefixRow(code.at(steps, i));
                    if (row.canGive) grant = true;
                    for (let j: uint32 = 0; j < row.sources.count; j += 1) {
                        if (is<Arm>(code.source(code.at(row.sources, j)))) choice = true;
                    }
                }
                if (!grant) continue;
                let marker: uint32 = 1;
                if (choice) {
                    const name = tree.bindings.add(new Binding(0, null, false, null));
                    const type = new Type("u32", null, null, null);
                    out.append(tree.addStatement(new Declare(new Parameter(name, type))));
                    marker = name.position + 2;
                }
                for (let i: uint32 = 0; i < steps.count; i += 1) {
                    const row = code.prefixRow(code.at(steps, i));
                    if (row.canGive) given.replace(row.step.position, marker);
                    for (let j: uint32 = 0; j < row.sources.count; j += 1) {
                        const source = code.source(code.at(row.sources, j));
                        if (is<Arm>(source)) reset.replace(source.choice.position, marker);
                    }
                }
            }
        }
        this.given = move(given);
        this.reset = move(reset);
    }

    // Preserve all ordinary operand evaluation and the source itself.
    // Join builds a suffix. A copying spread leaves the fresh Vec empty.
    prepare(tree: mut<Tree>, frame: Frame, code: Verified, id: OperationId, out: mut<IdList<Statement>>): boolean {
        if (this.given.count() === 0) return false;
        const before = this.reset.at(id.position);
        if (before > 1) out.append(mark(tree, before, 0));
        const marker = this.given.at(id.position);
        if (marker === 0) return false;
        if (marker > 1) out.append(mark(tree, marker, id.position + 1));
        const op = code.body.row(id).operation;
        if (is<Copy>(op)) {
            const empty = tree.expressions.add(new TextValue("", true));
            const result = frame.name(op.result);
            if (tree.bindings.at(result).manual) out.append(tree.addStatement(new Assign(result, empty)));
            else tree.substitute(result, empty);
        } else if (!is<Call>(op)) throw new Error("Expected a checked copying append");
        return true;
    }

    replace(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, id: OperationId): Id<Statement> | null {
        const steps = code.prefix(id);
        if (steps.count === 0) return null;
        let work = new IdList<Statement>();
        for (let i: uint32 = 0; i < steps.count; i += 1) {
            const row = code.prefixRow(code.at(steps, i));
            if (!row.canGive) continue;
            const marker = this.given.at(row.step.position);
            const active = marker > 1 ? new PrefixArm(new Id<Binding>(marker - 2), row.step.position + 1) : null;
            const op = code.body.row(id).operation;
            if (!is<Write>(op)) throw new Error("Prefix without Write");
            const growth = grow(tree, frame, program, code, new Replace(op, row.step, active));
            work.append(tree.addStatement(growth));
        }
        if (work.count() === 0) return null;
        if (work.count() === 1) return work.at(0);
        const group = tree.block(work);
        return tree.addStatement(new Group(group));
    }
}

function mark(tree: mut<Tree>, marker: uint32, source: uint32): Id<Statement> {
    const value = tree.expressions.add(new Literal(new Type("u32", null, null, null), 0, source));
    return tree.addStatement(new Assign(new Id<Binding>(marker - 2), value));
}

class Replace implements ImplicitlyCopyable {
    readonly write: Write;
    readonly source: OperationId;
    readonly active: PrefixArm | null;
    constructor(write: Write, source: OperationId, active: PrefixArm | null) {
        this.write = write;
        this.source = source;
        this.active = active;
    }
}

function grow(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, at: Replace): Grow {
    const op = code.body.row(at.source).operation;
    const value = at.write.value;
    if (!is<Id<Slot>>(value)) throw new Error("Missing prefix value");
    const target = place(tree, frame, program, code, new Access(at.write.place, true, false));
    if (target === null) throw new Error("Missing prefix destination");
    const name = frame.name(value);
    const incoming = tree.read(name);
    const suffix = tree.bindings.at(name).manual ? tree.dereference(incoming) : incoming;
    const old = tree.expressions.add(new Address(target, true, true));
    const next = tree.expressions.add(new Address(suffix, true, true));
    const type = code.body.slot(value).type;
    if (is<Copy>(op)) {
        const member = code.body.place(op.place).type;
        return new Grow(old, next, at.active, program.types.kind(type).same(kindUnion) ? tag(program, type, member, false) : null, false);
    }
    if (!is<Call>(op)) throw new Error("Missing prefix append");
    const call = op.target;
    if (!is<BuiltInTarget>(call)) throw new Error("Expected a list append");
    const arm = program.types.kind(type).same(kindUnion) ? tag(program, type, call.type, false) : null;
    return new Grow(old, next, at.active, arm, true);
}
