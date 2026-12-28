import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Begin } from "@core/operations/build";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { identity, structPath } from "../../layout/class.js";
import { Binding } from "../../tree/binding.js";
import { Field, Initializer, ObjectValue, type Expression } from "../../tree/expression.js";
import { Assign, Group, Hold, Initialize, Store, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

export function emptyValue(tree: mut<Tree>, program: Program, open: Begin): Id<Expression> {
    const fields = tree.initializers.run(new IdList<Initializer>());
    return tree.expressions.add(new ObjectValue(structPath(open.type), fields, identity(program, open.type)));
}

// Keep all checked work between installations. Only adjacent inputs can
// move together into the literal at the last store.
export function assemble(tree: mut<Tree>, program: Program, frame: Frame, open: Begin, stores: IdList<Statement>): Id<Statement> {
    const layout = program.fieldsOf(open.type);
    if (layout === null) throw new Error("Missing construction fields");
    let parts = new IdList<Initializer>();
    let out = new IdList<Statement>();
    for (let i: uint32 = 0; i < stores.count(); i += 1) {
        const id = stores.at(i);
        const row = tree.statementAt(id);
        if (!is<Store>(row) && !is<Initialize>(row)) {
            out.append(id);
            continue;
        }
        const field = tree.expressions.at(is<Store>(row) ? row.place : row.place);
        if (!is<Field>(field)) throw new Error("Expected a direct field installation");
        let value = is<Store>(row) ? row.value : row.value;
        if (stores.count() !== layout.count) {
            const part = tree.bindings.add(new Binding(0, "part", false, null));
            out.append(tree.addStatement(new Hold(part, value)));
            value = tree.read(part);
        }
        parts.append(tree.initializers.add(new Initializer(field.name, value)));
        if (parts.count() === layout.count) {
            const object = new ObjectValue(structPath(open.type), tree.initializers.run(parts), identity(program, open.type));
            const result = tree.expressions.add(object);
            out.append(tree.addStatement(new Assign(frame.name(open.result), result)));
        }
    }
    if (parts.count() !== layout.count) throw new Error("Incomplete checked installation run");
    if (out.count() === 1) return out.at(0);
    const block = tree.block(out);
    return tree.addStatement(new Group(block));
}
