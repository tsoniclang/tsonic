import type { Selection } from "@program/targets/publication/select";
import type { InstanceId } from "@core/storage/key";
import { type mut, type uint32, type borrow } from "@platform/core";
import type { Refusal } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import { fieldName } from "../../layout/class.js";
import { bodyExecutor, valueExecutor } from "../../layout/driver.js";
import { internal } from "../../selection/diagnostic.js";
import { routinePath } from "../../selection/members.js";
import { arrowPath } from "../../selection/names.js";
import { DriverAction, DriverCall, DriverCalls, DriverRight, FrameCall, InstallCall } from "../../tree/driver.js";
import type { Tree } from "../../tree/tree.js";
import { type Forms, valueType } from "../types/typing.js";

function selectedCall(forms: Forms, id: InstanceId): DriverCall {
    const selected: borrow<Selection> = forms.layout.selection;
    const body = selected.facts.bodies.instance(id);
    const name = routinePath(forms.layout.routines.at(id));
    return new DriverCall(name, bodyExecutor(selected, body), selected.facts.failures.body(body));
}

function action(tree: mut<Tree>, forms: Forms, type: TypeId, construct: boolean): DriverAction {
    const path = arrowPath(type);
    const form = forms.layout.arrow(forms.program, type);
    tree.usage.name(path);
    if (construct) {
        tree.usage.store(path);
    } else {
        tree.usage.invoke(path);
    }
    return new DriverAction(path, form, valueExecutor(forms.layout.selection, type));
}

function input(forms: Forms, id: InstanceId, position: uint32): TypeId {
    const inputs = forms.program.instance(id).signature.inputs;
    return forms.program.input(forms.program.at(inputs, position)).type;
}

function right(tree: mut<Tree>, forms: Forms, result: TypeId, position: uint32): DriverRight {
    const name = fieldName(forms.program, forms.layout.fields, result, position);
    const type = forms.program.types.argument(result, position);
    return new DriverRight(name, action(tree, forms, type, false));
}

// Use the entries selected by the shared program even when the only user is a function value.
export function driverCalls(tree: mut<Tree>, forms: Forms): Refusal | null {
    const driver = forms.layout.selection.facts.driver;
    const executor = driver.executor;
    const frame = driver.frame;
    const install = driver.install;
    if (executor === null || (frame === null && install === null)) {
        return null;
    }
    let admission: FrameCall | null = null;
    let subscription: InstallCall | null = null;
    let stop: DriverAction | null = null;
    if (frame !== null) {
        if (forms.program.main === null && forms.layout.selection.facts.outside.taskRoot()) {
            tree.usage.invoke("crate::tsonic_driver::independent");
        }
        const result = forms.program.instance(frame).signature.result;
        const cancel = forms.program.types.fieldPosition(result, "stop");
        const signal = forms.program.types.fieldPosition(result, "wake");
        if (cancel === null || signal === null) {
            return internal("frame rights", null);
        }
        const poll = action(tree, forms, input(forms, frame, 0), true);
        const end = action(tree, forms, input(forms, frame, 1), true);
        const close = right(tree, forms, result, cancel);
        const notify = right(tree, forms, result, signal);
        admission = new FrameCall(selectedCall(forms, frame), poll, end, close, notify);
        stop = close.action;
    }
    if (install !== null) {
        const register = valueType(tree, forms, input(forms, install, 0));
        let detach = valueType(tree, forms, input(forms, install, 1));
        let question = valueType(tree, forms, input(forms, install, 2));
        const deliver = action(tree, forms, input(forms, install, 3), true);
        if (register === null || detach === null || question === null) {
            return internal("suspension inputs", null);
        }
        const body = forms.layout.selection.facts.bodies.instance(install);
        detach.permanent = forms.layout.selection.independentInput(body, 1);
        question.permanent = forms.layout.selection.independentInput(body, 2);
        subscription = new InstallCall(selectedCall(forms, install), register, detach, question, deliver);
        stop = action(tree, forms, forms.program.instance(install).signature.result, false);
    }
    if (stop === null) {
        return internal("driver stop", null);
    }
    const report = driver.report;
    const notify = report === null ? null : selectedCall(forms, report);
    const path = forms.layout.structs.path(executor);
    tree.usage.name(path);
    tree.driver = new DriverCalls(path, admission, subscription, stop, notify);
    return null;
}
