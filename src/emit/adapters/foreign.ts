import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { findUnits, scalarAt, sliceUnits, unitLength } from "@platform/strings";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import { structPath } from "../../layout/class.js";
import { move, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import type { Link, Links } from "../../selection/links.js";
import { externalName } from "../../selection/names.js";
import { CallbackInput, callback } from "./callback.js";
import { Binding } from "../../tree/binding.js";
import { placeText } from "../frame/link.js";
import { Converted, Field, NativeField, ObjectValue, Initializer, Tuple, Method, Adapt, Address, Cast, type Expression, Foreign, Launch, Variable } from "../../tree/expression.js";
import { Effects, Routine } from "../../tree/routine.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type Type, Parameter } from "../../tree/type.js";
import { Forms, contentType, valueType } from "../types/typing.js";

// One wrapper per closed external function. Callers retain the signature
// verified by the shared compiler even when the Rust function is infallible.
export function foreign(tree: mut<Tree>, forms: Forms, id: ExternalId, links: Links, link: Link): Refusal | null {
    const program: borrow<Program> = forms.program;
    const external = program.rows.externals.at(id);
    const signature = external.signature;
    const site = siteOf(program, external.origin);
    let parameters = new IdList<Parameter>();
    let argumentsList = new IdList<Expression>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
        const type = contentType(tree, forms, input.type, input.content, true);
        if (type === null) return unsupported("RUST", "native argument", site);
        if (link.waits && (type.name === "&" || type.name === "&mut")) {
            return new Refusal("RUST_LINK", "A native future cannot retain a borrowed argument", site);
        }
        const name = tree.bindings.add(new Binding(null, false, null));
        parameters.append(tree.parameters.add(new Parameter(name, type)));
        const variable = tree.expressions.add(new Variable(name));
        const value = convert(tree, forms, variable, links.conversion(link, i), new Side(input.type, type, true));
        if (value === null) return unsupported("RUST", "native input conversion", site);
        argumentsList.append(value);
    }
    const result = contentType(tree, forms, signature.result, signature.content, false);
    if (result === null) return unsupported("RUST", "native result", site);
    const args = tree.expressions.run(argumentsList);
    const place = placeText(program, external.origin);
    const raw = tree.expressions.add(new Foreign(link.path, args, link.error, place, link.waits));
    const inner = result.inner;
    const payload = link.waits && inner !== null ? tree.types.at(inner) : result;
    const idResult = link.waits ? program.types.argument(signature.result, 0) : signature.result;
    const converted = convert(tree, forms, raw, links.conversion(link, signature.inputs.count), new Side(idResult, payload, false));
    if (converted === null) return unsupported("RUST", "native result conversion", site);
    let call = converted;
    if (link.waits) {
        const output = program.types.argument(signature.result, 0);
        const release = forms.layout.releasePolicy(output);
        const future = tree.expressions.add(new Adapt(converted, "future"));
        call = tree.expressions.add(new Launch(future, place, release, false));
    }
    const fails = external.rules.effects.mayFail;
    let rows = new IdList<Statement>();
    rows.append(tree.addStatement(new Return(call, fails, false)));
    const body = tree.block(rows);
    const inputs = tree.parameters.run(parameters);
    tree.items.add(new Routine(externalName(id), inputs, result, body, new Effects(fails, false, false, null)));
    return null;
}

function incoming(tree: mut<Tree>, value: Id<Expression>, form: string, type: Type): Id<Expression> | null {
    if (form === "direct") return value;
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

class Side implements ImplicitlyCopyable {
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
function children(text: string, start: uint32): List<string> {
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

function convert(tree: mut<Tree>, forms: Forms, value: Id<Expression>, text: string, side: Side): Id<Expression> | null {
    const simple = side.input ? incoming(tree, value, text, side.type) : outgoing(tree, value, text, side.type);
    if (simple !== null) return simple;
    if (side.input && (text === "Fn" || text === "FnMut" || text === "FnOnce")) {
        const empty = createList<string>();
        return callback(tree, forms, side.id, new CallbackInput(value, side.type.name !== "&", empty));
    }
    const at = findUnits(text, "(", 0);
    if (at === null) return null;
    const last = scalarAt(text, unitLength(text) - 1);
    if (last === null || last !== 41) return null;
    const kind = sliceUnits(text, 0, at);
    if (kind === null) return null;
    const items = children(text, at + 1);
    if (rowCount(items) === 0) return null;
    if (side.input && (kind === "Fn" || kind === "FnMut" || kind === "FnOnce")) {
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
        const field = side.input ? tree.expressions.add(new Field(source, j))
            : tree.expressions.add(new NativeField(source, i, parts.range));
        const child = rowAt(parts.items, parts.range ? 0 : i);
        const part = convert(tree, forms, field, child, new Side(id, type, side.input));
        if (part === null) return null;
        if (side.input) args.append(part);
        else fields.append(tree.initializers.add(new Initializer(j, part)));
    }
    const values = tree.expressions.run(args);
    const initializers = tree.initializers.run(fields);
    const body = side.input ? tree.expressions.add(new Tuple(values))
        : tree.expressions.add(new ObjectValue(structPath(side.id), initializers, false));
    return tree.expressions.add(new Converted(value, local, "product", body));
}
