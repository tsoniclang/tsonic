import { fieldWidth } from "../values/number.js";
import { readPassing, type TypeId } from "@types/rows/type-rows";
import { FieldStep, type Place, TargetStep } from "@core/storage/place";
import { detached } from "../slots/space.js";
import type { Constant } from "@core/storage/constant";
import type { OperationId } from "@core/operations/operation";
import { jobAt, ConstantRead, readConstant } from "./argument.js";
import type { Verified } from "@core/bodies/verified";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindChar, kindBoolean, kindIndex, kindEntry, kindInterface, kindUnion } from "@types/domains/domains";
import { IdList } from "@base/identity/list";
import { nativeOwner } from "../../layout/class.js";
import { absence } from "../../layout/union.js";
import { pointer } from "../../layout/loan.js";
import {
    type Expression,
    Adapt,
    Cast,
    Field,
    Builtin,
    Optional,
    Lent,
    Common,
    Address,
    Method,
    Cloned,
    Extract,
    Payload,
} from "../../tree/expression.js";
import { Assign, Initialize, Installed, Store } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";
import { copyUnion, lendUnion } from "../values/union.js";
import { Access, place } from "../values/place.js";

function held(code: Verified, path: Place): boolean {
    const root = path.root;
    if (path.steps.count === 0) {
        return !is<Id<Slot>>(root) || code.body.slot(root).content.owned();
    }
    const last = code.body.step(code.body.at(path.steps, path.steps.count - 1));
    return !is<TargetStep>(last);
}

function writesPlace(tree: Tree, frame: Frame, code: Verified, row: Borrow): boolean {
    if (!row.access.mutable()) {
        return false;
    }
    return tree.bindings.at(frame.name(row.result)).manual || !frame.uses.placedCallee(code, row);
}

export function transfer(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    operation: OperationId,
): Assign | Initialize | Installed | Store | null {
    const row = code.body.row(operation).operation;
    if (!is<Borrow>(row) && !is<Copy>(row) && !is<Move>(row) && !is<Write>(row)) {
        return null;
    }
    if (!is<Write>(row)) {
        const job = jobAt(tree, frame, program, operation, 0);
        if (job !== null) {
            return new Assign(frame.name(is<Borrow>(row) ? row.result : is<Move>(row) ? row.result : row.result), job);
        }
    }
    const write = is<Write>(row) || (is<Borrow>(row) && writesPlace(tree, frame, code, row));
    const id = is<Write>(row) ? row.place : is<Copy>(row) ? row.place : is<Move>(row) ? row.place : row.place;
    const path = code.body.place(id);
    if (is<Borrow>(row) && write && absence(program, path.type)) {
        return absentLoan(tree, frame, row);
    }
    const from = path.root;
    if (
        !is<Write>(row) &&
        is<Id<Slot>>(from) &&
        (frame.uses.presenceOnly(from.position) || frame.uses.walks.source(from) !== null)
    ) {
        const to = is<Copy>(row) ? row.result : is<Move>(row) ? row.result : row.result;
        const source = tree.read(frame.name(from));
        const payload =
            frame.uses.walks.source(from) !== null &&
            program.types.kind(code.body.slot(from).type).same(kindUnion) &&
            !program.types.kind(path.type).same(kindUnion);
        return new Assign(frame.name(to), payload ? tree.expressions.add(new Method(source, "unwrap")) : source);
    }
    const loan = is<Borrow>(row)
        ? row.access
        : is<Copy>(row) && frame.uses.original(row.result.position)
          ? readPassing
          : null;
    const view = loan !== null && loan.read() && program.types.kind(path.type).same(kindInterface);
    const variable = place(tree, frame, program, code, new Access(id, write, view));
    if (variable === null) {
        return null;
    }
    if (is<Write>(row)) {
        const value = written(tree, frame, program, code, operation);
        if (value === null) {
            return null;
        }
        const assignment = initialized(tree, variable, value);
        return store(tree, frame, code, row, assignment);
    }
    const output = is<Copy>(row) ? row.result : is<Move>(row) ? row.result : row.result;
    const result = frame.name(output);
    if (loan !== null) {
        const root = path.root;
        if (is<Id<Slot>>(root) && (frame.uses.original(root.position) || frame.uses.measured(root.position))) {
            return new Assign(result, variable);
        }
        if (loan.read() && program.types.kind(path.type).same(kindUnion)) {
            if (frame.uses.whole(output.position)) {
                return new Assign(result, tree.expressions.add(new Address(variable, false, true)));
            }
            return new Assign(result, lendUnion(tree, frame, program, path.type, variable));
        }
        if (!pointer(program, path.type, loan, frame.layout)) {
            return new Assign(result, variable);
        }
        const reference = tree.reference(result);
        const target =
            nativeOwner(program, path.type) && held(code, path)
                ? tree.expressions.add(new Field(variable, "0"))
                : variable;
        return new Assign(result, tree.expressions.add(new Address(target, loan.mutable(), reference)));
    }
    if (is<Copy>(row)) {
        const owned = code.body.slot(row.result).content.owned();
        return new Assign(result, owned ? copied(tree, frame, program, path.type, variable) : variable);
    }
    if (is<Move>(row)) {
        return moved(tree, frame, code, row, variable);
    }
    return new Assign(result, variable);
}

