import { IdList } from "@base/identity/list";
import type { DeliveryId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { mut, uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { memberName, releaseName, stepName } from "../../layout/model/view.js";
import { FieldValue } from "../../tree/expression.js";
import { ConstantItem } from "../../tree/module.js";
import { Closed } from "../frame/closed.js";
import { type ExpressionId, object, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { releaseEntry } from "../cleanup/unwind.js";
import { viewName } from "../values/view.js";

// The functions of the class, and its release.
function table(link: mut<Link>, program: Program, layout: Layout, id: DeliveryId): ExpressionId {
    const row = program.delivery(id);
    let fields = new IdList<FieldValue>();
    for (let position: uint32 = 0; position < row.functions.count; position += 1) {
        const binding = link.instance(program, program.at(row.functions, position));
        const callee = reference(link.tree, binding);
        fields.append(link.tree.fields.add(new FieldValue(memberName(program, row.seen, position), callee)));
    }
    const types = new Closed(program, layout, null);
    const release = releaseEntry(link, types, row.seen, row.concrete);
    fields.append(
        link.tree.fields.add(
            new FieldValue(layout.releasing.group(row.seen) === null ? releaseName : stepName, release),
        ),
    );
    return object(link.tree, fields);
}

// One immutable method table per delivery, shared by all receiver values.
export function writeView(link: mut<Link>, program: Program, layout: Layout, id: DeliveryId): void {
    const binding = link.view(id, viewName(program, id));
    const functions = table(link, program, layout, id);
    link.item(new ConstantItem(binding, functions));
}
