import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { FieldPart } from "@core/storage/layout";
import { machineFree } from "../../runtime/catalog.js";
import { libraryBlock, libraryUnsafeCell, libraryAsyncSequence, libraryGuard, libraryMutex, librarySequence, libraryShared, libraryTask } from "@names/declarations/standard";
import type { TypeId } from "@types/rows/type-rows";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { ArrayShape, FunctionShape, ListShape, MapShape, HandleShape, ObjectShape, ResourceShape, UnionShape, ViewShape } from "../../layout/model/shape.js";
import { stepName } from "../../layout/model/view.js";
import { runtimeClearMap, runtimeCutList, runtimeSpreadMap, runtimeUnwind } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Element, type Expression } from "../../tree/expression.js";
import { keywordEmpty, keywordNull } from "../../tree/literal.js";
import { FunctionItem } from "../../tree/module.js";
import { operatorNotEqual } from "../../tree/operator.js";
import { plainRoutine, Routine } from "../../tree/routine.js";
import { Constant, Evaluate, If, Repeat, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Closed } from "../frame/closed.js";
import { binary, type ExpressionId, integer, invoke, list, member, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { locked, unlock } from "../values/lock.js";
import { Chain, cleanupOf, method, released, releaser } from "./release.js";
import { leave } from "../values/shared.js";
import { active } from "../values/union.js";
import { viewed } from "../values/view.js";

// Whether a value of this type can own one of the type `owner` again at any depth.
export function returns(types: Closed, owner: TypeId, part: TypeId): boolean {
    const own = types.layout.releasing.group(owner);
    const other = types.layout.releasing.group(part);
    return own !== null && other !== null && own === other;
}

// work.push(step, value)
function later(link: mut<Link>, step: ExpressionId, value: ExpressionId, work: ExpressionId): ExpressionId {
    const push = member(link.tree, work, "push");
    let inputs = new IdList<Expression>();
    inputs.append(step);
    inputs.append(value);
    return invoke(link.tree, push, inputs);
}

export function stepOf(link: mut<Link>, type: TypeId): ExpressionId {
    const binding = link.step(type);
    return reference(link.tree, binding);
}

class Part implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: ExpressionId;

    constructor(type: TypeId, value: ExpressionId) {
        this.type = type;
        this.value = value;
    }
}

// The parts of one value in the order in which they are released. The ones before the first that comes back are released in
// place, and the others go into the list of the pending work.
export class Parts {
    private readonly types: borrow<Closed, types>;
    private readonly owner: TypeId;
    chain: Chain;
    private pending: List<Part>;

    constructor(types: Closed, owner: TypeId) {
        this.types = types;
        this.owner = owner;
        this.chain = new Chain();
        this.pending = createList<Part>();
    }

    // Whether something goes into the list.
    waits(): boolean { return rowCount(this.pending) !== 0; }

    add(this: mut<Parts>, link: mut<Link>, type: TypeId, value: ExpressionId): void {
        if (this.waits() || returns(this.types, this.owner, type)) {
            appendRow(this.pending, new Part(type, value));
            return;
        }
        const call = released(link, this.types.program, this.types.layout, type, value);
        this.chain.add(link.tree, new Evaluate(call), this.types.layout.releasing.throws(type));
    }

    // The last part goes into the list first, so the first one is taken out first.
    finish(this: mut<Parts>, link: mut<Link>, work: ExpressionId | null): IdList<Statement> {
        for (let position = rowCount(this.pending); position > 0; position -= 1) {
            const part = rowAt(this.pending, position - 1);
            if (work === null) throw new Error("A part that comes back needs the list");
            const step = returns(this.types, this.owner, part.type) ? stepOf(link, part.type)
                : releaser(link, this.types.program, this.types.layout, part.type);
            const call = later(link, step, part.value, work);
            this.chain.add(link.tree, new Evaluate(call), false);
        }
        return this.chain.finish(link.tree);
    }
}

function one(tree: mut<Tree>, statement: Statement): IdList<Statement> {
    let result = new IdList<Statement>();
    result.append(tree.addStatement(statement));
    return move(result);
}

