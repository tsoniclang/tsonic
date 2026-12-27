import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { AbsentConstant, AggregateConstant, CallableConstant, type Constant, type ConstantId, FilledConstant, PatternConstant,
    ScalarConstant, StaticConstant, TextConstant } from "@core/storage/constant";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { domainFloat32, NumericDomain } from "@names/declarations/standard";
import { NumericBits } from "@platform/bits";
import { widen16 } from "@types/domains/numbers";
import { floating, kindBoolean } from "@types/domains/domains";
import { OpenNumber } from "@types/builtins/open-numbers";
import type { TypeId } from "@types/rows/type-rows";
import type { Scalar } from "@types/domains/value";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { ArrayShape, ObjectShape, formString, ListShape, UnionShape, wide, width } from "../../layout/model/shape.js";
import { runtimeChange } from "../../runtime/catalog.js";
import { type Expression, FieldValue } from "../../tree/expression.js";
import { FloatLiteral, IntegerLiteral, TruthLiteral, WideLiteral } from "../../tree/literal.js";
import { ConstantItem } from "../../tree/module.js";
import type { Tree } from "../../tree/tree.js";
import { arrayOf, zeroArray } from "./array.js";
import { type ExpressionId, integer, list, nothing, object, reference, text } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { signed } from "./number.js";
import { inUnion } from "./union.js";

const deepest: uint32 = 256;

function number(tree: mut<Tree>, domain: NumericDomain, high: uint32, low: uint32): ExpressionId {
    if (floating(domain) && width(domain) === 16) {
        const expanded = widen16(new NumericBits(high, low), domain);
        return tree.expressions.add(new FloatLiteral(0, expanded.low, true));
    }
    if (floating(domain)) return tree.expressions.add(new FloatLiteral(high, low, domain.same(domainFloat32)));
    if (wide(domain)) return tree.expressions.add(new WideLiteral(high, low, signed(domain)));
    const bits = width(domain);
    let mask: uint32 = 0xffff_ffff;
    if (bits === 8) mask = 0xff;
    else if (bits === 16) mask = 0xffff;
    const value = low & mask;
    if (!signed(domain) || value <= (mask >> 1)) return integer(tree, value);
    return tree.expressions.add(new IntegerLiteral(true, (mask - value) + 1));
}

export function scalar(tree: mut<Tree>, value: Scalar): ExpressionId {
    const subject = value.kind.domain();
    if (subject !== null) return number(tree, subject, value.bits.high, value.bits.low);
    if (value.kind.same(kindBoolean)) return tree.expressions.add(new TruthLiteral(value.bits.low !== 0));
    // An index.
    return integer(tree, value.bits.low);
}

// The type of a constant that can have an object of its own.
function typeOf(constant: Constant): TypeId | null {
    if (is<AggregateConstant>(constant)) return constant.type;
    return is<FilledConstant>(constant) ? constant.type : null;
}

// Whether the constant is an object of its own.
function built(program: Program, layout: Layout, constant: Constant): boolean {
    if (is<FilledConstant>(constant)) return true;
    if (!is<AggregateConstant>(constant)) return false;
    if (!is<UnionShape>(layout.shapes.at(constant.type)) || layout.shapes.tagged(constant.type)) return true;
    return built(program, layout, program.rows.constants.at(program.rows.pool.at(constant.components, 0)));
}

// A constant where it is used. An object that never changes belongs to the module, any other one is built here.
export function constantValue(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): ExpressionId {
    const constant = program.rows.constants.at(id);
    const type = typeOf(constant);
    if (type !== null && layout.fixed.fixed(type) && built(program, layout, constant)) {
        const shared = link.value(id);
        return reference(link.tree, shared);
    }
    return newConstant(link, program, layout, id);
}

// The constant itself, for the declaration of it.
export function newConstant(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): ExpressionId {
    return part(link, program, layout, id, 0);
}

