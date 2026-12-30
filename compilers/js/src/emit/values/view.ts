import { IdList } from "@base/identity/list";
import type { DeliveryId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { mut } from "@platform/core";
import { methodsName, valueName } from "../../layout/model/view.js";
import { concat } from "../../platform/format.js";
import { FieldValue } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { object, type ExpressionId, member, reference, text } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { Stored } from "../frame/address.js";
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

export function buildView(frame: mut<Frame>, source: Source, id: DeliveryId, value: Stored): ExpressionId {
    if (source.layout.classes.direct(source.program.delivery(id).seen) !== null) {
        return value.value;
    }
    const target = frame.link.view(id, viewName(source.program, id));
    const methods = reference(frame.link.tree, target);
    let fields = new IdList<FieldValue>();
    fields.append(frame.link.tree.fields.add(new FieldValue(valueName, value.value)));
    fields.append(frame.link.tree.fields.add(new FieldValue(methodsName, methods)));
    const key = value.key;
    if (key !== null) {
        fields.append(frame.link.tree.fields.add(new FieldValue("key", key)));
    }
    return object(frame.link.tree, fields);
}
