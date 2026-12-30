import { Uint32Vector } from "@base/identity/uint32-vector";
import { IdList } from "@base/identity/list";
import { BindingRef, type StatementRef } from "@core/bodies/structure";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { fieldAt, fieldRun } from "../../layout/class.js";
import { captureIndex } from "../../selection/frames.js";
import type { Splits } from "../../selection/splits.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Reference } from "../../tree/expression.js";
import { Destructure, Inferred } from "../../tree/statement.js";
import { method0, reference, take } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { PackedValue, storedField } from "../values/packed.js";
import { movable } from "./moved.js";

export function splitRecords(reading: Reading, frame: mut<Frame>, statement: StatementRef): void {
    const splits: borrow<Splits | null> = frame.splits;
    if (splits === null || frame.link.inDevice()) {
        return;
    }
    let owners = new Uint32Vector(0xffff_ffff);
    for (let i: uint32 = 0; i < splits.count(); i += 1) {
        const owner = splits.at(i, statement);
        if (owner !== null) {
            owners.append(owner);
        }
    }
    for (let i: uint32 = 0; i < owners.count(); i += 1) {
        splitRecord(reading, frame, new BindingRef(reading.body.owner, owners.at(i)));
    }
}

// var kind, code = report^.unpack()
function splitRecord(reading: Reading, frame: mut<Frame>, id: BindingRef): void {
    const type = reading.body.binding(id).type;
    const home = rowAt(frame.storage, id.position);
    const name = frame.link.names.methods.transfer(type);
    if (
        name === null ||
        frame.kept(id) ||
        home.explicitEnd ||
        home.field !== null ||
        captureIndex(reading.body.signature, id.position) !== null ||
        frame.unfinished(id, 0) !== null
    ) {
        return;
    }
    const object = frame.local(id);
    if (!is<Reference>(frame.link.tree.expressions.at(object)) || !movable(frame.link.tree, object)) {
        return;
    }
    const count = fieldRun(frame.link.program, type).count;
    let bindings = new IdList<Binding>();
    let places = new IdList<Expression>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldAt(frame.link.program, type, i);
        const binding = frame.link.tree.bindings.add(new Binding(field.name));
        const place = reference(frame.link.tree, binding);
        if (is<PackedValue>(storedField(frame.link, type, i, place, field.type))) {
            return;
        }
        bindings.append(binding);
        places.append(place);
    }
    const owner = take(frame.link.tree, object);
    const call = method0(frame.link.tree, owner, name);
    if (count === 1) {
        frame.statement(new Inferred(bindings.at(0), call, false));
    } else {
        const names = frame.link.tree.bindings.run(bindings);
        frame.statement(new Destructure(names, call));
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        frame.part(id, i, places.at(i));
    }
}
