import { widthOf } from "@types/domains/numbers";
import { require128 } from "../values/number.js";
import { kindTask } from "@types/domains/domains";
import { IdList } from "@base/identity/list";
import type { TypeId } from "@types/rows/type-rows";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import {
    ArrayShape,
    formNull,
    HandleShape,
    ListShape,
    replaceable,
    ResourceShape,
    type Shape,
    SliceShape,
} from "../../layout/model/shape.js";
import {
    type RuntimeFunction,
    runtimeBytesFrom,
    runtimeBytesOfNumbers,
    runtimeCopyNumbers,
    runtimeCopyPart,
    runtimeElementsOf,
    runtimeItemsOf,
    runtimeKeepRelease,
    runtimeObserved,
    runtimePartOf,
    runtimePlainBytes,
    runtimeAsyncItems,
    runtimeTakeBytes,
    runtimeTextFrom,
    runtimeViewOf,
    runtimeListFrom,
    runtimeTypedArray,
} from "../../runtime/catalog.js";
import {
    type ConversionForm,
    convertAsyncSequence,
    convertBytes,
    convertData,
    convertError,
    convertFunction,
    convertList,
    convertNull,
    convertPromise,
    convertRecord,
    convertRest,
    type Conversions,
    convertSame,
    convertSequence,
    convertSlice,
    convertSpread,
    convertTask,
    convertText,
    convertUndefined,
    convertUnion,
    convertUnknown,
    convertView,
    present,
    typedElement,
} from "../../selection/conversion.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Arrow, Choice, type Expression, Spread } from "../../tree/expression.js";
import { intrinsicError, intrinsicResolve, intrinsicIsArray, intrinsicUint8Array } from "../../tree/intrinsic.js";
import { keywordEmpty, keywordNull } from "../../tree/literal.js";
import { operatorAdd, operatorCoalesce, operatorEqual, operatorInstance, operatorTypeof } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Constant, Return, type Statement } from "../../tree/statement.js";
import type { Closed } from "../frame/closed.js";
import {
    binary,
    type ExpressionId,
    integer,
    intrinsic1,
    invoke,
    invoke1,
    member,
    nothing,
    reference,
    text,
    unary,
} from "../frame/expression.js";
import { receipt } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { inUnion } from "../values/union.js";

// A value on its way: the position of its conversion, its type in the program, and the direction.
export class Passage implements ImplicitlyCopyable {
    readonly at: uint32;
    readonly type: TypeId;
    // From the library to the program.
    readonly taking: boolean;

    constructor(at: uint32, type: TypeId, taking: boolean) {
        this.at = at;
        this.type = type;
        this.taking = taking;
    }
}

function kindOf(link: Link, way: Passage): ConversionForm {
    return link.links.functions.conversions.at(way.at).kind;
}

// What a conversion with one part has inside: an element, a result, or the value if it is there.
function inner(link: Link, types: Closed, way: Passage): Passage {
    const kind = kindOf(link, way);
    const shape = types.layout.shapes.at(way.type);
    if (kind.same(convertNull) || kind.same(convertUndefined)) {
        return new Passage(way.at + 1, present(types.program, way.type), way.taking);
    }
    if (is<ListShape>(shape)) {
        return new Passage(way.at + 1, shape.element, way.taking);
    }
    if (is<SliceShape>(shape)) {
        return new Passage(way.at + 1, shape.element, way.taking);
    }
    return new Passage(way.at + 1, types.program.types.argument(way.type, 0), way.taking);
}

// Whether the type without absence is in a field of the value, because it can be empty itself: `Unknown | null`.
function enclosed(types: Closed, union: TypeId): boolean {
    return types.layout.shapes.tagged(union) && !present(types.program, union).same(union);
}

// Whether the value has the storage of bytes. For a library it is bytes, or a list of a type that is `uint8` here.
function packed(shape: Shape): boolean {
    if (is<SliceShape>(shape)) {
        return shape.packed;
    }
    return is<ListShape>(shape) && shape.packed;
}