function when(tree: mut<Tree>, test: ExpressionId, action: ExpressionId): If {
    const inside = one(tree, new Evaluate(action));
    const block = tree.block(inside);
    return new If(test, block, null);
}

// Puts the object into an array for the hook, and gives the binding of the array.
function boxed(link: mut<Link>, chain: mut<Chain>, value: ExpressionId): ExpressionId {
    let items = new IdList<Expression>();
    items.append(value);
    const array = list(link.tree, items);
    const binding = link.tree.bindings.add(new Binding("box"));
    chain.add(link.tree, new Constant(binding, array), false);
    return reference(link.tree, binding);
}

// Calls the hook. The result is the object that has the parts afterwards.
function hooked(link: mut<Link>, types: Closed, chain: mut<Chain>, type: TypeId, value: ExpressionId): ExpressionId {
    const hook = cleanupOf(types.program, type).hook;
    if (hook === null) return value;
    const binding = link.instance(types.program, hook);
    const callee = reference(link.tree, binding);
    let inputs = new IdList<Expression>();
    if (types.layout.inputs.at(types.program, hook, 0)) {
        inputs.append(value);
        const direct = invoke(link.tree, callee, inputs);
        chain.add(link.tree, new Evaluate(direct), types.layout.releasing.hookThrows(type));
        return value;
    }
    const box = boxed(link, chain, value);
    const zero = integer(link.tree, 0);
    inputs.append(box);
    inputs.append(zero);
    const object = link.tree.expressions.add(new Element(box, zero));
    const call = invoke(link.tree, callee, inputs);
    chain.add(link.tree, new Evaluate(call), types.layout.releasing.hookThrows(type));
    return object;
}

// The hook, then the fields in the order of the cleanup.
function releaseClass(link: mut<Link>, types: Closed, whole: Part, shape: ObjectShape, work: ExpressionId | null): IdList<Statement> {
    const type = whole.type;
    const cleanup = cleanupOf(types.program, type);
    let parts = new Parts(types, type);
    const object = hooked(link, types, parts.chain, type, whole.value);
    for (let position: uint32 = 0; position < cleanup.parts.count; position += 1) {
        const part = types.program.part(types.program.at(cleanup.parts, position));
        if (!is<FieldPart>(part) || !types.layout.releasing.has(part.type)) continue;
        const field = types.program.field(types.program.at(shape.fields, part.position));
        const inside = member(link.tree, object, field.name);
        parts.add(link, part.type, inside);
    }
    return parts.finish(link, work);
}

function releaseUnion(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId, work: ExpressionId | null): IdList<Statement> {
    let result = new IdList<Statement>();
    for (let position: uint32 = 0; position < types.program.types.alternativeCount(type); position += 1) {
        const arm = types.program.types.alternative(type, position);
        if (!types.layout.releasing.has(arm)) continue;
        const test = active(link.tree, types.layout, type, value, arm);
        const inside = types.layout.shapes.tagged(type) ? member(link.tree, value, "value") : value;
        const call = releaseArm(link, types, type, new Part(arm, inside), work);
        const statement = when(link.tree, test, call);
        result.append(link.tree.addStatement(statement));
    }
    return move(result);
}

// An arm that comes back is no union, so its step puts what it owns into the list.
function releaseArm(link: mut<Link>, types: Closed, union: TypeId, arm: Part, work: ExpressionId | null): ExpressionId {
    if (work === null || !returns(types, union, arm.type)) return released(link, types.program, types.layout, arm.type, arm.value);
    const step = stepOf(link, arm.type);
    let inputs = new IdList<Expression>();
    inputs.append(arm.value);
    inputs.append(work);
    return invoke(link.tree, step, inputs);
}

// The last element first. Each one is taken out before its release, so nothing can release it again. The runtime goes on
// after an error.
function releaseElements(link: mut<Link>, types: Closed, element: TypeId, value: ExpressionId): IdList<Statement> {
    const zero = integer(link.tree, 0);
    if (types.layout.releasing.throws(element)) {
        const action = releaser(link, types.program, types.layout, element);
        let inputs = new IdList<Expression>();
        inputs.append(value);
        inputs.append(zero);
        inputs.append(action);
        const all = link.invoke(runtimeCutList, inputs);
        return one(link.tree, new Evaluate(all));
    }
    const count = member(link.tree, value, "length");
    const test = binary(link.tree, operatorNotEqual, count, zero);
    const last = method(link.tree, value, "pop");
    const call = released(link, types.program, types.layout, element, last);
    const inside = one(link.tree, new Evaluate(call));
    const body = link.tree.block(inside);
    return one(link.tree, new Repeat(null, test, null, body, null));
}

