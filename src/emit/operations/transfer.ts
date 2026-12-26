import type { Verified } from "@core/bodies/verified";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindArray, kindError, kindList, kindString } from "@types/domains/domains";
import { pointer } from "../../layout/loan.js";
import { Address, Method, Cloned } from "../../tree/expression.js";
import { Assign, Initialize, Store } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";
import { Access, place } from "../values/place.js";

export function transfer(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Borrow | Copy | Move | Write): Assign | Initialize | Store | null {
    const write = is<Write>(row) || (is<Borrow>(row) && row.access.mutable());
    const variable = place(tree, frame, program, code, new Access(row.place, write));
    if (variable === null) return null;
    if (is<Write>(row)) {
        if (row.view !== null) return null;
        const value = taken(tree, frame, program, row.value);
        if (value === null) return null;
        const path = code.body.rows.places.at(row.place);
        const object = frame.object;
        const root = path.root;
        if (object !== null && is<Id<Slot>>(root) && root.same(object) && path.steps.count === 1) return new Initialize(variable, value);
        if (is<Id<Slot>>(root) && tree.bindings.at(frame.name(root)).manual && path.steps.count === 0) return new Initialize(variable, value);
        return new Store(variable, value);
    }
    const result = frame.name(row.result);
    const path = code.body.rows.places.at(row.place);
    if (is<Borrow>(row)) {
        if (!pointer(program, path.type, row.access)) return new Assign(result, variable);
        return new Assign(result, tree.expressions.add(new Address(variable, row.access.mutable(), false)));
    }
    const kind = program.types.kind(path.type);
    if (is<Copy>(row) && (kind.same(kindString) || kind.same(kindError) || kind.same(kindList) || kind.same(kindArray) || program.rows.fieldsOf(path.type) !== null)) {
        return new Assign(result, tree.expressions.add(new Cloned(variable)));
    }
    const root = path.root;
    if (is<Move>(row) && is<Id<Slot>>(root) && tree.bindings.at(frame.name(root)).manual) {
        const address = tree.expressions.add(new Address(variable, false, false));
        return new Assign(result, tree.expressions.add(new Method(address, "read")));
    }
    return new Assign(result, variable);
}
