import {
    type RuntimeRole,
    roleMemoryArray,
    roleMemoryList,
    rolePointerAddress,
    rolePointerCopyPrefix,
    rolePointerOffset,
    rolePointerRead,
    rolePointerWrite,
    rolePointerCast,
    roleSimdPack,
    roleSimdLanes,
    roleSimdLoad,
    roleSimdStore,
    roleSimdGather,
    roleTargetLinux,
    roleTaskBackground,
    roleTaskSuspend,
    roleFailureClaim,
    roleFailureHost,
} from "@source/facts";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";

import type { ExternalId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import { Refusal, siteOf } from "@program/targets/refusal";
import { concat } from "../../platform/format.js";
import { internal } from "../../selection/diagnostic.js";
import { externalName } from "../../selection/names.js";
import { Builtin, type Expression, Method, RuntimeOperation } from "../../tree/expression.js";
import { zeros } from "../values/constant.js";
import { nativeCode } from "../values/union.js";
import { type Effects, Routine } from "../../tree/routine.js";
import { Run } from "../../tree/run.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Parameter, Type } from "../../tree/type.js";

import { contentType, type Forms, valueType } from "../types/typing.js";

export function addresses(role: RuntimeRole | null): boolean {
    return (
        rolePointerCopyPrefix.same(role) ||
        rolePointerOffset.same(role) ||
        rolePointerRead.same(role) ||
        rolePointerWrite.same(role)
    );
}

function parameter(tree: mut<Tree>, inputs: Run<Parameter>, index: uint32): Id<Expression> {
    const name = tree.parameters.at(tree.parameters.item(inputs, index)).name;
    return tree.read(name);
}

// The signature check has established exactly three alternatives. Use the
// selected loan names even if the source names the alternatives in another order.
function restored(tree: mut<Tree>, forms: Forms, id: ExternalId, inputs: Run<Parameter>): Id<Expression> {
    const signature = forms.program.external(id).signature;
    const code = forms.program.input(forms.program.at(signature.inputs, 1)).type;
    let argumentsList = new IdList<Expression>();
    argumentsList.append(parameter(tree, inputs, 0));
    const value = parameter(tree, inputs, 1);
    argumentsList.append(nativeCode(tree, forms, code, value));
    for (let i: uint32 = 2; i < 4; i += 1) {
        const input = parameter(tree, inputs, i);
        argumentsList.append(tree.expressions.add(new Method(input, "to_owned")));
    }
    const run = tree.expressions.run(argumentsList);
    return tree.expressions.add(new Builtin("tsonic_runtime::Failure::from_host", run, false));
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
    const unfilled = roleMemoryList.same(role) || roleMemoryArray.same(role);
    const lanes = roleSimdLoad.same(role) || roleSimdGather.same(role);
    if (
        !addresses(role) &&
        !unfilled &&
        !lanes &&
        !roleSimdPack.same(role) &&
        !roleSimdLanes.same(role) &&
        !roleSimdStore.same(role) &&
        !rolePointerAddress.same(role) &&
        !rolePointerCast.same(role) &&
        !roleTargetLinux.same(role) &&
        !roleFailureClaim.same(role) &&
        !roleFailureHost.same(role) &&
        !roleTaskBackground.same(role) &&
        !roleTaskSuspend.same(role)
    ) {
        return new Refusal("RUST_LINK", concat("Unavailable Rust runtime operation ", role.key), site);
    }
    if (roleTaskBackground.same(role)) {
        tree.usage.invoke("crate::tsonic_driver::background");
    }
    let element: Type | null = null;
    if (rolePointerCast.same(role)) {
        element = valueType(tree, forms, forms.program.types.argument(row.signature.result, 0));
        if (element === null) {
            return internal("pointer cast result element", site);
        }
    }
    const result = contentType(tree, forms, row.signature.result, row.signature.content, false);
    if (result === null) {
        return internal("runtime result", site);
    }
    if (lanes) {
        element = result;
    }
    const host = roleFailureHost.same(role);
    let zero: Id<Expression> | null = null;
    if (unfilled) {
        const list = roleMemoryList.same(role);
        const made = row.signature.result;
        zero = zeros(tree, forms, list ? forms.program.types.argument(made, 0) : made, null);
        if (zero === null) {
            return internal("zero value of an unfilled element", site);
        }
    }
    const value = host
        ? restored(tree, forms, id, inputs)
        : zero !== null && roleMemoryArray.same(role)
          ? zero
          : tree.expressions.add(new RuntimeOperation(role.key, inputs, element, zero));
    let rows = new IdList<Statement>();
    rows.append(tree.addStatement(new Return(value, effects.fails && !host, host), 0));
    const body = tree.block(rows);
    tree.items.add(new Routine(externalName(id), inputs, result, body, effects));
    return null;
}