// Use the selection rule that checked the supplied conversion.
function partOf(link: Link, types: Closed, union: Passage, arm: TypeId): Passage {
    const at = link.links.functions.conversions.partOf(union.at, types.layout.shapes.at(arm));
    if (at === null) {
        throw new Error("A union without a conversion for one of its types");
    }
    return new Passage(at, arm, union.taking);
}

function unionChanges(link: Link, types: Closed, way: Passage): boolean {
    if (types.layout.shapes.tagged(way.type)) {
        return true;
    }
    for (let position: uint32 = 0; position < types.program.types.alternativeCount(way.type); position += 1) {
        const arm = types.program.types.alternative(way.type, position);
        if (!types.layout.shapes.form(arm).same(formNull) && changes(link, types, partOf(link, types, way, arm))) {
            return true;
        }
    }
    return false;
}

// What a library throws has to be converted, so its functions always change.
function functionChanges(link: Link, types: Closed, way: Passage): boolean {
    if (way.taking) {
        return true;
    }
    const rows: borrow<Conversions> = link.links.functions.conversions;
    let part = way.at + 1;
    for (let position: uint32 = 0; position < types.program.types.parameterCount(way.type); position += 1) {
        if (changes(link, types, new Passage(part, types.program.types.parameterType(way.type, position), true))) {
            return true;
        }
        part = rows.after(part);
    }
    return changes(link, types, new Passage(part, types.program.types.resultType(way.type), false));
}

// Whether a value can be different after the conversion.
function changes(link: Link, types: Closed, way: Passage): boolean {
    const kind = kindOf(link, way);
    if (kind.same(convertSame)) {
        const domain = types.program.types.kind(way.type).domain();
        return way.taking && domain !== null && widthOf(domain) === 128;
    }
    if (kind.same(convertText) || kind.same(convertError) || kind.same(convertUnknown)) {
        return way.taking;
    }
    if (kind.same(convertNull)) {
        return way.taking || enclosed(types, way.type) || changes(link, types, inner(link, types, way));
    }
    if (kind.same(convertUnion)) {
        return unionChanges(link, types, way);
    }
    // The bytes of a fixed array are the storage itself.
    if (kind.same(convertView)) {
        return way.taking || !is<ArrayShape>(types.layout.shapes.at(way.type));
    }
    if (kind.same(convertAsyncSequence)) {
        return way.taking || changes(link, types, inner(link, types, way));
    }
    return !kind.same(convertFunction) || functionChanges(link, types, way);
}

// Whether the conversion uses the value once, at the place where it is written.
function single(link: Link, types: Closed, way: Passage): boolean {
    if (!changes(link, types, way)) {
        return true;
    }
    const kind = kindOf(link, way);
    if (kind.same(convertNull) || kind.same(convertUndefined)) {
        return !enclosed(types, way.type) && !changes(link, types, inner(link, types, way));
    }
    const shape = types.layout.shapes.at(way.type);
    if (kind.same(convertBytes) || kind.same(convertView) || (kind.same(convertList) && packed(shape))) {
        return way.taking;
    }
    if (kind.same(convertSlice)) {
        return false;
    }
    if (kind.same(convertList)) {
        return !is<SliceShape>(shape);
    }
    return !kind.same(convertUnion) && !kind.same(convertFunction) && !kind.same(convertRest);
}

// The function that converts one value, or `null` if nothing changes.
function converter(link: mut<Link>, types: Closed, way: Passage): ExpressionId {
    if (!changes(link, types, way)) {
        return nothing(link.tree);
    }
    const binding = link.tree.bindings.add(new Binding(null));
    const value = reference(link.tree, binding);
    const body = answered(link, types, way, value);
    let parameters = new IdList<Binding>();
    parameters.append(binding);
    const run = link.tree.bindings.run(parameters);
    return link.tree.expressions.add(new Arrow(new Routine(run, body), false, false));
}

