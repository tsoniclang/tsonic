import { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import { builtShared } from "@types/builtins/operations";
import { sharedFunction } from "../values/shared.js";
import type { ExternalId, ExternalKey } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import { Refusal, siteOf } from "@program/targets/refusal";
import { concat } from "../../platform/format.js";
import { internal } from "../../selection/diagnostic.js";
import { arrowPath, externalName } from "../../selection/names.js";
import { Builtin, type Expression, Indirect, OwnerSlot, RuntimeOperation, Variable } from "../../tree/expression.js";
import { type Effects, Routine } from "../../tree/routine.js";
import { Run } from "../../tree/run.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { WorkerCall, type Parameter, type Type } from "../../tree/type.js";
import { placeText } from "../frame/link.js";
import { contentType, type Forms, valueType } from "../types/typing.js";

export function addresses(key: string): boolean {
    return (
        key === "pointer.address" ||
        key === "pointer.view" ||
        key === "pointer.edit" ||
        key === "pointer.heapAllocate" ||
        key === "pointer.freeBlock" ||
        key === "pointer.copyPrefix" ||
        key === "pointer.offset" ||
        key === "pointer.read" ||
        key === "pointer.write"
    );
}

function endpoint(key: string): boolean {
    return (
        key === "io.adopt" ||
        key === "io.acquire" ||
        key === "io.standard" ||
        key === "io.file" ||
        key === "io.descriptor" ||
        key === "io.close"
    );
}

export function runtimeBody(
    tree: mut<Tree>,
    forms: Forms,
    id: ExternalId,
    inputs: Run<Parameter>,
    effects: Effects,
): Refusal | null {
    const row = forms.program.external(id);
    const role = row.rules.effects.runtime;
    const site = siteOf(forms.program, row.origin);
    if (role === null) {
        return internal("missing runtime role", site);
    }
    tree.usage.role(role);
    const raw = addresses(role);
    const task = tree.application && (role === "task.suspend" || role === "task.background" || role === "task.spawn");
    const slot = role === "loop.slot" || role === "process.slot" || role === "thread.slot";
    const thread = role === "thread.spawn" || role === "thread.join";
    if (
        !thread &&
        !task &&
        !raw &&
        !slot &&
        !endpoint(role) &&
        role !== "loop.idle" &&
        role !== "pointer.cast" &&
        role !== "target.linux" &&
        role !== "diagnostics.stack" &&
        role !== "failure.damaged" &&
        role !== "failure.detail" &&
        role !== "failure.claim"
    ) {
        return new Refusal("RUST_LINK", concat("Unavailable Rust runtime operation ", role), site);
    }
    let worker: WorkerCall | null = null;
    if (role === "task.spawn" || role === "thread.spawn") {
        const operation = forms.program.input(forms.program.at(row.signature.inputs, 0)).type;
        const form = forms.layout.arrow(forms.program, operation);
        if (!form.sent || !form.consumes) {
            return new Refusal("RUST_LINK", "A worker needs an independently owned operation", site);
        }
        tree.usage.invoke(arrowPath(operation));
        const output = forms.program.types.argument(row.signature.result, 0);
        worker = new WorkerCall(form.plain, forms.layout.releasePolicy(output));
    }
    let element: Type | null = null;
    if (role === "pointer.cast") {
        element = valueType(tree, forms, forms.program.types.argument(row.signature.result, 0));
        if (element === null) {
            return internal("pointer cast result element", site);
        }
    } else if (role === "pointer.heapAllocate" || role === "pointer.freeBlock") {
        const actuals = row.application.actuals;
        if (actuals.count !== 1) {
            return internal("pointer element argument", site);
        }
        element = valueType(tree, forms, forms.program.at(actuals, 0));
        if (element === null) {
            return internal("pointer element layout", site);
        }
    }
    const place = placeText(forms.program, row.origin);
    const result = contentType(tree, forms, row.signature.result, row.signature.content, false);
    if (result === null) {
        return internal("runtime result", site);
    }
    const idle = tree.idle;
    const value =
        role === "loop.idle" && idle !== null
            ? tree.expressions.add(new Builtin(idle.path, new Run<Expression>(0, 0), idle.fails))
            : slot
              ? ownerSlot(tree, forms, id, inputs, result)
              : tree.expressions.add(new RuntimeOperation(role, inputs, element, place, worker));
    if (value === null) {
        return internal("shared slot owner", site);
    }
    let rows = new IdList<Statement>();
    rows.append(tree.addStatement(new Return(value, effects.fails, false)));
    const body = tree.block(rows);
    tree.items.add(new Routine(externalName(id), inputs, result, body, effects));
    return null;
}

// A second declaration of the same closed role forwards the owned factory
// to the first. Only the canonical routine publishes the owner.
function ownerSlot(
    tree: mut<Tree>,
    forms: Forms,
    id: ExternalId,
    inputs: Run<Parameter>,
    result: Type,
): Id<Expression> | null {
    const row = forms.program.external(id);
    const payload = forms.program.types.argument(row.signature.result, 0);
    const factory = tree.parameters.at(tree.parameters.item(inputs, 0)).name;
    const input = tree.expressions.add(new Variable(factory));
    const role = row.rules.effects.runtime;
    if (role === null) {
        return null;
    }
    const scope: uint32 = role === "loop.slot" ? 1 : role === "thread.slot" ? 2 : 0;
    const previous = tree.ownerSlots.lookup(payload.position, scope);
    if (previous !== null) {
        let args = new IdList<Expression>();
        args.append(input);
        const run = tree.expressions.run(args);
        return tree.expressions.add(new Builtin(externalName(new Id<ExternalKey>(previous)), run, true));
    }
    tree.ownerSlots.insert(payload.position, scope, id.position);
    const release = forms.layout.releasePolicy(payload);
    const allocate = sharedFunction(builtShared, release !== 0, release === 2);
    if (allocate === null) {
        return null;
    }
    if (
        result.name !== "tsonic_runtime::shared::Concurrent" &&
        (scope === 0 || result.name !== "tsonic_runtime::shared::Local")
    ) {
        return null;
    }
    const call = tree.expressions.add(new Indirect(input, new Run<Expression>(0, 0), true));
    const place = placeText(forms.program, row.origin);
    let slot = new OwnerSlot(result, factory, call, allocate, place);
    slot.scope = scope;
    return tree.expressions.add(slot);
}