function moved(tree: mut<Tree>, frame: Frame, code: Verified, row: Move, variable: Id<Expression>): Assign | null {
    const result = frame.name(row.result);
    const root = code.body.place(row.place).root;
    const selected = tree.expressions.at(variable);
    if (is<Common>(selected)) {
        return null;
    }
    if (is<Payload>(selected) || is<Extract>(selected)) {
        let owner = is<Extract>(selected) ? selected.value : selected.owner;
        if (is<Id<Slot>>(root) && tree.bindings.at(frame.name(root)).manual) {
            const pointer = tree.expressions.add(new Address(owner, false, false));
            owner = tree.verified(new Method(pointer, "read"));
        }
        if (is<Extract>(selected)) {
            return new Assign(
                result,
                tree.expressions.add(new Extract(owner, selected.tag, false, true, selected.boxed)),
            );
        }
        const payload = tree.expressions.add(new Method(owner, "unwrap"));
        if (!selected.boxed) {
            return new Assign(result, payload);
        }
        return new Assign(result, tree.expressions.add(new Method(payload, "into_inner")));
    }
    if (
        is<Id<Slot>>(root) &&
        (tree.bindings.at(frame.name(root)).manual || (frame.building(root) && !frame.assembled))
    ) {
        const address = tree.expressions.add(new Address(variable, false, false));
        const read = tree.verified(new Method(address, "read"));
        return new Assign(result, detached(tree, frame, code, row.place, read));
    }
    return new Assign(result, variable);
}

function copied(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    type: TypeId,
    variable: Id<Expression>,
): Id<Expression> {
    const kind = program.types.kind(type);
    if (
        kind.numeric() ||
        kind.same(kindChar) ||
        kind.same(kindBoolean) ||
        kind.same(kindIndex) ||
        kind.same(kindEntry)
    ) {
        return variable;
    }
    if (kind.same(kindUnion) && (is<Lent>(tree.expressions.at(variable)) || !program.copies(type))) {
        return copyUnion(tree, frame, program, type, variable);
    }
    if (frame.layout.bitwise(type)) {
        return variable;
    }
    return tree.expressions.add(new Cloned(variable));
}

function initialized(tree: mut<Tree>, target: Id<Expression>, value: Id<Expression>): Initialize {
    const row = tree.expressions.at(target);
    if (is<Cast>(row) && (row.type === "u64" || row.type === "i64")) {
        return new Initialize(row.value, fieldWidth(tree, value, row.type === "i64", true));
    }
    if (!is<Adapt>(row) || (row.form !== "raw-result" && row.form !== "raw-constant")) {
        return new Initialize(target, value);
    }
    const form = row.form === "raw-result" ? "raw-store" : "raw-store-const";
    return new Initialize(row.value, tree.expressions.add(new Adapt(value, form)));
}

export function written(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    operation: OperationId,
): Id<Expression> | null {
    const row = code.body.row(operation).operation;
    if (!is<Write>(row)) {
        return null;
    }
    const job = jobAt(tree, frame, program, operation, 0);
    if (job !== null) {
        return job;
    }
    const path = code.body.place(row.place);
    const root = path.root;
    const input = row.value;
    if (
        is<Id<Slot>>(root) &&
        path.steps.count === 0 &&
        code.body.slot(root).content.read() &&
        is<Id<Constant>>(input)
    ) {
        return readConstant(tree, frame, program, new ConstantRead(path.type, input, false));
    }
    return taken(tree, frame, program, input);
}

// A borrowed absence is a singleton ZST, even in a niche-optimized Option.
// Its address needs alignment but no storage in the containing value.
function absentLoan(tree: mut<Tree>, frame: Frame, row: Borrow): Assign {
    const args = tree.expressions.run(new IdList<Expression>());
    const value = tree.expressions.add(
        new Builtin("core::ptr::dangling_mut::<Option<core::convert::Infallible>>", args, false),
    );
    return new Assign(frame.name(row.result), value);
}

function store(
    tree: mut<Tree>,
    frame: Frame,
    code: Verified,
    row: Write,
    write: Initialize,
): Initialize | Installed | Store {
    const path = code.body.place(row.place);
    const root = path.root;
    if (!is<Id<Slot>>(root)) {
        return new Store(write.place, write.value);
    }
    if (path.steps.count === 0 && frame.pending(code, root)) {
        return new Store(write.place, tree.expressions.add(new Optional(write.value)));
    }
    if (frame.building(root) && frame.assembled) {
        return new Store(write.place, write.value);
    }
    const name = frame.name(root);
    const binding = tree.bindings.at(name);
    if (
        binding.guarded !== 0 &&
        path.steps.count === 1 &&
        !frame.layout.bitwise(path.type) &&
        !frame.layout.releasing.has(path.type)
    ) {
        const step = code.body.step(code.body.at(path.steps, 0));
        if (is<FieldStep>(step)) {
            return new Installed(name, step.position, write.place, write.value);
        }
    }
    if (binding.manual || (frame.building(root) && path.steps.count === 1)) {
        return write;
    }
    return new Store(write.place, write.value);
}
