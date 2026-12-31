import type { PreparedCall } from "../expressions/calls.js";
import { type Target, Device, type Invocation } from "@program/targets/control/bodies";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { IdList } from "@base/identity/list";
import type { ExternalId, ExternalKey } from "@core/storage/key";
import { devicePlace, noted } from "./checks.js";
import { encodedField } from "../../selection/native.js";
import { kindCallable } from "@types/domains/domains";
import { CountName, type Type } from "../../tree/type.js";
import { type Expression, Member } from "../../tree/expression.js";
import { type ExpressionId, invoke, member, reference, truth, invoke0 } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { converted, nativeCallee } from "./foreign.js";
import { combine } from "./combine.js";
import { valueType } from "../types/typing.js";
import { captureName } from "../types/environment.js";
import { Id } from "@base/identity/id";
import { rowCount } from "@platform/list";

function shared(frame: mut<Frame>, target: ExternalId, object: ExpressionId, site: uint32): ExpressionId {
    const actuals = frame.link.program.external(target).application.actuals;
    const type = frame.link.program.at(actuals, 0);
    const size = frame.link.program.types.size(frame.link.program.at(actuals, 1));
    if (size === null) {
        throw new Error("A shared allocation without its static extent");
    }
    let parameters = new IdList<Type>();
    parameters.append(valueType(frame.link, type));
    parameters.append(frame.link.plain(new CountName(size)));
    parameters.append(frame.link.plain(new CountName(site)));
    const types = frame.link.tree.types.run(parameters);
    const name = frame.link.names.functions.at(target).name;
    return frame.link.tree.addExpression(new Member(object, name, types));
}

function native(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    target: ExternalId,
    prepared: PreparedCall,
): ExpressionId {
    const external = frame.link.program.external(target);
    const effect = external.rules.effects.device;
    if (!frame.link.inDevice()) {
        throw new Error("A device operation outside device code");
    }
    if (effect === null) {
        // KERNEL02 refuses every host call that a device can come to. Two contradictory tests stand around this one.
        const abort = frame.link.library("std.os", "abort");
        const callee = reference(frame.link.tree, abort);
        return invoke0(frame.link.tree, callee);
    }
    const role = effect.role ?? "";
    const placed = effect.place;
    const signature = external.signature.inputs;
    const receiver = external.signature.receiver;
    const origin = prepared.site;
    if (role === "has" || role === "fail") {
        const literal = prepared.diagnostic;
        if (literal === null) {
            throw new Error("A device operation without its literal");
        }
        if (role === "fail") {
            return noted(frame, origin, 3, literal);
        }
        const answer = frame.link.current().answer(frame.link.program, literal);
        return truth(frame.link.tree, answer);
    }
    const object = receiver ? values.at(0) : null;
    let callee: ExpressionId;
    if (role === "shared" && object !== null) {
        if (frame.link.variant === null) {
            throw new Error("Shared memory outside launch");
        }
        const site = frame.link.variant.allocation();
        callee = shared(frame, target, object, site);
    } else {
        callee = nativeCallee(frame.link, target, object);
    }
    let inputs = new IdList<Expression>();
    for (let i: uint32 = receiver ? 1 : 0; i < values.count(); i += 1) {
        const value = values.at(i);
        const type = frame.link.program.input(frame.link.program.at(signature, i)).type;
        if (frame.link.program.types.kind(type).same(kindCallable)) {
            inputs.append(combine(frame, call, i, value));
            continue;
        }
        const field = encodedField(frame.link.program, type);
        const row = frame.link.names.functions.at(target);
        const conversion = frame.link.names.functions.conversion(row, i);
        inputs.append(
            field === null ? converted(frame.link, conversion, value, type) : member(frame.link.tree, value, field),
        );
    }
    if (placed) {
        inputs.append(devicePlace(frame.link, origin, ""));
    }
    return invoke(frame.link.tree, callee, inputs);
}

export function deviceCall(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    prepared: PreparedCall,
): ExpressionId | null {
    const target: borrow<Target> = call.target;
    let placed = false;
    if (is<Id<ExternalKey>>(target)) {
        const external = frame.link.program.external(target);
        if (external.deviceBody === null) {
            return native(frame, call, values, target, prepared);
        }
        const effect = external.rules.effects.device;
        if (effect === null) {
            throw new Error("Device method lacks its declaration");
        }
        placed = effect.place;
    }
    const child = call.device;
    if (child === null) {
        throw new Error("Missing closed device invocation");
    }
    const binding = frame.link.deviceRoutine(child);
    const callee = reference(frame.link.tree, binding);
    let inputs = new IdList<Expression>();
    inputs.append(frame.at());
    const body = frame.link.layout.selected.body(child, new Device());
    for (let i: uint32 = 0; i < rowCount(body.signature.captures); i += 1) {
        const captured = prepared.callee;
        if (captured === null) {
            throw new Error("Missing device closure environment");
        }
        inputs.append(member(frame.link.tree, captured, captureName(i)));
    }
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        inputs.append(values.at(i));
    }
    if (placed) {
        inputs.append(devicePlace(frame.link, prepared.site, ""));
    }
    return invoke(frame.link.tree, callee, inputs);
}
