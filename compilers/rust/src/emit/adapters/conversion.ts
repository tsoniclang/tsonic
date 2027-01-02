import {
    ArgumentHome,
    MutableHome,
    type Adjustment,
    CloneOption,
    CopyOption,
    EmptyArrayValue,
    LendOption,
    LendTextOption,
    OwnText,
    OwnTextOption,
    RawConst,
    RawConstant,
    RawOutput,
    RawRead,
    RawResult,
    RawStore,
    RawStoreConst,
    RawString,
    RawWrite,
    ReadAddress,
    TakeCow,
} from "../../tree/choices.js";
import { Temporary } from "../../tree/binding.js";
import { primaryWord } from "../frame/bindings.js";
import { argumentRole, callbackRole } from "@program/targets/selection/suggestions";
import { arrowPath } from "../../selection/names.js";
import { caller, callerArgument, valueExecutor } from "../../layout/driver.js";
import type { CallbackExecutor } from "@source/facts";
import { optionalPayload } from "@program/types/type-contents";
import { CallbackInput, invokeCallback } from "./callback.js";
import { initializer } from "../types/packing.js";
import { fieldPath } from "../../layout/packed.js";
import { pointerClass } from "../../layout/class.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { findUnits, scalarAt, sliceUnits, unitLength } from "@platform/strings";
import { type TypeId, readPassing } from "@types/rows/type-rows";
import { type owned, is, move, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { kindCallable, kindString } from "@types/domains/domains";
import { errorMode } from "../../selection/links.js";
import {
    NativeResult,
    Builtin,
    Callback,
    Converted,
    Field,
    NativeField,
    ObjectValue,
    Initializer,
    Tuple,
    Method,
    Adapt,
    Address,
    Cast,
    type Expression,
    Variable,
} from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { type Type } from "../../tree/type.js";
import { contentType, Forms, valueType } from "../types/typing.js";

function emptyArray(type: Type): boolean {
    const size = type.extent;
    return size !== null && !is<string>(size) && size === 0;
}

export function optionalLoan(tree: Tree, type: Type): boolean {
    const inner = type.inner;
    return type.name === "Option" && inner !== null && tree.types.at(inner).name === "&";
}

function incoming(
    tree: mut<Tree>,
    forms: Forms,
    value: Id<Expression>,
    form: string,
    side: Side,
): Id<Expression> | null {
    const type = side.type;
    if (form === "direct") {
        return emptyArray(type) ? tree.expressions.add(new Method(value, "into_array")) : value;
    }
    if (form === "copy") {
        if (type.name !== "&") {
            return null;
        }
        const child = type.inner;
        const read =
            child !== null && emptyArray(tree.types.at(child))
                ? tree.expressions.add(new Method(value, "as_array"))
                : value;
        return tree.expressions.add(new Adapt(read, new ReadAddress()));
    }
    const target = type.inner;
    if (target !== null && (type.name === "&" || type.name === "&mut") && emptyArray(tree.types.at(target))) {
        if (form === "&") {
            return tree.expressions.add(new Method(value, "as_array"));
        }
        if (form === "&mut" && type.name === "&mut") {
            return tree.expressions.add(new Method(value, "as_mut_array"));
        }
    }
    if (form === "ref-copy(copy)" || form === "ref-copy(copy-str)") {
        const inner =
            form === "ref-copy(copy)"
                ? incoming(tree, forms, value, "&", side)
                : incoming(tree, forms, value, "str", side);
        return inner === null ? null : tree.expressions.add(new Address(inner, false, true));
    }
    if (form === "&" && optionalLoan(tree, type)) {
        const item = optionalPayload(forms.program, side.id);
        if (!side.temporary || item === null || forms.layout.releasing.has(item) || !forms.program.implicit(item)) {
            return null;
        }
        const owned: Adjustment = forms.program.types.kind(item).same(kindString)
            ? new OwnTextOption()
            : new CloneOption();
        const copy = tree.expressions.add(new Adapt(value, owned));
        return tree.expressions.add(new Address(copy, false, true));
    }
    if (form === "&" && ownerList(tree, type)) {
        const lent = type.name === "&" || type.name === "&mut";
        let inputs = new IdList<Expression>();
        inputs.append(lent ? value : tree.expressions.add(new Address(value, false, true)));
        const run = tree.expressions.run(inputs);
        return tree.expressions.add(new Builtin("tsonic_runtime::Native::slice", run, false));
    }
    if (form === "&") {
        if (type.name === "&" || type.name === "&mut") {
            return value;
        }
        return tree.expressions.add(new Address(value, false, true));
    }
    if (form === "&mut") {
        return type.name === "&mut" ? value : null;
    }
    if (form === "raw-variadic") {
        return type.name === "&mut" ? value : null;
    }
    if (form === "raw-read" || form === "raw-write" || form === "raw-string") {
        if (type.name !== (form === "raw-write" ? "&mut" : "&")) {
            return null;
        }
        return tree.expressions.add(
            new Adapt(
                value,
                form === "raw-read" ? new RawRead() : form === "raw-write" ? new RawWrite() : new RawString(),
            ),
        );
    }
    if (form === "usize" && type.name === "u64") {
        return tree.expressions.add(new Cast(value, "usize"));
    }
    if (form === "isize" && type.name === "i64") {
        return tree.expressions.add(new Cast(value, "isize"));
    }
    if (form === "str" && target !== null && type.name === "&" && tree.types.at(target).name === "str") {
        return value;
    }
    return null;
}

function outgoing(tree: mut<Tree>, value: Id<Expression>, form: string, type: Type): Id<Expression> | null {
    if (form === "direct" && emptyArray(type)) {
        return tree.expressions.add(new Adapt(value, new EmptyArrayValue()));
    }
    if (form === "direct" || form === "never") {
        return value;
    }
    if (form === "usize" && type.name === "u64") {
        return tree.expressions.add(new Cast(value, "u64"));
    }
    if (form === "isize" && type.name === "i64") {
        return tree.expressions.add(new Cast(value, "i64"));
    }
    if (form === "option(copy)" && type.name === "Option") {
        return tree.expressions.add(new Adapt(value, new CopyOption()));
    }
    if (form === "copy") {
        return tree.expressions.add(new Adapt(value, new ReadAddress()));
    }
    // A native loan already is the reference of the signature. Its origins come from the checked contract.
    if ((form === "borrow" && type.name === "&") || (form === "mut" && type.name === "&mut")) {
        const inner = type.inner;
        if (inner !== null && tree.types.at(inner).name === "read-object") {
            return tree.expressions.add(new Method(value, "as_ref"));
        }
        return value;
    }
    if (type.name !== "String") {
        return null;
    }
    if (form === "copy-str" || form === "copy-string" || form === "cow-str") {
        return tree.expressions.add(new Adapt(value, form === "cow-str" ? new TakeCow() : new OwnText()));
    }
    return null;
}

export class Side implements ImplicitlyCopyable {
    requiredAddress: boolean;
    retained: boolean;
    executor: CallbackExecutor | null;
    readonly id: TypeId;
    readonly type: Type;
    readonly input: boolean;
    readonly temporary: boolean;
    readonly close: string | null;
    constructor(id: TypeId, type: Type, input: boolean, temporary: boolean, close: owned<string | null>) {
        this.requiredAddress = false;
        this.retained = false;
        this.executor = null;
        this.close = close;
        this.temporary = temporary;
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
        if (c === null || c > 127) {
            return createList<string>();
        }
        if (c === 40) {
            depth += 1;
        } else if (depth !== 0 && c === 41) {
            depth -= 1;
        } else if (depth === 0 && (c === 44 || c === 41)) {
            if (c === 41 && i + 1 !== unitLength(text)) {
                return createList<string>();
            }
            const part = sliceUnits(text, begin, i);
            if (part === null || part === "") {
                return createList<string>();
            }
            appendRow(items, part);
            begin = i + 1;
        }
    }
    if (depth !== 0 || begin !== unitLength(text)) {
        return createList<string>();
    }
    return move(items);
}

// A direct binding describes the provider ABI. The owner is a storage
// choice on this side only. Reuse the ordinary container conversions.
function ownership(tree: Tree, type: Type): boolean {
    let current = type;
    while (current.name === "Vec" || current.name === "Option" || current.name === "") {
        const inner = current.inner;
        if (inner === null || emptyArray(current)) {
            return false;
        }
        current = tree.types.at(inner);
    }
    return current.name === "tsonic_runtime::Native";
}

// A list, slice or array of foreign owners, also a lent one. Its elements are the storage of the owners.
function ownerList(tree: Tree, type: Type): boolean {
    let current = type;
    const lent = current.inner;
    if ((current.name === "&" || current.name === "&mut") && lent !== null) {
        current = tree.types.at(lent);
    }
    const item = current.inner;
    if (item === null || (current.name !== "slice" && current.name !== "Vec" && current.name !== "")) {
        return false;
    }
    return !emptyArray(current) && tree.types.at(item).name === "tsonic_runtime::Native";
}

function directOwner(tree: mut<Tree>, forms: Forms, value: Id<Expression>, side: Side): Id<Expression> | null {
    const name = side.type.name;
    if (name !== "tsonic_runtime::Native") {
        const conversion = name === "Vec" ? "vec(direct)" : name === "Option" ? "option(direct)" : "array(direct)";
        return convert(tree, forms, value, conversion, side);
    }
    if (side.input) {
        return tree.expressions.add(new NativeField(value, 0, false));
    }
    let fields = new IdList<Expression>();
    fields.append(value);
    const run = tree.expressions.run(fields);
    return tree.expressions.add(new Builtin("tsonic_runtime::Native", run, false));
}

function iterator(
    tree: mut<Tree>,
    forms: Forms,
    source: Id<Expression>,
    text: string,
    side: Side,
): Id<Expression> | null {
    const item = forms.program.types.argument(side.id, 0);
    const type = valueType(tree, forms, item);
    if (type === null) {
        return null;
    }
    const local = tree.bindings.add(new Binding(null, null, false, null));
    let value = tree.expressions.add(new Variable(local));
    let child = text;
    const at = findUnits(text, "item-", 0);
    const fallible = at !== null && at === 0;
    if (fallible) {
        const end = findUnits(text, "(", 5);
        if (end === null) {
            return null;
        }
        const mode = sliceUnits(text, 5, end);
        const parts = children(text, end + 1);
        const call = tree.expressionAt(source);
        if (mode === null || mode === "none" || !errorMode(mode) || rowCount(parts) !== 1 || !is<NativeResult>(call)) {
            return null;
        }
        value = tree.expressions.add(new NativeResult(value, mode));
        child = rowAt(parts, 0);
    }
    const body = convert(tree, forms, value, child, new Side(item, type, false, side.temporary, null));
    if (body === null) {
        return null;
    }
    return tree.expressions.add(
        new Converted(source, local, fallible ? "iterator-result" : "iterator", body, side.close),
    );
}

function rawAddress(
    tree: mut<Tree>,
    forms: Forms,
    value: Id<Expression>,
    text: string,
    side: Side,
): Id<Expression> | null {
    if (text === "raw-address" || text === "raw-const") {
        if (!side.input || !pointerClass(forms.program, side.id)) {
            return null;
        }
        return tree.expressions.add(new Adapt(value, text === "raw-address" ? new RawRead() : new RawConst()));
    }
    // The Rust reader describes raw returns as nullable. Only a source
    // contract requiring a live address can bind one as a plain Pointer.
    if (
        side.requiredAddress &&
        !side.input &&
        pointerClass(forms.program, side.id) &&
        (text === "raw-result" || text === "raw-constant")
    ) {
        const checked = tree.expressions.add(
            new Adapt(value, text === "raw-result" ? new RawResult() : new RawConstant()),
        );
        return tree.expressions.add(new Method(checked, "unwrap"));
    }
    const item = optionalPayload(forms.program, side.id);
    if (item === null || !pointerClass(forms.program, item)) {
        return null;
    }
    if (text === "raw-output") {
        if (!side.input || side.type.name !== "&mut") {
            return null;
        }
    } else if (side.input) {
        return tree.expressions.add(new Adapt(value, text === "raw-result" ? new RawStore() : new RawStoreConst()));
    }
    return tree.expressions.add(
        new Adapt(
            value,
            text === "raw-output" ? new RawOutput() : text === "raw-result" ? new RawResult() : new RawConstant(),
        ),
    );
}

export function convert(
    tree: mut<Tree>,
    forms: Forms,
    value: Id<Expression>,
    text: string,
    side: Side,
): Id<Expression> | null {
    if (side.input && (text === "Fn" || text === "FnOnce" || text === "FnMut")) {
        const direct = createList<string>();
        return callback(
            tree,
            forms,
            side.id,
            new CallbackInput(value, side.type.name !== "&", direct, side.executor, side.retained),
        );
    }
    if (
        text === "raw-address" ||
        text === "raw-const" ||
        text === "raw-output" ||
        text === "raw-result" ||
        text === "raw-constant"
    ) {
        return rawAddress(tree, forms, value, text, side);
    }
    if (text === "direct" && ownership(tree, side.type)) {
        return directOwner(tree, forms, value, side);
    }
    if (
        !side.input &&
        text === "borrow" &&
        !forms.layout.pointer(side.id, readPassing) &&
        forms.layout.bitwise(side.id)
    ) {
        return tree.expressions.add(new Adapt(value, new ReadAddress()));
    }
    const simple = side.input ? incoming(tree, forms, value, text, side) : outgoing(tree, value, text, side.type);
    if (simple !== null) {
        return simple;
    }
    const at = findUnits(text, "(", 0);
    if (at === null) {
        return null;
    }
    const last = scalarAt(text, unitLength(text) - 1);
    if (last === null || last !== 41) {
        return null;
    }
    const spelling = sliceUnits(text, 0, at);
    if (spelling === null) {
        return null;
    }
    const items = children(text, at + 1);
    if (rowCount(items) === 0) {
        return null;
    }
    if (side.input && (spelling === "Fn" || spelling === "FnOnce" || spelling === "FnMut")) {
        return callback(
            tree,
            forms,
            side.id,
            new CallbackInput(value, side.type.name !== "&", items, side.executor, side.retained),
        );
    }
    if (spelling === "tuple" || spelling === "range") {
        return product(tree, forms, value, side, new Parts(items, spelling === "range"));
    }
    if (rowCount(items) !== 1) {
        return null;
    }
    const child = rowAt(items, 0);
    if (!side.input && spelling === "nonzero") {
        const raw = tree.expressions.add(new Method(value, "get"));
        return outgoing(tree, raw, child, side.type);
    }
    if (!side.input && spelling === "deref") {
        const raw = tree.expressions.add(new Adapt(value, new ReadAddress()));
        return outgoing(tree, raw, child, side.type);
    }
    const name = side.type.name;
    if (spelling === "iterator" && !side.input && name === "tsonic_runtime::sequence::Sequence") {
        return iterator(tree, forms, value, child, side);
    }
    if (
        (spelling === "vec" && name === "Vec") ||
        (spelling === "array" && name === "") ||
        (spelling === "option" && name === "Option")
    ) {
        const item =
            spelling === "option" ? optionalPayload(forms.program, side.id) : forms.program.types.argument(side.id, 0);
        const inner = side.type.inner;
        if (item === null || inner === null) {
            return null;
        }
        const type = tree.types.at(inner);
        const local = tree.bindings.add(new Binding(null, null, false, null));
        const variable = tree.expressions.add(new Variable(local));
        const body = convert(tree, forms, variable, child, new Side(item, type, side.input, side.temporary, null));
        if (body === null) {
            return null;
        }
        const empty = spelling === "array" && emptyArray(side.type);
        const source = empty && side.input ? tree.expressions.add(new Method(value, "into_array")) : value;
        const result = tree.expressions.add(new Converted(source, local, spelling, body, side.close));
        return empty && !side.input ? tree.expressions.add(new Adapt(result, new EmptyArrayValue())) : result;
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

function product(
    tree: mut<Tree>,
    forms: Forms,
    value: Id<Expression>,
    side: Side,
    parts: Parts,
): Id<Expression> | null {
    const rows = forms.program.fieldsOf(side.id);
    if (rows === null || rows.count === 0) {
        return null;
    }
    if (parts.range) {
        if (side.input || rows.count !== 2 || rowCount(parts.items) !== 1) {
            return null;
        }
    } else if (rows.count !== rowCount(parts.items)) {
        return null;
    }
    const local = tree.bindings.add(new Binding(null, null, false, null));
    const source = tree.expressions.add(new Variable(local));
    let args = new IdList<Expression>();
    let fields = new IdList<Initializer>();
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        const position: uint32 = parts.range ? 0 : i;
        const entry = rowAt(parts.items, position);
        const split = parts.range ? null : findUnits(entry, "=", 0);
        if (!parts.range && split === null) {
            return null;
        }
        const name = split === null ? (i === 0 ? "start" : "end") : sliceUnits(entry, 0, split);
        const child = split === null ? entry : sliceUnits(entry, split + 1, unitLength(entry));
        if (name === null || child === null) {
            return null;
        }
        let j: uint32 = 0;
        while (j < rows.count && forms.program.field(forms.program.at(rows, j)).name !== name) {
            j += 1;
        }
        if (j === rows.count) {
            return null;
        }
        const id = forms.program.field(forms.program.at(rows, j)).type;
        const type = valueType(tree, forms, id);
        if (type === null) {
            return null;
        }
        const field = side.input
            ? tree.expressions.add(new Field(source, fieldPath(forms.program, forms.layout.fields, side.id, j)))
            : tree.expressions.add(new NativeField(source, i, parts.range));
        const part = convert(tree, forms, field, child, new Side(id, type, side.input, side.temporary, null));
        if (part === null) {
            return null;
        }
        if (side.input) {
            args.append(part);
        } else {
            const stored = initializer(tree, forms, side.id, j, part);
            fields.append(tree.initializers.add(stored));
        }
    }
    const values = tree.expressions.run(args);
    const initializers = tree.initializers.run(fields);
    if (!side.input) {
        tree.usage.name(forms.layout.structs.path(side.id));
    }
    const body = side.input
        ? tree.expressions.add(new Tuple(values))
        : tree.expressions.add(
              new ObjectValue(
                  forms.layout.structs.path(side.id),
                  initializers,
                  false,
                  forms.layout.families.marker(forms.program, forms.layout.fields, side.id),
                  null,
              ),
          );
    return tree.expressions.add(new Converted(value, local, "product", body, null));
}

// The native caller supplies values in the reverse direction of an
// ordinary link. A borrowed scalar uses the arrow ABI's by-value read.
function argument(
    tree: mut<Tree>,
    forms: Forms,
    value: Id<Expression>,
    conversion: string,
    side: Side,
): Id<Expression> | null {
    const name = side.type.name;
    if (conversion === "direct" && name === "&") {
        return tree.expressions.add(new Address(value, false, true));
    }
    const inner = side.type.inner;
    if (
        (conversion === "direct" || conversion === "option(direct)") &&
        name === "Option" &&
        inner !== null &&
        tree.types.at(inner).name === "&"
    ) {
        const item = optionalPayload(forms.program, side.id);
        const text = item !== null && forms.program.types.kind(item).same(kindString);
        return tree.expressions.add(new Adapt(value, text ? new LendTextOption() : new LendOption()));
    }
    if (conversion === "&mut") {
        return name === "&mut" ? value : null;
    }
    if (conversion === "&") {
        return name === "&" ? value : tree.expressions.add(new Adapt(value, new ReadAddress()));
    }
    if (conversion === "ref-copy(copy)") {
        const inner = tree.expressions.add(new Adapt(value, new ReadAddress()));
        return name === "&" ? inner : tree.expressions.add(new Adapt(inner, new ReadAddress()));
    }
    if (conversion === "str" || conversion === "ref-copy(copy-str)") {
        if (name !== "&") {
            return null;
        }
        return conversion === "str" ? value : tree.expressions.add(new Adapt(value, new ReadAddress()));
    }
    return convert(tree, forms, value, conversion, side);
}

function callback(tree: mut<Tree>, forms: Forms, type: TypeId, input: CallbackInput): Id<Expression> | null {
    if (!forms.program.types.kind(type).same(kindCallable)) {
        return null;
    }
    const count = forms.program.types.parameterCount(type);
    const conversions: borrow<List<string>> = input.conversions;
    const source = input.executor;
    const supplied = source !== null && !source.fresh;
    const resultAt = supplied ? count + 1 : count;
    if (rowCount(conversions) !== 0) {
        if (rowCount(conversions) !== resultAt + 1 || (supplied && rowAt(conversions, count) !== "&")) {
            return null;
        }
    }
    let names = new IdList<Binding>();
    let args = new IdList<Expression>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = forms.program.types.parameterType(type, i);
        const expected = contentType(tree, forms, field, forms.program.types.parameterAccess(type, i), false);
        if (expected === null) {
            return null;
        }
        const name = tree.bindings.add(
            new Binding(null, new Temporary(new ArgumentHome(), primaryWord(argumentRole.names(null))), false, null),
        );
        names.append(name);
        const variable = tree.expressions.add(new Variable(name));
        const conversion = rowCount(conversions) === 0 ? "direct" : rowAt(conversions, i);
        const part = argument(tree, forms, variable, conversion, new Side(field, expected, false, true, null));
        if (part === null) {
            return null;
        }
        args.append(part);
    }
    const needs = valueExecutor(forms.layout.selection, type);
    if (supplied) {
        const receiver = caller(tree);
        names.append(receiver);
        if (needs) {
            args.append(tree.read(receiver));
        }
    } else if (needs && source === null) {
        callerArgument(tree, args, false);
    }
    const local = tree.bindings.add(
        new Binding(null, new Temporary(new MutableHome(), primaryWord(callbackRole.names(null))), false, null),
    );
    const form = forms.layout.arrow(forms.program, type);
    const held = input.owned && !form.pointer;
    tree.usage.invoke(arrowPath(type));
    const ends = held && forms.layout.releaseExecutor(type) !== null;
    const taken = ends ? "transfer" : "take";
    const accessor = !held ? null : form.consumes ? taken : ends ? "get" : "function";
    const call = invokeCallback(tree, local, accessor, args, form);
    const last = rowCount(conversions) === 0 ? "direct" : rowAt(conversions, resultAt);
    const output = forms.program.types.resultType(type);
    const expectedResult = valueType(tree, forms, output);
    if (expectedResult === null) {
        return null;
    }
    const result = convert(tree, forms, call, last, new Side(output, expectedResult, true, false, null));
    if (result === null) {
        return null;
    }
    const bindings = tree.bindings.run(names);
    let action = new Callback(input.source, local, bindings, result, held);
    action.retainExecutor = input.retained && needs && source === null;
    action.suppliedExecutor = supplied;
    action.endExecutor = ends;
    return tree.expressions.add(action);
}
