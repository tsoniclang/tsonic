import { ArrayBuild, ArrayFill, Begin, ClosureBuild, Complete, Widen } from "../core/operations/build.js";
import type { Operation } from "../core/operations/operation.js";
import { Unpack } from "../core/operations/parts.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../core/operations/transfer.js";
import { replaceRow, rowAt } from "../platform/list.js";
import type { Program } from "../program/rows/program.js";
import { kindUnion } from "../types/domains/domains.js";
import type { TypeId } from "../types/rows/type-rows.js";
import { Address, arm, type Values } from "./values.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { concat, decimal, Expression, type Location, type Tree } from "./tree.js";
import type { Types } from "./types.js";

export function transfer(tree: mut<Tree>, at: Location, op: Operation, values: mut<Values>, types: Types): boolean {
    if (is<ClosureBuild>(op)) {
        const device = rowAt(types.program.kernels.devices, at.instance);
        const fixed = device.functions.lookup(at.operation, 0);
        if (fixed === null) return false;
        let args = "";
        for (let i: uint32 = 0; i < op.captures.count; i += 1) {
            const capture = values.rows.captures.at(values.rows.pool.at(op.captures, i));
            const value = values.taken(capture.value);
            if (value === null) return false;
            args = concat(args, concat(i === 0 ? "" : ", ", value));
        }
        const name = concat("Env", decimal(fixed));
        tree.assign(at, concat("v", decimal(op.result.position)), new Expression(name, concat(name, concat("(", concat(args, ")")))));
        return true;
    }
    return transferPlace(tree, at, op, values, types);
}

function transferPlace(tree: mut<Tree>, at: Location, op: Operation, values: mut<Values>, types: Types): boolean {
    if (is<Complete>(op) || is<Unpin>(op)) return true;
    if (is<Write>(op) || is<Copy>(op) || is<Move>(op) || is<Borrow>(op) || is<Pin>(op)) {
        const place = is<Write>(op) ? op.place : is<Copy>(op) ? op.place : is<Move>(op) ? op.place :
            is<Borrow>(op) ? op.place : is<Pin>(op) ? op.place : null;
        if (place === null) return false;
        const address = values.place(place);
        if (address === null) return false;
        if (is<Borrow>(op) || is<Pin>(op)) {
            const slot = is<Borrow>(op) ? op.result : is<Pin>(op) ? op.result : null;
            if (slot === null) return false;
            const parent = values.after(place);
            if (address.valid === "") {
                replaceRow(values.loans, slot.position, address);
                replaceRow(values.flush, slot.position, parent);
                return true;
            }
            const local = concat("v", decimal(slot.position));
            const type = types.name(values.rows.slots.at(slot).type);
            if (type === null) return false;
            const guard = concat("if (", concat(address.valid, ") { "));
            tree.line(at, concat(local, concat(" = ", concat(type, "();"))));
            tree.line(at, concat(guard, concat(local, concat(" = ", concat(address.text, "; }")))));
            const save = concat(address.text, concat(" = ", concat(local, "; ")));
            replaceRow(values.loans, slot.position, new Address(local, ""));
            replaceRow(values.flush, slot.position, concat(guard, concat(save, concat(parent, " }"))));
            return true;
        }
        if (address.valid !== "") tree.line(at, concat(concat("if (", address.valid), ") {"));
        if (is<Write>(op)) {
            const value = values.taken(op.value);
            if (value === null) return false;
            tree.line(at, concat(concat(concat(address.text, " = "), value), ";"));
            const after = values.after(place);
            if (after !== "") tree.line(at, after);
        } else {
            const slot = is<Copy>(op) ? op.result : is<Move>(op) ? op.result : null;
            if (slot === null) return false;
            const type = types.name(values.rows.slots.at(slot).type);
            if (type === null) return false;
            tree.assign(at, concat("v", decimal(slot.position)), new Expression(type, address.text));
            if (address.valid !== "") tree.line(at, concat(concat(concat(concat("} else { v", decimal(slot.position)), " = "), type), "();"));
        }
        if (address.valid !== "") tree.line(at, "}");
        return true;
    }
    return build(tree, at, op, values, types);
}

function build(tree: mut<Tree>, at: Location, op: Operation, values: Values, types: Types): boolean {
    if (is<Unpack>(op)) {
        for (let i: uint32 = 0; i < op.parts.count; i += 1) {
            const slot = values.rows.pool.at(op.parts, i);
            tree.line(at, concat(concat(concat(concat(concat(concat("v", decimal(slot.position)), " = v"), decimal(op.value.position)), ".f"), decimal(i)), ";"));
        }
        return true;
    }
    if (is<Widen>(op)) return widen(tree, at, op, values, types);
    if (!is<Begin>(op) && !is<ArrayBuild>(op) && !is<ArrayFill>(op)) return false;
    const destination = is<Begin>(op) ? op.result : is<ArrayBuild>(op) ? op.result : is<ArrayFill>(op) ? op.result : null;
    if (destination === null) return false;
    const name = types.name(values.rows.slots.at(destination).type);
    if (name === null) return false;
    let args = "";
    if (is<ArrayBuild>(op)) {
        for (let i: uint32 = 0; i < op.elements.count; i += 1) {
            const value = values.taken(values.rows.taken.at(values.rows.pool.at(op.elements, i)));
            if (value === null) return false;
            args = concat(args, concat((i === 0 ? "" : ", "), value));
        }
    }
    tree.assign(at, concat("v", decimal(destination.position)), new Expression(name, concat(concat(concat(name, "("), args), ")")));
    return true;
}

function widen(tree: mut<Tree>, at: Location, op: Widen, values: Values, types: Types): boolean {
    const value = values.taken(op.value);
    const name = types.name(op.to);
    if (value === null || name === null) return false;
    const target = concat("v", decimal(op.result.position));
    if (op.from.same(op.to)) {
        tree.assign(at, target, new Expression(name, value));
        return true;
    }
    const program: borrow<Program> = types.program;
    const tagged = program.types.kind(op.from).same(kindUnion);
    const count: uint32 = tagged ? program.types.alternativeCount(op.from) : 1;
    // Materialize before zeroing the destination. Only the active payload is copied.
    const saved = concat("source", decimal(at.operation));
    tree.line(at, concat("let ", concat(saved, concat(" = ", concat(value, ";")))));
    tree.assign(at, target, new Expression(name, concat(name, "()")));
    for (let i: uint32 = 0; i < count; i += 1) {
        const type: TypeId = tagged ? program.types.alternative(op.from, i) : op.from;
        const index = arm(program, op.to, type);
        if (index === null) return false;
        if (tagged) tree.line(at, concat("if (", concat(saved, concat(".tag == ", concat(decimal(i), "u) {")))));
        const payload = tagged ? concat(saved, concat(".f", decimal(i))) : saved;
        tree.line(at, concat(target, concat(".tag = ", concat(decimal(index), "u;"))));
        const field = concat(target, concat(".f", decimal(index)));
        tree.line(at, concat(field, concat(" = ", concat(payload, ";"))));
        if (tagged) tree.line(at, "}");
    }
    return true;
}