// The start and the end of a slice, or of the bytes of a list.
function bounds(link: mut<Link>, value: ExpressionId, sliced: boolean): IdList<Expression> {
    let result = new IdList<Expression>();
    const count = member(link.tree, value, "count");
    if (!sliced) {
        result.append(integer(link.tree, 0));
        result.append(count);
        return move(result);
    }
    const start = member(link.tree, value, "start");
    result.append(start);
    result.append(binary(link.tree, operatorAdd, start, count));
    return move(result);
}

// viewOf(value.data, 0, value.count), or takeBytes(value)
function view(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    const shape = types.layout.shapes.at(way.type);
    if (!way.taking) {
        const ends = bounds(link, value, is<SliceShape>(shape));
        let inputs = new IdList<Expression>();
        inputs.append(member(link.tree, value, "data"));
        inputs.append(ends.at(0));
        inputs.append(ends.at(1));
        return link.invoke(runtimeViewOf, inputs);
    }
    if (is<ListShape>(shape)) {
        return link.invoke1(runtimeTakeBytes, value);
    }
    const plain = link.invoke1(runtimePlainBytes, value);
    return is<SliceShape>(shape) ? link.invoke1(runtimePartOf, plain) : plain;
}

// value.slice(), value.map(item => …), or the same for a part
function listed(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    const item = inner(link, types, way);
    const changed = changes(link, types, item);
    let source = value;
    if (is<SliceShape>(types.layout.shapes.at(way.type))) {
        const data = member(link.tree, value, "data");
        const cut = member(link.tree, data, "slice");
        const ends = bounds(link, value, true);
        source = invoke(link.tree, cut, ends);
        if (!changed) {
            return source;
        }
    }
    const made = member(link.tree, source, changed ? "map" : "slice");
    if (!changed) {
        return invoke(link.tree, made, new IdList<Expression>());
    }
    const call = converter(link, types, item);
    return invoke1(link.tree, made, call);
}

// ...elementsOf(value), or ...elementsOf(value).map(item => …)
function spread(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    const item = inner(link, types, way);
    let source = is<SliceShape>(types.layout.shapes.at(way.type)) ? link.invoke1(runtimeElementsOf, value) : value;
    if (changes(link, types, item)) {
        const made = member(link.tree, source, "map");
        const call = converter(link, types, item);
        source = invoke1(link.tree, made, call);
    }
    return link.tree.expressions.add(new Spread(source));
}

function bytes(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    const plain = kindOf(link, way).same(convertBytes);
    if (way.taking) {
        return link.invoke1(plain ? runtimeBytesFrom : runtimeBytesOfNumbers, value);
    }
    const ends = bounds(link, value, is<SliceShape>(types.layout.shapes.at(way.type)));
    let inputs = new IdList<Expression>();
    inputs.append(member(link.tree, value, "data"));
    inputs.append(ends.at(0));
    inputs.append(ends.at(1));
    return link.invoke(plain ? runtimeCopyPart : runtimeCopyNumbers, inputs);
}

function typedList(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    const shape = types.layout.shapes.at(way.type);
    if (way.taking) {
        return link.invoke1(packed(shape) ? runtimeBytesOfNumbers : runtimeListFrom, value);
    }
    let elements = value;
    if (is<SliceShape>(shape)) {
        elements = link.invoke1(runtimeElementsOf, value);
    } else if (packed(shape)) {
        elements = bytes(link, types, way, value);
    }
    let inputs = new IdList<Expression>();
    const label = kindOf(link, way).label;
    inputs.append(text(link.tree, label));
    inputs.append(elements);
    return link.invoke(runtimeTypedArray, inputs);
}

// Keep the native promise when the representation of its result is unchanged.
function later(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    const item = inner(link, types, way);
    const promise = way.taking ? intrinsic1(link.tree, intrinsicResolve, value) : value;
    if (!changes(link, types, item)) {
        return promise;
    }
    const change = converter(link, types, item);
    const then = member(link.tree, promise, "then");
    return invoke1(link.tree, then, change);
}

