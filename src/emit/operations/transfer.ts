import type { Verified } from "@core/bodies/verified";
import { Id } from "@base/identity/id";
import { TargetStep } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindUnknown, kindRegExp, kindMatch, kindInterface, kindShared, kindWeak, hasEntries, kindPosition, kindUnion, kindArray, kindError, kindList, kindString } from "@types/domains/domains";
import { pointer } from "../../layout/loan.js";
import { Common, Load, Address, Method, Cloned, Extract, Payload } from "../../tree/expression.js";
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
        if (row.access.read() && program.types.kind(path.type).same(kindInterface)) {
            const root = path.root;
            if (!is<Id<Slot>>(root)) return null;
            if (path.steps.count > 1) return null;
            if (path.steps.count === 1 && !is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(path.steps, 0)))) return null;
            const source = code.body.rows.slots.at(root);
            const object = source.content.read() ? variable : tree.expressions.add(new Load(variable));
            return new Assign(result, tree.expressions.add(new Address(object, false, false)));
        }
        if (!pointer(program, path.type, row.access)) return new Assign(result, variable);
        return new Assign(result, tree.expressions.add(new Address(variable, row.access.mutable(), false)));
    }
    const kind = program.types.kind(path.type);
    if (is<Copy>(row) && (kind.same(kindUnknown) || kind.same(kindRegExp) || kind.same(kindMatch) || kind.same(kindShared) || kind.same(kindWeak) || hasEntries(kind) || kind.same(kindPosition) || kind.same(kindString) || kind.same(kindError) || kind.same(kindList) || kind.same(kindArray) || kind.same(kindUnion) || program.rows.fieldsOf(path.type) !== null)) {
        return new Assign(result, tree.expressions.add(new Cloned(variable)));
    }
    const root = path.root;
    if (is<Move>(row) && is<Id<Slot>>(root) && tree.bindings.at(frame.name(root)).capture !== null) return null;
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
