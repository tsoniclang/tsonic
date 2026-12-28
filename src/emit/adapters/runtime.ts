import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { type mut } from "@platform/core";
import { Refusal, siteOf } from "@program/targets/refusal";
import { concat } from "../../platform/format.js";
import { internal } from "../../selection/diagnostic.js";
import { externalName } from "../../selection/names.js";
import { RuntimeOperation } from "../../tree/expression.js";
import { type Effects, Routine } from "../../tree/routine.js";
import type { Run } from "../../tree/run.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Parameter, Type } from "../../tree/type.js";
import { placeText } from "../frame/link.js";
import { contentType, type Forms, valueType } from "../types/typing.js";

export function addresses(key: string): boolean {
    return key === "pointer.address" || key === "pointer.view" || key === "pointer.edit"
        || key === "pointer.heapAllocate" || key === "pointer.freeBlock" || key === "pointer.copyPrefix"
        || key === "pointer.offset" || key === "pointer.read" || key === "pointer.write";
}

export function runtimeBody(tree: mut<Tree>, forms: Forms, id: ExternalId, inputs: Run<Parameter>, effects: Effects): Refusal | null {
    const row = forms.program.external(id);
    const role = row.rules.effects.runtime;
    const site = siteOf(forms.program, row.origin);
    if (role === null) return internal("missing runtime role", site);
    const raw = addresses(role);
    if (!raw && role !== "target.linux" && role !== "diagnostics.stack") {
        return new Refusal("RUST_LINK", concat("Unavailable Rust runtime operation ", role), site);
    }
    let element: Type | null = null;
    if (role === "pointer.heapAllocate" || role === "pointer.freeBlock") {
        const actuals = row.application.actuals;
        if (actuals.count !== 1) return internal("pointer element argument", site);
        element = valueType(tree, forms, forms.program.at(actuals, 0));
        if (element === null) return internal("pointer element layout", site);
    }
    const place = placeText(forms.program, row.origin);
    const value = tree.expressions.add(new RuntimeOperation(role, inputs, element, place));
    const result = contentType(tree, forms, row.signature.result, row.signature.content, false);
    if (result === null) return internal("runtime result", site);
    let rows = new IdList<Statement>();
    rows.append(tree.addStatement(new Return(value, effects.fails, false)));
    const body = tree.block(rows);
    tree.items.add(new Routine(externalName(id), inputs, result, body, effects));
    return null;
}