// A constant that is inside as many others.
function part(link: mut<Link>, program: Program, layout: Layout, id: ConstantId, depth: uint32): ExpressionId {
    const constant = program.rows.constants.at(id);
    if (is<ScalarConstant>(constant)) return scalar(link.tree, constant.value);
    if (is<TextConstant>(constant)) return text(link.tree, constant.value);
    if (is<AbsentConstant>(constant)) return nothing(link.tree);
    if (is<PatternConstant>(constant)) {
        const pattern = link.pattern(constant.value);
        return reference(link.tree, pattern);
    }
    if (is<CallableConstant>(constant)) {
        const target = constant.target;
        if (is<Id<InstanceKey>>(target) && program.kernels.deviceOnly(layout.bodies.instance(target))) return integer(link.tree, 0);
        const callee = is<Id<InstanceKey>>(target) ? link.instance(program, target) : link.external(program, target);
        return reference(link.tree, callee);
    }
    if (is<StaticConstant | OpenNumber>(constant)) throw new Error("A body of an instance has a constant of a template");
    if (depth < deepest) {
        if (is<FilledConstant>(constant)) return filled(link, program, layout, constant, depth + 1);
        return aggregate(link, program, layout, constant, depth + 1);
    }
    link.refuse("Constant is nested too deep");
    return nothing(link.tree);
}

function filled(link: mut<Link>, program: Program, layout: Layout, constant: FilledConstant, depth: uint32): ExpressionId {
    const shape = layout.shapes.at(constant.type);
    if (!is<ArrayShape>(shape)) throw new Error("Expected an array");
    let positions = new IdList<Expression>();
    let values = new IdList<Expression>();
    for (let index: uint32 = 0; index < constant.changes.count; index += 1) {
        const change = program.rows.changes.at(program.rows.pool.at(constant.changes, index));
        positions.append(integer(link.tree, change.position));
        values.append(part(link, program, layout, change.value, depth));
    }
    const zeros = zeroArray(link.tree, layout.shapes, shape);
    if (positions.count() === 0) return zeros;
    let inputs = new IdList<Expression>();
    inputs.append(zeros);
    inputs.append(list(link.tree, positions));
    inputs.append(list(link.tree, values));
    return link.invoke(runtimeChange, inputs);
}

function aggregate(link: mut<Link>, program: Program, layout: Layout, constant: AggregateConstant, depth: uint32): ExpressionId {
    const shape = layout.shapes.at(constant.type);
    let parts = new IdList<Expression>();
    for (let position: uint32 = 0; position < constant.components.count; position += 1) {
        parts.append(part(link, program, layout, program.rows.pool.at(constant.components, position), depth));
    }
    if (is<ArrayShape | ListShape>(shape)) return arrayOf(link, shape, parts);
    if (is<UnionShape>(shape)) {
        const arm = armOf(program, layout, constant);
        return inUnion(link.tree, layout, constant.type, arm, parts.at(0));
    }
    if (!is<ObjectShape>(shape)) throw new Error("Expected a constant with parts");
    let fields = new IdList<FieldValue>();
    for (let position: uint32 = 0; position < parts.count(); position += 1) {
        const name = program.rows.fields.at(program.rows.pool.at(shape.fields, position)).name;
        fields.append(link.tree.fields.add(new FieldValue(name, parts.at(position))));
    }
    return object(link.tree, fields);
}

// The arm of a union that a constant holds. A text is the only constant that does not name its type.
function armOf(program: Program, layout: Layout, union: AggregateConstant): TypeId {
    const value = program.rows.constants.at(program.rows.pool.at(union.components, 0));
    if (is<ScalarConstant>(value)) return value.type;
    if (is<AbsentConstant>(value)) return value.type;
    if (is<PatternConstant>(value)) return value.type;
    if (is<AggregateConstant>(value)) return value.type;
    if (is<FilledConstant>(value)) return value.type;
    if (is<CallableConstant>(value)) return value.type;
    if (is<StaticConstant | OpenNumber>(value)) throw new Error("A body of an instance has a constant of a template");
    for (let position: uint32 = 0; position < program.types.alternativeCount(union.type); position += 1) {
        const arm = program.types.alternative(union.type, position);
        if (layout.shapes.form(arm).same(formString)) return arm;
    }
    throw new Error("The union has no text");
}

export function writeConstant(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): void {
    const binding = link.value(id);
    const value = newConstant(link, program, layout, id);
    link.item(new ConstantItem(binding, value));
}