// The value and the function that converts what is in it.
function carried(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): IdList<Expression> {
    let inputs = new IdList<Expression>();
    inputs.append(value);
    const inside = inner(link, types, way);
    const call = converter(link, types, inside);
    inputs.append(call);
    return move(inputs);
}

function withItems(
    link: mut<Link>,
    types: Closed,
    way: Passage,
    value: ExpressionId,
    target: RuntimeFunction,
): ExpressionId {
    const inputs = carried(link, types, way, value);
    return link.invoke(target, inputs);
}

// Whether a value of a library belongs to this type of a union. An object of the library is what nothing else is.
function recognized(link: mut<Link>, types: Closed, part: Passage, value: ExpressionId): ExpressionId {
    const shape = types.layout.shapes.at(part.type);
    if (is<ListShape>(shape) && kindOf(link, part).same(convertList)) {
        return intrinsic1(link.tree, intrinsicIsArray, value);
    }
    if (is<ListShape>(shape) || is<ResourceShape>(shape)) {
        const wanted: ExpressionId = link.tree.expressions.add(
            is<ListShape>(shape) ? intrinsicUint8Array : intrinsicError,
        );
        return binary(link.tree, operatorInstance, value, wanted);
    }
    return typed(link, types, part.type, value);
}

// typeof value === "string"
function typed(link: mut<Link>, types: Closed, arm: TypeId, value: ExpressionId): ExpressionId {
    const found = unary(link.tree, operatorTypeof, value);
    const wanted = text(link.tree, types.layout.shapes.form(arm).label);
    return binary(link.tree, operatorEqual, found, wanted);
}

// Whether a value of the program has this type of a union.
function selected(link: mut<Link>, types: Closed, union: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    if (!types.layout.shapes.tagged(union)) {
        return typed(link, types, arm, value);
    }
    const tag = member(link.tree, value, "tag");
    const wanted = integer(link.tree, types.layout.tags.at(arm));
    return binary(link.tree, operatorEqual, tag, wanted);
}

// The type of a union that needs no test after the others: an object of the library, or else the last one.
function untested(types: Closed, union: TypeId): TypeId {
    let result: TypeId | null = null;
    for (let position: uint32 = 0; position < types.program.types.alternativeCount(union); position += 1) {
        const arm = types.program.types.alternative(union, position);
        if (is<HandleShape>(types.layout.shapes.at(arm))) {
            return arm;
        }
        if (!types.layout.shapes.form(arm).same(formNull)) {
            result = arm;
        }
    }
    if (result === null) {
        throw new Error("A union without a type");
    }
    return result;
}

// A value of one type of a union. What the program gets has a tag if the union has tags.
function carried(link: mut<Link>, types: Closed, way: Passage, union: TypeId, value: ExpressionId): ExpressionId {
    const result = converted(link, types, way, value);
    return way.taking ? inUnion(link.tree, types.layout, union, way.type, result) : result;
}

// typeof value === "string" ? textFrom(value) : value
function chosen(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    const tagged = types.layout.shapes.tagged(way.type);
    const last = tagged && way.taking ? untested(types, way.type) : null;
    const payload = tagged && !way.taking ? member(link.tree, value, "value") : value;
    let result = payload;
    if (last !== null) {
        const plain = partOf(link, types, way, last);
        result = carried(link, types, plain, way.type, payload);
    }
    for (let position: uint32 = 0; position < types.program.types.alternativeCount(way.type); position += 1) {
        const arm = types.program.types.alternative(way.type, position);
        if (types.layout.shapes.form(arm).same(formNull) || (last !== null && last.same(arm))) {
            continue;
        }
        const part = partOf(link, types, way, arm);
        if (last === null && !changes(link, types, part)) {
            continue;
        }
        // `typeof` tells the types of a union without tags apart.
        const test =
            way.taking && tagged ? recognized(link, types, part, value) : selected(link, types, way.type, arm, value);
        const yes = carried(link, types, part, way.type, payload);
        result = link.tree.expressions.add(new Choice(test, yes, result));
    }
    return result;
}

