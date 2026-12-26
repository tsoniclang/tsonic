import { CallbackInput, callback } from "./callback.js";
import { localField } from "../../layout/class.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { findUnits, scalarAt, sliceUnits, unitLength } from "@platform/strings";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import { structPath } from "../../layout/class.js";
import { move, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { Converted, Field, NativeField, ObjectValue, Initializer, Tuple, Method, Adapt, Address, Cast, type Expression, Variable } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { type Type } from "../../tree/type.js";
import { Forms, valueType } from "../types/typing.js";

function incoming(tree: mut<Tree>, value: Id<Expression>, form: string, type: Type): Id<Expression> | null {
    if (form === "direct") return value;
    if (form === "ref-copy(copy)" || form === "ref-copy(copy-str)") {
        const inner = form === "ref-copy(copy)" ? incoming(tree, value, "&", type) : incoming(tree, value, "str", type);
        return inner === null ? null : tree.expressions.add(new Address(inner, false, true));
    }
    if (form === "&") {
        if (type.name === "&" || type.name === "&mut") return value;
        return tree.expressions.add(new Address(value, false, true));
    }
    if (form === "&mut") return type.name === "&mut" ? value : null;
    if (form === "usize" && type.name === "u64") return tree.expressions.add(new Cast(value, "usize"));
    if (form === "isize" && type.name === "i64") return tree.expressions.add(new Cast(value, "isize"));
    const inner = type.inner;
    if (form === "string" && type.name === "tsonic_runtime::Text") return tree.expressions.add(new Adapt(value, form));
    if (inner !== null && type.name === "&" && tree.types.at(inner).name === "tsonic_runtime::Text") {
        if (form === "str" || form === "ref-string") return tree.expressions.add(new Adapt(value, form));
    }
    return null;
}

function outgoing(tree: mut<Tree>, value: Id<Expression>, form: string, type: Type): Id<Expression> | null {
    if (form === "direct" || form === "never") return value;
    if (form === "usize" && type.name === "u64") return tree.expressions.add(new Cast(value, "u64"));
    if (form === "isize" && type.name === "i64") return tree.expressions.add(new Cast(value, "i64"));
    if (form === "char" && type.name === "u32") return tree.expressions.add(new Cast(value, "u32"));
    if (form === "borrow" && type.name === "*const") return tree.expressions.add(new Adapt(value, form));
    if (form === "mut" && type.name === "*mut") return tree.expressions.add(new Adapt(value, form));
    if ((form === "option(borrow)" || form === "option(copy)") && type.name === "Option") return tree.expressions.add(new Adapt(value, form));
    if (form === "copy") return tree.expressions.add(new Adapt(value, form));
    if (type.name !== "tsonic_runtime::Text") return null;
    if (form === "string") return tree.expressions.add(new Adapt(value, "from-string"));
    if (form === "copy-str" || form === "copy-string" || form === "cow-str") return tree.expressions.add(new Adapt(value, form));
    return null;
}

export class Side implements ImplicitlyCopyable {
    readonly id: TypeId;
    readonly type: Type;
    readonly input: boolean;
    constructor(id: TypeId, type: Type, input: boolean) {
        this.id = id;
        this.type = type;
        this.input = input;
    }
}

// Split only the outer constructor. An inner tuple owns its own commas.
export function children(text: string, start: uint32): List<string> {
    let items = createList<string>();
    let depth: uint32 = 0;
    let begin = start;
    for (let i = start; i < unitLength(text); i += 1) {
        const c = scalarAt(text, i);
        if (c === null || c > 127) return createList<string>();
        if (c === 40) depth += 1;
        else if (depth !== 0 && c === 41) depth -= 1;
        else if (depth === 0 && (c === 44 || c === 41)) {
            if (c === 41 && i + 1 !== unitLength(text)) return createList<string>();
            const part = sliceUnits(text, begin, i);
            if (part === null || part === "") return createList<string>();
            appendRow(items, part);
            begin = i + 1;
        }
    }
    if (depth !== 0 || begin !== unitLength(text)) return createList<string>();
    return move(items);
}

export function convert(tree: mut<Tree>, forms: Forms, value: Id<Expression>, text: string, side: Side): Id<Expression> | null {
    if (side.input && (text === "Fn" || text === "FnOnce" || text === "FnMut")) {
        const direct = createList<string>();
        return callback(tree, forms, side.id, new CallbackInput(value, side.type.name !== "&", direct));
    }
    const simple = side.input ? incoming(tree, value, text, side.type) : outgoing(tree, value, text, side.type);
    if (simple !== null) return simple;
    const at = findUnits(text, "(", 0);
    if (at === null) return null;
    const last = scalarAt(text, unitLength(text) - 1);
    if (last === null || last !== 41) return null;
    const kind = sliceUnits(text, 0, at);
    if (kind === null) return null;
    const items = children(text, at + 1);
    if (rowCount(items) === 0) return null;
    if (side.input && (kind === "Fn" || kind === "FnOnce" || kind === "FnMut")) {
        return callback(tree, forms, side.id, new CallbackInput(value, side.type.name !== "&", items));
    }
    if (kind === "tuple" || kind === "range") return product(tree, forms, value, side, new Parts(items, kind === "range"));
    if (rowCount(items) !== 1) return null;
    const child = rowAt(items, 0);
    if (!side.input && kind === "nonzero") {
        const raw = tree.expressions.add(new Method(value, "get"));
        return outgoing(tree, raw, child, side.type);
    }
    if (!side.input && kind === "deref") {
        const raw = tree.expressions.add(new Adapt(value, "copy"));
        return outgoing(tree, raw, child, side.type);
    }
    const name = side.type.name;
    if (kind === "vec" && name === "Vec" || kind === "array" && name === "" ||
        kind === "iterator" && !side.input && name === "tsonic_runtime::sequence::Sequence" ||
        kind === "option" && name === "Option") {
        const item = kind === "option" ? onlyArm(forms.program, side.id) : forms.program.types.argument(side.id, 0);
        if (item === null) return null;
        const type = valueType(tree, forms, item);
        if (type === null) return null;
        const local = tree.bindings.add(new Binding(null, false, null));
        const variable = tree.expressions.add(new Variable(local));
        const body = convert(tree, forms, variable, child, new Side(item, type, side.input));
        if (body === null) return null;
        return tree.expressions.add(new Converted(value, local, kind, body));
    }
    return null;
}

class Parts {
    readonly items: borrow<List<string>, items>;
    readonly range: boolean;
    constructor(items: List<string>, range: boolean) {
        this.items = items;
        this.range = range;
    }
}

function ordinal(i: uint32): string {
    if (i === 0) return "first";
    if (i === 1) return "second";
    if (i === 2) return "third";
    if (i === 3) return "fourth";
    if (i === 4) return "fifth";
    if (i === 5) return "sixth";
    if (i === 6) return "seventh";
    return "eighth";
}

function product(tree: mut<Tree>, forms: Forms, value: Id<Expression>, side: Side, parts: Parts): Id<Expression> | null {
    const rows = forms.program.rows.fieldsOf(side.id);
    if (rows === null || rows.count === 0 || rows.count > 8) return null;
    if (parts.range) {
        if (side.input || rows.count !== 2 || rowCount(parts.items) !== 1) return null;
    } else if (rows.count !== rowCount(parts.items)) return null;
    const local = tree.bindings.add(new Binding(null, false, null));
    const source = tree.expressions.add(new Variable(local));
    let args = new IdList<Expression>();
    let fields = new IdList<Initializer>();
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        const name = parts.range ? (i === 0 ? "start" : "end") : ordinal(i);
        let j: uint32 = 0;
        while (j < rows.count && forms.program.rows.fields.at(forms.program.rows.pool.at(rows, j)).name !== name) j += 1;
        if (j === rows.count) return null;
        const id = forms.program.rows.fields.at(forms.program.rows.pool.at(rows, j)).type;
        const type = valueType(tree, forms, id);
        if (type === null) return null;
        const field = side.input ? tree.expressions.add(new Field(source, localField(j)))
            : tree.expressions.add(new NativeField(source, i, parts.range));
        const child = rowAt(parts.items, parts.range ? 0 : i);
        const part = convert(tree, forms, field, child, new Side(id, type, side.input));
        if (part === null) return null;
        if (side.input) args.append(part);
        else fields.append(tree.initializers.add(new Initializer(localField(j), part)));
    }
    const values = tree.expressions.run(args);
    const initializers = tree.initializers.run(fields);
    const body = side.input ? tree.expressions.add(new Tuple(values))
        : tree.expressions.add(new ObjectValue(structPath(side.id), initializers, false));
    return tree.expressions.add(new Converted(value, local, "product", body));
}
