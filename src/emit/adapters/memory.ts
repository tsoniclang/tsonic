import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { domainBFloat16, type NumericDomain } from "@names/declarations/standard";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { floating } from "@types/domains/domains";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { armBytes } from "../../layout/model/memory.js";
import { ArrayShape, ObjectShape, formBoolean, formNull, NumberShape, PlainShape, type Shape, UnionShape, wide, width } from "../../layout/model/shape.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeLoad128, runtimeStore128, runtimeExpandBFloat, runtimePackBFloat } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Assign, Element, type Expression, FieldValue } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { FunctionItem } from "../../tree/module.js";
import { operatorAdd, operatorEqual, operatorLess, operatorMultiply, operatorNotEqual } from "../../tree/operator.js";
import { plainRoutine, Routine } from "../../tree/routine.js";
import { Constant, Evaluate, If, Repeat, Return, type Statement, Variable } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { emptyArray } from "../values/array.js";
import { Closed } from "../frame/closed.js";
import { binary, type ExpressionId, integer, invoke, member, nothing, object, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { signed } from "../values/number.js";
import { active, inUnion } from "../values/union.js";

// One function while it is written: a `DataView`, and where the value begins.
class Access {
    readonly view: Id<Binding>;
    readonly offset: Id<Binding>;
    // The first byte after `offset`.
    readonly start: uint32;

    constructor(view: Id<Binding>, offset: Id<Binding>, start: uint32) {
        this.view = view;
        this.offset = offset;
        this.start = start;
    }

    at(bytes: uint32): Access { return new Access(this.view, this.offset, this.start + bytes); }

    position(tree: mut<Tree>): ExpressionId {
        const offset = reference(tree, this.offset);
        if (this.start === 0) return offset;
        const bytes = integer(tree, this.start);
        return binary(tree, operatorAdd, offset, bytes);
    }
}

// The end of the name of the functions of a `DataView`.
function accessor(domain: NumericDomain): string {
    const bits = decimal(width(domain));
    if (domain.same(domainBFloat16)) return "Uint16";
    if (floating(domain)) return concat("Float", bits);
    if (wide(domain)) return signed(domain) ? "BigInt64" : "BigUint64";
    return concat(signed(domain) ? "Int" : "Uint", bits);
}

function unsigned(bytes: uint32): string { return concat("Uint", decimal(bytes * 8)); }

// view.getInt32(offset + 4, true), or view.setInt32(offset + 4, value, true)
function access(tree: mut<Tree>, at: Access, name: string, value: ExpressionId | null): ExpressionId {
    const view = reference(tree, at.view);
    const callee = member(tree, view, concat(value === null ? "get" : "set", name));
    let inputs = new IdList<Expression>();
    inputs.append(at.position(tree));
    if (value !== null) inputs.append(value);
    if (name !== "Int8" && name !== "Uint8") inputs.append(tree.expressions.add(new TruthLiteral(true)));
    return invoke(tree, callee, inputs);
}

// load(view, offset), or store(view, offset, value)
function delegate(tree: mut<Tree>, at: Access, own: Id<Binding>, value: ExpressionId | null): ExpressionId {
    const callee = reference(tree, own);
    let inputs = new IdList<Expression>();
    inputs.append(reference(tree, at.view));
    inputs.append(at.position(tree));
    if (value !== null) inputs.append(value);
    return invoke(tree, callee, inputs);
}

function transfer128(link: mut<Link>, at: Access, domain: NumericDomain, value: ExpressionId | null): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(reference(link.tree, at.view));
    inputs.append(at.position(link.tree));
    inputs.append(link.tree.expressions.add(new TruthLiteral(signed(domain))));
    if (value !== null) inputs.append(value);
    return link.invoke(value === null ? runtimeLoad128 : runtimeStore128, inputs);
}