// The array or the list goes into the list again, and above it its last element.
function stepElements(link: mut<Link>, type: TypeId, element: TypeId, value: ExpressionId, work: ExpressionId): IdList<Statement> {
    const count = member(link.tree, value, "length");
    const zero = integer(link.tree, 0);
    const test = binary(link.tree, operatorNotEqual, count, zero);
    const own = stepOf(link, type);
    const again = later(link, own, value, work);
    let inside = one(link.tree, new Evaluate(again));
    const step = stepOf(link, element);
    const last = method(link.tree, value, "pop");
    const next = later(link, step, last, work);
    inside.append(link.tree.addStatement(new Evaluate(next)));
    const body = link.tree.block(inside);
    return one(link.tree, new If(test, body, null));
}

function releaseSequence(link: mut<Link>, types: Closed, whole: Part, element: TypeId, work: ExpressionId | null): IdList<Statement> {
    return work === null ? releaseElements(link, types, element, whole.value) : stepElements(link, whole.type, element, whole.value, work);
}

// clearMap(map, release): the values from the last to the first, also after an error.
export function emptied(link: mut<Link>, types: Closed, shape: MapShape, value: ExpressionId): ExpressionId {
    const inside = shape.value;
    if (inside === null) throw new Error("A set has nothing to release");
    let inputs = new IdList<Expression>();
    inputs.append(value);
    inputs.append(releaser(link, types.program, types.layout, inside));
    return link.invoke(runtimeClearMap, inputs);
}

// spreadMap(map, step, work): the last value goes on top of the remaining work for this map.
function stepMap(link: mut<Link>, shape: MapShape, value: ExpressionId, work: ExpressionId): IdList<Statement> {
    const inside = shape.value;
    if (inside === null) throw new Error("A set has nothing to release");
    let inputs = new IdList<Expression>();
    inputs.append(value);
    inputs.append(stepOf(link, inside));
    inputs.append(work);
    const all = link.invoke(runtimeSpreadMap, inputs);
    return one(link.tree, new Evaluate(all));
}

function releaseResource(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId, work: ExpressionId | null): IdList<Statement> {
    const shape = types.layout.shapes.at(type);
    if (!is<ResourceShape>(shape)) throw new Error("Expected a resource");
    if (shape.library.same(libraryGuard)) {
        const end = unlock(link, types.layout, type, value);
        return one(link.tree, new Evaluate(end));
    }
    const payload = shape.payload;
    if (shape.library.same(libraryBlock)) {
        const free = link.invoke1(machineFree, value);
        return one(link.tree, new Evaluate(free));
    }
    if (shape.library.same(libraryUnsafeCell) && payload !== null) {
        if (!types.layout.releasing.has(payload)) return new IdList<Statement>();
        const call = releaseInside(link, types, type, new Part(payload, value), work);
        return one(link.tree, new Evaluate(call));
    }
    if (shape.library.same(libraryMutex) && payload !== null) {
        const inside = locked(link, types.layout, type, value);
        const call = releaseInside(link, types, type, new Part(payload, inside), work);
        return one(link.tree, new Evaluate(call));
    }
    if (shape.library.same(librarySequence) || shape.library.same(libraryAsyncSequence) || shape.library.same(libraryTask)) {
        const call = released(link, types.program, types.layout, type, value);
        return one(link.tree, new Evaluate(call));
    }
    if (!shape.library.same(libraryShared)) throw new Error("A resource without a release");
    const last = leave(link, types.layout, type, value);
    if (payload === null || !types.layout.releasing.has(payload)) return one(link.tree, new Evaluate(last));
    const inside = member(link.tree, value, "value");
    const call = releaseInside(link, types, type, new Part(payload, inside), work);
    const row = when(link.tree, last, call);
    return one(link.tree, row);
}

