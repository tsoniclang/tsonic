import { IdList } from "@base/identity/list";
import type { ClosureId } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import type { Body } from "@core/bodies/body";
import type { borrow, mut, uint32 } from "@platform/core";
import { environmentName } from "../../layout/environment.js";
import { Receiver, Field } from "../../tree/expression.js";
import { Struct, Cleanup } from "../../tree/item.js";
import { Attempt, Destroy, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { contentType, type Forms } from "./typing.js";

function capture(forms: Forms, id: ClosureId, index: uint32): Slot {
    const body: borrow<Body> = forms.program.rows.closures.at(id).code.body;
    return body.rows.slots.at(body.rows.pool.at(body.captures, index));
}

export function environment(tree: mut<Tree>, forms: Forms, id: ClosureId): boolean {
    const count = forms.program.rows.closures.at(id).code.body.captures.count;
    let fields = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const slot = capture(forms, id, i);
        const type = contentType(tree, forms, slot.type, slot.content, false);
        if (type === null) return false;
        fields.append(tree.types.add(type));
    }
    let actions = new IdList<Statement>();
    const receiver = tree.expressions.add(new Receiver(false));
    for (let i = count; i !== 0; i -= 1) {
        const slot = capture(forms, id, i - 1);
        if (!slot.content.owned() || !forms.layout.releasing.has(slot.type)) continue;
        if (forms.layout.releasing.group(slot.type) !== null) return false;
        const field = tree.expressions.add(new Field(receiver, i - 1));
        actions.append(tree.addStatement(forms.layout.releasing.throws(slot.type) ? new Attempt(field, false) : new Destroy(field, false)));
    }
    const run = tree.types.run(fields);
    const block = tree.block(actions);
    tree.items.add(new Struct(environmentName(id), run, false, new Cleanup(block, true, false), null));
    return true;
}