// The value of a type without parts, or null. An index is a number of 4 bytes.
function plainName(shape: Shape): string | null {
    if (is<NumberShape>(shape)) return accessor(shape.domain);
    if (!is<PlainShape>(shape)) return null;
    return shape.form.same(formBoolean) ? "Uint8" : "Uint32";
}

function loaded(link: mut<Link>, layout: Layout, type: TypeId, at: Access): ExpressionId {
    const shape = layout.shapes.at(type);
    if (is<NumberShape>(shape) && width(shape.domain) === 128) return transfer128(link, at, shape.domain, null);
    if (layout.shapes.form(type).same(formNull)) return nothing(link.tree);
    const name = plainName(shape);
    if (name === null) {
        const own = link.load(type);
        return delegate(link.tree, at, own, null);
    }
    const value = access(link.tree, at, name, null);
    if (is<NumberShape>(shape) && shape.domain.same(domainBFloat16)) return link.invoke1(runtimeExpandBFloat, value);
    if (!layout.shapes.form(type).same(formBoolean)) return value;
    const zero = integer(link.tree, 0);
    return binary(link.tree, operatorNotEqual, value, zero);
}

function storing(link: mut<Link>, layout: Layout, type: TypeId, at: Access, value: ExpressionId): ExpressionId {
    const shape = layout.shapes.at(type);
    if (is<NumberShape>(shape) && width(shape.domain) === 128) return transfer128(link, at, shape.domain, value);
    if (is<NumberShape>(shape) && shape.domain.same(domainBFloat16)) {
        const bits = link.invoke1(runtimePackBFloat, value);
        return access(link.tree, at, "Uint16", bits);
    }
    const name = plainName(shape);
    if (name !== null) return access(link.tree, at, name, value);
    const own = link.store(type);
    return delegate(link.tree, at, own, value);
}

function evaluate(tree: mut<Tree>, statements: mut<IdList<Statement>>, value: ExpressionId): void {
    statements.append(tree.addStatement(new Evaluate(value)));
}

// for (let i = 0; i < length; i += 1) …. `offset` in the body is the position of the element.
function loop(tree: mut<Tree>, statements: mut<IdList<Statement>>, index: Id<Binding>, length: uint32, body: Block): void {
    const zero = integer(tree, 0);
    statements.append(tree.addStatement(new Variable(index, zero)));
    const counter = reference(tree, index);
    const limit = integer(tree, length);
    const test = binary(tree, operatorLess, counter, limit);
    const one = integer(tree, 1);
    const next = binary(tree, operatorAdd, counter, one);
    const step = tree.expressions.add(new Assign(counter, next));
    statements.append(tree.addStatement(new Repeat(null, test, step, body, null)));
}

// const position = offset + i * size;
function elementAccess(tree: mut<Tree>, inside: mut<IdList<Statement>>, at: Access, index: Id<Binding>, size: uint32): Access {
    const counter = reference(tree, index);
    const bytes = integer(tree, size);
    const distance = binary(tree, operatorMultiply, counter, bytes);
    const start = at.position(tree);
    const sum = binary(tree, operatorAdd, start, distance);
    const binding = tree.bindings.add(new Binding("position"));
    inside.append(tree.addStatement(new Constant(binding, sum)));
    return new Access(at.view, binding, 0);
}

function loadArray(link: mut<Link>, layout: Layout, shape: ArrayShape, at: Access): Block {
    let statements = new IdList<Statement>();
    const values = link.tree.bindings.add(new Binding("values"));
    const empty = emptyArray(link.tree, shape);
    statements.append(link.tree.addStatement(new Constant(values, empty)));
    const array = reference(link.tree, values);
    if (shape.length !== 0) {
        const index = link.tree.bindings.add(new Binding("i"));
        let inside = new IdList<Statement>();
        const position = elementAccess(link.tree, inside, at, index, layout.memory.size(shape.element));
        const value = loaded(link, layout, shape.element, position);
        const counter = reference(link.tree, index);
        const target = link.tree.expressions.add(new Element(array, counter));
        const write = link.tree.expressions.add(new Assign(target, value));
        evaluate(link.tree, inside, write);
        const body = link.tree.block(inside);
        loop(link.tree, statements, index, shape.length, body);
    }
    statements.append(link.tree.addStatement(new Return(array)));
    return link.tree.block(statements);
}

