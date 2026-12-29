import {
    type RuntimeRole,
    rolePointerAddress,
    rolePointerCopyPrefix,
    rolePointerOffset,
    rolePointerRead,
    rolePointerWrite,
    rolePointerCast,
    roleTargetLinux,
    roleTaskSuspend,
    roleFailureClaim,
} from "@source/facts";
import { IdList } from "@base/identity/list";

import type { ExternalId } from "@core/storage/key";
import type { mut } from "@platform/core";
import { Refusal, siteOf } from "@program/targets/refusal";
import { concat } from "../../platform/format.js";
import { internal } from "../../selection/diagnostic.js";
import { externalName } from "../../selection/names.js";
import { RuntimeOperation } from "../../tree/expression.js";
import { type Effects, Routine } from "../../tree/routine.js";
import { Run } from "../../tree/run.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Parameter, Type } from "../../tree/type.js";
import { placeText } from "../frame/link.js";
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
        !roleTaskSuspend.same(role)
    ) {
        return new Refusal("RUST_LINK", concat("Unavailable Rust runtime operation ", role.key), site);
    }
    let element: Type | null = null;
    if (rolePointerCast.same(role)) {
        element = valueType(tree, forms, forms.program.types.argument(row.signature.result, 0));
        if (element === null) {
            return internal("pointer cast result element", site);
        }
    }
    const place = placeText(forms.program, row.origin);
    const result = contentType(tree, forms, row.signature.result, row.signature.content, false);
    if (result === null) {
        return internal("runtime result", site);
    }
    const value = tree.expressions.add(new RuntimeOperation(role.key, inputs, element, place, null));
    let rows = new IdList<Statement>();
    rows.append(tree.addStatement(new Return(value, effects.fails, false)));
    const body = tree.block(rows);
    tree.items.add(new Routine(externalName(id), inputs, result, body, effects));
    return null;
}
