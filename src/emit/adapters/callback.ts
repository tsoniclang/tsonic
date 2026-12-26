import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { rowCount, rowAt, type List } from "@platform/list";
import { kindCallable } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { Binding } from "../../tree/binding.js";
import { Adapt, Address, Callback, type Expression, Indirect, Method, Variable } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { Side, convert } from "./conversion.js";
import { contentType, type Forms, valueType } from "../types/typing.js";

// The native caller supplies values in the reverse direction of an
// ordinary link. A borrowed scalar uses the arrow ABI's by-value read.
function argument(tree: mut<Tree>, forms: Forms, value: Id<Expression>, kind: string, side: Side): Id<Expression> | null {
    const name = side.type.name;
    if (kind === "string" && name === "&") {
        const text = tree.expressions.add(new Adapt(value, "from-string"));
        return tree.expressions.add(new Address(text, false, true));
    }
    const inner = side.type.inner;
    if (kind === "option(string)" && name === "Option" && inner !== null &&
        tree.types.at(inner).name === "core::ptr::NonNull") {
        const text = convert(tree, forms, value, kind, side);
        if (text === null) return null;
        return tree.expressions.add(new Adapt(text, "option-read"));
    }
    if (kind === "&mut") return name === "&mut" ? value : null;
    if (kind === "&") return name === "&" ? value : tree.expressions.add(new Adapt(value, "copy"));
    if (kind === "ref-copy(copy)") {
        const inner = tree.expressions.add(new Adapt(value, "copy"));
        return name === "&" ? inner : tree.expressions.add(new Adapt(inner, "copy"));
    }
    if (kind !== "str" && kind !== "ref-string" && kind !== "ref-copy(copy-str)") {
        return convert(tree, forms, value, kind, side);
    }
    const source = kind === "ref-copy(copy-str)" ? tree.expressions.add(new Adapt(value, "copy")) : value;
    const text = tree.expressions.add(new Adapt(source, kind === "ref-string" ? "copy-string" : "copy-str"));
    return tree.expressions.add(new Address(text, false, true));
}

export class CallbackInput {
    readonly source: Id<Expression>;
    readonly owned: boolean;
    readonly conversions: borrow<List<string>, conversions>;

    constructor(source: Id<Expression>, ownedValue: boolean, conversions: List<string>) {
        this.source = source;
        this.owned = ownedValue;
        this.conversions = conversions;
    }
}

export function callback(tree: mut<Tree>, forms: Forms, type: TypeId, input: CallbackInput): Id<Expression> | null {
    if (!forms.program.types.kind(type).same(kindCallable)) return null;
    const count = forms.program.types.parameterCount(type);
    const conversions: borrow<List<string>> = input.conversions;
    if (rowCount(conversions) !== 0 && rowCount(conversions) !== count + 1) return null;
    let names = new IdList<Binding>();
    let args = new IdList<Expression>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = forms.program.types.input(type, i);
        const expected = contentType(tree, forms, field.type, field.access, true);
        if (expected === null) return null;
        const name = tree.bindings.add(new Binding("arg", false, null));
        names.append(name);
        const variable = tree.expressions.add(new Variable(name));
        const kind = rowCount(conversions) === 0 ? "direct" : rowAt(conversions, i);
        const part = argument(tree, forms, variable, kind, new Side(field.type, expected, false));
        if (part === null) return null;
        args.append(part);
    }
    const local = tree.bindings.add(new Binding("callback", false, null));
    const held = tree.expressions.add(new Variable(local));
    const functionRef = input.owned ? tree.expressions.add(new Method(held, "function")) : held;
    const values = tree.expressions.run(args);
    const call = tree.expressions.add(new Indirect(functionRef, values, true));
    const last = rowCount(conversions) === 0 ? "direct" : rowAt(conversions, count);
    const output = forms.program.types.resultType(type);
    const expectedResult = valueType(tree, forms, output);
    if (expectedResult === null) return null;
    const result = convert(tree, forms, call, last, new Side(output, expectedResult, true));
    if (result === null) return null;
    const bindings = tree.bindings.run(names);
    return tree.expressions.add(new Callback(input.source, local, bindings, result, input.owned));
}
