import type { Constant } from "@core/storage/constant";
import { ConstantRead, readConstant } from "./argument.js";
import type { Verified } from "@core/bodies/verified";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindBoolean, kindIndex, kindEntry, kindInterface, kindUnion } from "@types/domains/domains";
import { IdList } from "@base/identity/list";
import { absence } from "../../layout/union.js";
import { pointer } from "../../layout/loan.js";
import { type Expression, Builtin, Optional, Lent, Common, Address, Method, Cloned, Extract, Payload } from "../../tree/expression.js";
import { Assign, Initialize, Store } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";
import { copyUnion, lendUnion } from "../values/union.js";
import { Access, place } from "../values/place.js";

export function transfer(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Borrow | Copy | Move | Write): Assign | Initialize | Store | null {
    const write = is<Write>(row) || (is<Borrow>(row) && row.access.mutable());
    const id = is<Write>(row) ? row.place : is<Copy>(row) ? row.place : is<Move>(row) ? row.place : row.place;
    const path = code.body.rows.places.at(id);
    // Absence is a singleton ZST, even inside a niche-optimized Option.
    // Its address needs alignment but no storage in the containing value.
    if (is<Borrow>(row) && write && absence(program, path.type)) {
        const args = tree.expressions.run(new IdList<Expression>());
        const value = tree.expressions.add(new Builtin("core::ptr::dangling_mut::<Option<core::convert::Infallible>>", args, false));
        return new Assign(frame.name(row.result), value);
    }
    const view = is<Borrow>(row) && row.access.read() && program.types.kind(path.type).same(kindInterface);
    const variable = place(tree, frame, program, code, new Access(id, write, view));
    if (variable === null) return null;
    if (is<Write>(row)) {
        const root = path.root;
        const value = written(tree, frame, program, code, row);
        if (value === null) return null;
        if (is<Id<Slot>>(root) && path.steps.count === 0 && frame.pending(code, root)) {
            return new Store(variable, tree.expressions.add(new Optional(value)));
        }
        const object = frame.object;
        if (object !== null && is<Id<Slot>>(root) && root.same(object) && path.steps.count === 1) return new Initialize(variable, value);
        if (is<Id<Slot>>(root) && tree.bindings.at(frame.name(root)).manual) return new Initialize(variable, value);
        return new Store(variable, value);
    }
    const result = frame.name(is<Copy>(row) ? row.result : is<Move>(row) ? row.result : row.result);
    if (is<Borrow>(row)) {
        if (row.access.read() && program.types.kind(path.type).same(kindUnion)) {
            return new Assign(result, lendUnion(tree, frame, program, path.type, variable));
        }
        if (!pointer(program, path.type, row.access, frame.layout)) return new Assign(result, variable);
        return new Assign(result, tree.expressions.add(new Address(variable, row.access.mutable(), false)));
    }
    const kind = program.types.kind(path.type);
    if (is<Copy>(row)) {
        const slot = code.body.rows.slots.at(row.result);
        if (!slot.content.owned() || kind.numeric() || kind.same(kindBoolean) || kind.same(kindIndex) || kind.same(kindEntry)) {
            return new Assign(result, variable);
        }
        if (kind.same(kindUnion) && (is<Lent>(tree.expressions.at(variable)) || !program.copies(path.type))) {
            return new Assign(result, copyUnion(tree, frame, program, path.type, variable));
        }
        if (frame.layout.bitwise(path.type)) return new Assign(result, variable);
        return new Assign(result, tree.expressions.add(new Cloned(variable)));
    }
    const root = path.root;
    const selected = tree.expressions.at(variable);
    if (is<Move>(row) && is<Common>(selected)) return null;
    if (is<Move>(row) && (is<Payload>(selected) || is<Extract>(selected))) {
        let owner = is<Extract>(selected) ? selected.value : selected.owner;
        if (is<Id<Slot>>(root) && tree.bindings.at(frame.name(root)).manual) {
            const pointer = tree.expressions.add(new Address(owner, false, false));
            owner = tree.expressions.add(new Method(pointer, "read"));
        }
        if (is<Extract>(selected)) return new Assign(result, tree.expressions.add(new Extract(owner, selected.tag, false, true, selected.boxed)));
        const payload = tree.expressions.add(new Method(owner, "unwrap"));
        if (!selected.boxed) return new Assign(result, payload);
        return new Assign(result, tree.expressions.add(new Method(payload, "into_inner")));
    }
    if (is<Move>(row) && is<Id<Slot>>(root) && tree.bindings.at(frame.name(root)).manual) {
        const address = tree.expressions.add(new Address(variable, false, false));
        return new Assign(result, tree.expressions.add(new Method(address, "read")));
    }
    return new Assign(result, variable);
}

function written(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Write): Id<Expression> | null {
    const path = code.body.rows.places.at(row.place);
    const root = path.root;
    const input = row.value;
    if (is<Id<Slot>>(root) && path.steps.count === 0 && code.body.rows.slots.at(root).content.read() && is<Id<Constant>>(input)) {
        return readConstant(tree, frame, program, new ConstantRead(path.type, input, false));
    }
    return taken(tree, frame, program, input);
}