function storeArray(link: mut<Link>, layout: Layout, shape: ArrayShape, at: Access, value: ExpressionId): Block {
    let statements = new IdList<Statement>();
    if (shape.length !== 0) {
        const index = link.tree.bindings.add(new Binding("i"));
        let inside = new IdList<Statement>();
        const position = elementAccess(link.tree, inside, at, index, layout.memory.size(shape.element));
        const counter = reference(link.tree, index);
        const element = link.tree.expressions.add(new Element(value, counter));
        const write = storing(link, layout, shape.element, position, element);
        evaluate(link.tree, inside, write);
        const body = link.tree.block(inside);
        loop(link.tree, statements, index, shape.length, body);
    }
    return link.tree.block(statements);
}

function loadClass(link: mut<Link>, types: Closed, type: TypeId, at: Access): Block {
    let fields = new IdList<FieldValue>();
    const layout = types.program.fieldsOf(type);
    if (layout === null) throw new Error("Missing shared class fields");
    const plan = types.program.packed(type);
    let bytes: uint32 = 0;
    for (let position: uint32 = 0; position < layout.count; position += 1) {
        const field = types.program.field(types.program.at(layout, position));
        if (plan !== null) bytes = plan.field(position).offset.word3;
        const value = loaded(link, types.layout, field.type, at.at(bytes));
        fields.append(link.tree.fields.add(new FieldValue(field.name, value)));
        if (plan === null) bytes += types.layout.memory.size(field.type);
    }
    let statements = new IdList<Statement>();
    const result = object(link.tree, fields);
    statements.append(link.tree.addStatement(new Return(result)));
    return link.tree.block(statements);
}

function storeClass(link: mut<Link>, types: Closed, type: TypeId, at: Access, value: ExpressionId): Block {
    let statements = new IdList<Statement>();
    const layout = types.program.fieldsOf(type);
    if (layout === null) throw new Error("Missing shared class fields");
    const plan = types.program.packed(type);
    let bytes: uint32 = 0;
    for (let position: uint32 = 0; position < layout.count; position += 1) {
        const field = types.program.field(types.program.at(layout, position));
        if (plan !== null) bytes = plan.field(position).offset.word3;
        if (!types.layout.shapes.form(field.type).same(formNull)) {
            const part = member(link.tree, value, field.name);
            const write = storing(link, types.layout, field.type, at.at(bytes), part);
            evaluate(link.tree, statements, write);
        }
        if (plan === null) bytes += types.layout.memory.size(field.type);
    }
    return link.tree.block(statements);
}

// The last arm needs no test, because the value is one of them.
function branch(tree: mut<Tree>, statements: mut<IdList<Statement>>, test: ExpressionId, body: Block, last: boolean): void {
    if (!last) {
        statements.append(tree.addStatement(new If(test, body, null)));
        return;
    }
    for (let position: uint32 = 0; position < body.count; position += 1) {
        const row = tree.statement(body, position);
        statements.append(tree.addStatement(row));
    }
}

function loadUnion(link: mut<Link>, types: Closed, type: TypeId, at: Access): Block {
    const count = types.program.types.alternativeCount(type);
    const bytes = armBytes(count);
    let statements = new IdList<Statement>();
    const binding = link.tree.bindings.add(new Binding("arm"));
    const stored = access(link.tree, at, unsigned(bytes), null);
    statements.append(link.tree.addStatement(new Constant(binding, stored)));
    for (let position: uint32 = 0; position < count; position += 1) {
        const arm = types.program.types.alternative(type, position);
        const value = loaded(link, types.layout, arm, at.at(bytes));
        const result = inUnion(link.tree, types.layout, type, arm, value);
        let inside = new IdList<Statement>();
        inside.append(link.tree.addStatement(new Return(result)));
        const body = link.tree.block(inside);
        const known = reference(link.tree, binding);
        const number = integer(link.tree, position);
        const test = binary(link.tree, operatorEqual, known, number);
        branch(link.tree, statements, test, body, position + 1 === count);
    }
    return link.tree.block(statements);
}

