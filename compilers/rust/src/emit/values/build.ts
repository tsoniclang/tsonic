import { fieldPath } from "../../layout/packed.js";
import type { TypeId } from "@types/rows/type-rows";
import { removeValue } from "../slots/space.js";
import { Joined, Part, Separated } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Begin } from "@core/operations/build";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { Forms } from "../types/typing.js";
import { initializer } from "../types/packing.js";
import { identity } from "../../layout/class.js";
import { Binding } from "../../tree/binding.js";
import { Initializer, ObjectValue, type Expression } from "../../tree/expression.js";
import { Assign, Hold, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

export function emptyValue(tree: mut<Tree>, program: Program, frame: Frame, open: Begin): Id<Expression> {
    const fields = tree.initializers.run(new IdList<Initializer>());
    return tree.expressions.add(
        new ObjectValue(frame.layout.structs.path(open.type), fields, identity(program, open.type)),
    );
}

class Input implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly field: uint32;
    readonly value: Id<Expression>;

    constructor(position: uint32, field: uint32, value: Id<Expression>) {
        this.position = position;
        this.field = field;
        this.value = value;
    }
}

// The work between two fields belongs to the checked edges. Only a
// value separated from the final installation needs its own binding.
export class Fields {
    work: IdList<Statement>;
    private parts: List<Input>;

    constructor() {
        this.work = new IdList<Statement>();
        this.parts = createList<Input>();
    }

    input(this: mut<Fields>, field: uint32, value: Id<Expression>): void {
        appendRow(this.parts, new Input(this.work.count(), field, value));
    }

    assemble(tree: mut<Tree>, program: Program, frame: Frame, open: Begin, out: mut<IdList<Statement>>): void {
        const count = rowCount(this.parts);
        if (count === 0) {
            throw new Error("Missing construction inputs");
        }
        const last = rowAt(this.parts, count - 1).position;
        let fields = new IdList<Initializer>();
        let step: uint32 = 0;
        for (let i: uint32 = 0; i < count; i += 1) {
            const input = rowAt(this.parts, i);
            while (step < input.position) {
                out.append(this.work.at(step));
                step += 1;
            }
            let value = input.value;
            if (input.position < last) {
                const part = tree.bindings.add(new Binding(null, "part", false, null));
                out.append(tree.addStatement(new Hold(part, value)));
                value = tree.read(part);
            }
            const part = initializer(tree, new Forms(program, frame.layout), open.type, input.field, value);
            fields.append(tree.initializers.add(part));
        }
        const object = new ObjectValue(
            frame.layout.structs.path(open.type),
            tree.initializers.run(fields),
            identity(program, open.type),
        );
        const result = tree.expressions.add(object);
        out.append(tree.addStatement(new Assign(frame.name(open.result), result)));
        for (let i = step; i < this.work.count(); i += 1) {
            out.append(this.work.at(i));
        }
    }
}

// A constructor can fail before its last field or use the receiver as a
// whole before returning. Keep ownership in one representation at a time.
export function joinParts(
    tree: mut<Tree>,
    forms: Forms,
    owner: Id<Binding>,
    type: TypeId,
    consume: boolean,
): Id<Expression> {
    const first = tree.bindings.at(owner).parts;
    const fields = forms.program.fieldsOf(type);
    if (first === null || fields === null) {
        throw new Error("Expected separate construction fields");
    }
    let parts = new IdList<Initializer>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const slot = new Id<Binding>(first.position + i);
        const input = tree.read(slot);
        const value = removeValue(tree, input);
        const field = initializer(tree, forms, type, i, value);
        parts.append(tree.initializers.add(field));
    }
    const result = new ObjectValue(
        forms.layout.structs.path(type),
        tree.initializers.run(parts),
        identity(forms.program, type),
    );
    const value = tree.expressions.add(result);
    return tree.expressions.add(new Joined(owner, value, consume));
}

// A projected move leaves the remaining fields under their own duties.
// Reopen an already assembled value before taking the selected field.
export function separatePart(tree: mut<Tree>, forms: Forms, type: TypeId, value: Id<Expression>): Id<Expression> {
    const part = tree.expressions.at(value);
    if (!is<Part>(part)) {
        return value;
    }
    const first = tree.bindings.at(part.owner).parts;
    const fields = forms.program.fieldsOf(type);
    if (first === null || fields === null) {
        throw new Error("Expected partial object");
    }
    let parts = new IdList<Initializer>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const slot = new Id<Binding>(first.position + i);
        const name = fieldPath(forms.program, forms.layout.fields, type, i);
        const input = tree.read(slot);
        parts.append(tree.initializers.add(new Initializer(name, input)));
    }
    return tree.expressions.add(new Separated(part, tree.initializers.run(parts)));
}
