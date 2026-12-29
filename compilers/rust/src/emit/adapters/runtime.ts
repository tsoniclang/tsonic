import {
    type RuntimeRole,
    rolePointerAddress,
    rolePointerCopyPrefix,
    rolePointerOffset,
    rolePointerRead,
    rolePointerWrite,
    rolePointerCast,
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
import {
    Builtin,
    type Expression,
    Mapping,
    Method,
    Remap,
    RuntimeOperation,
    VariantPath,
} from "../../tree/expression.js";
import { kindInt32, kindString } from "@types/domains/domains";
import { tag } from "../values/union.js";
import { type Effects, Routine } from "../../tree/routine.js";
import { Run } from "../../tree/run.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Parameter, Type } from "../../tree/type.js";

import { contentType, type Forms, valueType } from "../types/typing.js";

export function addresses(role: RuntimeRole | null): boolean {
    return (
        rolePointerAddress.same(role) ||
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
    let arms = new IdList<Mapping>();
    for (let i: uint32 = 0; i < forms.program.types.memberCount(code); i += 1) {
        const arm = forms.program.types.member(code, i);
        const kind = forms.program.types.kind(arm);
        const text = kind.same(kindString);
        const name = text ? "Name" : kind.same(kindInt32) ? "Number" : "Absent";
        const path = new VariantPath(concat("tsonic_runtime::fault::NativeCode::", name), false);
        const source = tag(tree, forms, code, arm, true);
        arms.append(tree.mappings.add(new Mapping(source, path, text ? "read" : "same")));
    }
    let argumentsList = new IdList<Expression>();
    argumentsList.append(parameter(tree, inputs, 0));
    const value = parameter(tree, inputs, 1);
    argumentsList.append(tree.expressions.add(new Remap(value, tree.mappings.run(arms), false, false)));
    for (let i: uint32 = 2; i < 4; i += 1) {
        const input = parameter(tree, inputs, i);
        argumentsList.append(tree.expressions.add(new Method(input, "clone")));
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
    if (
        !addresses(role) &&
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
    const host = roleFailureHost.same(role);
    const value = host
        ? restored(tree, forms, id, inputs)
        : tree.expressions.add(new RuntimeOperation(role.key, inputs, element));
    let rows = new IdList<Statement>();
    rows.append(tree.addStatement(new Return(value, effects.fails && !host, host)));
    const body = tree.block(rows);
    tree.items.add(new Routine(externalName(id), inputs, result, body, effects));
    return null;
}