// What a `Shared` or a `Mutex` contains.
function releaseInside(link: mut<Link>, types: Closed, owner: TypeId, part: Part, work: ExpressionId | null): ExpressionId {
    if (work === null || !returns(types, owner, part.type)) return released(link, types.program, types.layout, part.type, part.value);
    const step = stepOf(link, part.type);
    return later(link, step, part.value, work);
}

// A closure has the function only if it owns something, an interface value only if its class does.
function releaseHidden(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId, work: ExpressionId | null): IdList<Statement> {
    const view = is<ViewShape>(types.layout.shapes.at(type));
    if (view && types.layout.classes.delivery(type) !== null) return new IdList<Statement>();
    const callee = member(link.tree, value, work === null ? "release" : stepName);
    const missing = view ? link.tree.expressions.add(keywordNull) : link.tree.expressions.add(keywordEmpty);
    const test = binary(link.tree, operatorNotEqual, callee, missing);
    let inputs = new IdList<Expression>();
    if (view) inputs.append(viewed(link.tree, value));
    if (work !== null) inputs.append(work);
    const call = invoke(link.tree, callee, inputs);
    const row = when(link.tree, test, call);
    return one(link.tree, row);
}

// What releases one value. `work` is the list of the pending work in a step, and null in the release of a type without a group.
function statementsOf(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId, work: ExpressionId | null): IdList<Statement> {
    const shape = types.layout.shapes.at(type);
    if (is<HandleShape>(shape)) {
        const row = types.program.classLayout(type);
        if (row === null) throw new Error("Missing native owner layout");
        return releaseClass(link, types, new Part(type, value), new ObjectShape(row.fields, row.form), work);
    }
    if (is<ObjectShape>(shape)) return releaseClass(link, types, new Part(type, value), shape, work);
    if (is<UnionShape>(shape)) return releaseUnion(link, types, type, value, work);
    if (is<ArrayShape>(shape)) return releaseSequence(link, types, new Part(type, value), shape.element, work);
    if (is<ListShape>(shape)) return releaseSequence(link, types, new Part(type, value), shape.element, work);
    if (is<MapShape>(shape)) {
        if (work !== null) return stepMap(link, shape, value, work);
        const all = emptied(link, types, shape, value);
        return one(link.tree, new Evaluate(all));
    }
    if (is<ResourceShape>(shape)) return releaseResource(link, types, type, value, work);
    if (!is<ViewShape>(shape) && !is<FunctionShape>(shape)) throw new Error("A type without a release");
    return releaseHidden(link, types, type, value, work);
}

// unwind(step, value)
export function unwound(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(stepOf(link, type));
    inputs.append(value);
    return link.invoke(runtimeUnwind, inputs);
}

function write(link: mut<Link>, binding: Id<Binding>, inputs: IdList<Binding>, statements: IdList<Statement>): void {
    const body = link.tree.block(statements);
    const parameters = link.tree.bindings.run(inputs);
    link.item(new FunctionItem(binding, plainRoutine, new Routine(parameters, body)));
}

// Writes the release function of a type.
export function writeRelease(link: mut<Link>, types: Closed, type: TypeId): void {
    let inputs = new IdList<Binding>();
    inputs.append(link.tree.bindings.add(new Binding("value")));
    const value = reference(link.tree, inputs.at(0));
    const binding = link.release(type);
    if (types.layout.releasing.group(type) === null) {
        const statements = statementsOf(link, types, type, value, null);
        write(link, binding, inputs, statements);
        return;
    }
    const all = unwound(link, type, value);
    const statements = one(link.tree, new Evaluate(all));
    write(link, binding, inputs, statements);
}

// Writes the step of a type whose values can own each other.
export function writeStep(link: mut<Link>, types: Closed, type: TypeId): void {
    let inputs = new IdList<Binding>();
    inputs.append(link.tree.bindings.add(new Binding("value")));
    inputs.append(link.tree.bindings.add(new Binding("work")));
    const value = reference(link.tree, inputs.at(0));
    const work = reference(link.tree, inputs.at(1));
    const statements = statementsOf(link, types, type, value, work);
    const binding = link.step(type);
    write(link, binding, inputs, statements);
}