// Absence of `Unknown | null`. The link says whether `null` from the library is the union or what the `Unknown` holds.
function apart(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    const inside = inner(link, types, way);
    const wide = kindOf(link, way).same(convertUndefined);
    const none = link.tree.expressions.add(wide ? keywordEmpty : keywordNull);
    if (!way.taking) {
        const content = member(link.tree, value, "value");
        const given = converted(link, types, inside, content);
        const empty = nothing(link.tree);
        const absent = binary(link.tree, operatorEqual, value, empty);
        return link.tree.expressions.add(new Choice(absent, none, given));
    }
    const found = wide ? value : binary(link.tree, operatorCoalesce, value, none);
    const absent = binary(link.tree, operatorEqual, found, none);
    const result = converted(link, types, inside, value);
    const there = inUnion(link.tree, types.layout, way.type, inside.type, result);
    const empty = nothing(link.tree);
    return link.tree.expressions.add(new Choice(absent, empty, there));
}

// A library can give `undefined` for absence. It gets what the link says.
function optional(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    if (enclosed(types, way.type)) {
        return apart(link, types, way, value);
    }
    const inside = inner(link, types, way);
    const changed = changes(link, types, inside);
    const empty =
        !way.taking && kindOf(link, way).same(convertUndefined)
            ? link.tree.expressions.add(keywordEmpty)
            : nothing(link.tree);
    const known = way.taking || !changed ? binary(link.tree, operatorCoalesce, value, empty) : value;
    if (!changed) {
        return known;
    }
    const none = nothing(link.tree);
    const test = binary(link.tree, operatorEqual, known, none);
    const there = converted(link, types, inside, value);
    return link.tree.expressions.add(new Choice(test, empty, there));
}

// A function that converts what it gets in one direction and what it gives in the other.
function between(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    const rest = kindOf(link, way).same(convertRest);
    const count = types.program.types.parameterCount(way.type);
    let parameters = new IdList<Binding>();
    let inputs = new IdList<Expression>();
    let part = way.at + 1;
    for (let position: uint32 = 0; position < count; position += 1) {
        const binding = link.tree.bindings.add(new Binding(null));
        parameters.append(binding);
        const input = reference(link.tree, binding);
        const type = types.program.types.parameterType(way.type, position);
        const place = replaceable(
            types.program.types,
            type,
            types.program.types.parameterAccess(way.type, position).local(),
        );
        if (place) {
            const key = link.tree.bindings.add(new Binding(null));
            parameters.append(key);
            inputs.append(input);
            inputs.append(reference(link.tree, key));
            part = link.links.functions.conversions.after(part);
            continue;
        }
        const passage = new Passage(part, type, !way.taking);
        // The array of the rest is new already.
        const own = rest && position + 1 === count && !changes(link, types, inner(link, types, passage));
        const argument = own ? input : converted(link, types, passage, input);
        const task =
            passage.taking &&
            types.program.types.kind(type).same(kindTask) &&
            types.program.types.parameterAccess(way.type, position).owned();
        inputs.append(task ? link.invoke1(runtimeObserved, argument) : argument);
        part = link.links.functions.conversions.after(part);
    }
    const given = types.program.types.resultType(way.type);
    if (replaceable(types.program.types, given, types.program.types.resultBinding(way.type).access)) {
        const keys = link.tree.bindings.add(new Binding(null));
        parameters.append(keys);
        inputs.append(reference(link.tree, keys));
    }
    // Native callbacks pass the caller after all source arguments and any result key.
    // A rest adapter belongs to a JavaScript library whose remaining arguments all go in the list.
    if (!rest && types.layout.selection.needsExecutorValue(way.type)) {
        const executor = link.tree.bindings.add(new Binding("executor"));
        parameters.append(executor);
        inputs.append(reference(link.tree, executor));
    }
    const call = invoke(link.tree, value, inputs);
    const result = new Passage(part, given, way.taking);
    const body = way.taking ? guarded(link, types, result, call) : answered(link, types, result, call);
    const run = link.tree.bindings.run(parameters);
    const made = link.tree.expressions.add(new Arrow(new Routine(run, body), rest, false));
    if (way.taking || !types.layout.releasing.has(way.type)) {
        return made;
    }
    // Whoever gets the function can release what it owns, as without the conversion.
    let both = new IdList<Expression>();
    both.append(made);
    both.append(value);
    return link.invoke(runtimeKeepRelease, both);
}

