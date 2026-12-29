import { IdList } from "@base/identity/list";
import type { InterfaceBuild } from "@core/operations/build";
import type { DeliveryId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Error, type mut } from "@platform/core";
import { valueName } from "../../layout/model/view.js";
import { concat } from "../../platform/format.js";
import type { Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { create, type ExpressionId, member, reference, text } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { slotValue, Stored } from "./place.js";
import type { Source } from "../frame/source.js";

export function viewed(tree: mut<Tree>, view: ExpressionId): ExpressionId {
    return member(tree, view, valueName);
}

export function receiver(tree: mut<Tree>, view: ExpressionId, location: boolean): Stored {
    if (location) {
        return new Stored(view, text(tree, valueName));
    }
    return new Stored(viewed(tree, view), null);
}

export function viewName(program: Program, id: DeliveryId): string {
    const shown = program.classLayout(program.delivery(id).concrete);
    return shown === null ? "view" : concat(shown.name, "_view");
}

export function buildView(frame: mut<Frame>, source: Source, operation: InterfaceBuild): ExpressionId {
    const from = operation.value;
    if (operation.access.mutable() || source.addressed(operation.result) || source.slot(from).content.mutable()) {
        throw new Error("A loan of a class cannot be replaced through an interface");
    }
    const value = slotValue(frame, source, from);
    if (source.layout.classes.delivery(source.slot(operation.result).type) !== null) {
        return value;
    }
    const target = frame.link.view(operation.delivery, viewName(source.program, operation.delivery));
    const callee = reference(frame.link.tree, target);
    let inputs = new IdList<Expression>();
    inputs.append(value);
    return create(frame.link.tree, callee, inputs);
}