function storeUnion(link: mut<Link>, types: Closed, type: TypeId, at: Access, value: ExpressionId): Block {
    const count = types.program.types.alternativeCount(type);
    const bytes = armBytes(count);
    let statements = new IdList<Statement>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const arm = types.program.types.alternative(type, position);
        const last = position + 1 === count;
        const number = integer(link.tree, position);
        let inside = new IdList<Statement>();
        const mark = access(link.tree, at, unsigned(bytes), number);
        evaluate(link.tree, inside, mark);
        if (!types.layout.shapes.form(arm).same(formNull)) {
            const part = types.layout.shapes.tagged(type) ? member(link.tree, value, "value") : value;
            const write = storing(link, types.layout, arm, at.at(bytes), part);
            evaluate(link.tree, inside, write);
        }
        if (!last) inside.append(link.tree.addStatement(new Return(null)));
        const body = link.tree.block(inside);
        const test = active(link.tree, types.layout, type, value, arm);
        branch(link.tree, statements, test, body, last);
    }
    return link.tree.block(statements);
}

// A type without parts gets a function only if the whole value of a `Mutex` has this type.
function simply(link: mut<Link>, layout: Layout, type: TypeId, at: Access, value: ExpressionId | null): Block {
    let statements = new IdList<Statement>();
    if (value === null) {
        const result = loaded(link, layout, type, at);
        statements.append(link.tree.addStatement(new Return(result)));
    } else if (!layout.shapes.form(type).same(formNull)) {
        const write = storing(link, layout, type, at, value);
        evaluate(link.tree, statements, write);
    }
    return link.tree.block(statements);
}

export function writeLoad(link: mut<Link>, program: Program, layout: Layout, type: TypeId): void {
    const types = new Closed(program, layout);
    let inputs = new IdList<Binding>();
    inputs.append(link.tree.bindings.add(new Binding("view")));
    inputs.append(link.tree.bindings.add(new Binding("offset")));
    const at = new Access(inputs.at(0), inputs.at(1), 0);
    const shape = layout.shapes.at(type);
    let body: Block | null = null;
    if (is<ObjectShape>(shape)) body = loadClass(link, types, type, at);
    else if (is<ArrayShape>(shape)) body = loadArray(link, layout, shape, at);
    else if (is<UnionShape>(shape)) body = loadUnion(link, types, type, at);
    else body = simply(link, layout, type, at, null);
    const parameters = link.tree.bindings.run(inputs);
    const binding = link.load(type);
    link.item(new FunctionItem(binding, plainRoutine, new Routine(parameters, body)));
}

export function writeStore(link: mut<Link>, program: Program, layout: Layout, type: TypeId): void {
    const types = new Closed(program, layout);
    let inputs = new IdList<Binding>();
    inputs.append(link.tree.bindings.add(new Binding("view")));
    inputs.append(link.tree.bindings.add(new Binding("offset")));
    inputs.append(link.tree.bindings.add(new Binding("value")));
    const at = new Access(inputs.at(0), inputs.at(1), 0);
    const value = reference(link.tree, inputs.at(2));
    const shape = layout.shapes.at(type);
    let body: Block | null = null;
    if (is<ObjectShape>(shape)) body = storeClass(link, types, type, at, value);
    else if (is<ArrayShape>(shape)) body = storeArray(link, layout, shape, at, value);
    else if (is<UnionShape>(shape)) body = storeUnion(link, types, type, at, value);
    else body = simply(link, layout, type, at, value);
    const parameters = link.tree.bindings.run(inputs);
    const binding = link.store(type);
    link.item(new FunctionItem(binding, plainRoutine, new Routine(parameters, body)));
}