// The value after its conversion. It is a reference, or a member of one, if the conversion is not `single`.
export function converted(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    if (!changes(link, types, way)) {
        return value;
    }
    const kind = kindOf(link, way);
    if (kind.same(convertSame)) {
        const domain = types.program.types.kind(way.type).domain();
        if (domain === null) {
            throw new Error("Missing integer domain");
        }
        return require128(link, domain, value);
    }
    if (kind.same(convertFunction) || kind.same(convertRest)) {
        return between(link, types, way, value);
    }
    if (kind.same(convertUnion)) {
        return chosen(link, types, way, value);
    }
    if (kind.same(convertNull) || kind.same(convertUndefined)) {
        return optional(link, types, way, value);
    }
    if (kind.same(convertBytes) || (kind.same(convertList) && packed(types.layout.shapes.at(way.type)))) {
        return bytes(link, types, way, value);
    }
    if (typedElement(kind.label) !== null) {
        return typedList(link, types, way, value);
    }
    if (kind.same(convertView)) {
        return view(link, types, way, value);
    }
    if (kind.same(convertList)) {
        return listed(link, types, way, value);
    }
    if (kind.same(convertSpread)) {
        return spread(link, types, way, value);
    }
    if (kind.same(convertSlice)) {
        const items = listed(link, types, way, value);
        return link.invoke1(runtimePartOf, items);
    }
    if (kind.same(convertSequence)) {
        return withItems(link, types, way, value, runtimeItemsOf);
    }
    if (kind.same(convertAsyncSequence)) {
        const item = inner(link, types, way);
        return changes(link, types, item) ? withItems(link, types, way, value, runtimeAsyncItems) : value;
    }
    if (kind.same(convertTask) || kind.same(convertPromise)) {
        return later(link, types, way, value);
    }
    if (kind.same(convertUnknown)) {
        const empty = nothing(link.tree);
        return binary(link.tree, operatorCoalesce, value, empty);
    }
    if (kind.same(convertRecord)) {
        const own = link.record(way.type, way.taking);
        const callee = reference(link.tree, own);
        return invoke1(link.tree, callee, value);
    }
    if (!kind.same(convertData)) {
        return kind.same(convertText) ? link.invoke1(runtimeTextFrom, value) : link.nativeError(value);
    }
    const target = link.object(way.type);
    const callee = reference(link.tree, target);
    return invoke1(link.tree, callee, value);
}

// return textFrom(call)
export function answered(link: mut<Link>, types: Closed, way: Passage, call: ExpressionId): Block {
    let statements = new IdList<Statement>();
    let value = call;
    if (!single(link, types, way)) {
        const result = link.tree.bindings.add(new Binding("result"));
        statements.append(link.tree.addStatement(new Constant(result, call)));
        value = reference(link.tree, result);
    }
    const last = converted(link, types, way, value);
    statements.append(link.tree.addStatement(new Return(last)));
    return link.tree.block(statements);
}

export function protect(link: mut<Link>, body: Block): Block {
    const guarded = receipt(link, body);
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(guarded));
    return link.tree.block(statements);
}

// A call of a library, whose errors are converted too.
export function guarded(link: mut<Link>, types: Closed, way: Passage, call: ExpressionId): Block {
    const body = answered(link, types, way, call);
    return protect(link, body);
}
