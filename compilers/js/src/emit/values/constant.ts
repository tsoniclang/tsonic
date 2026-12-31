import { activeType } from "@program/types/type-contents";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import {
    AbsentConstant,
    AggregateConstant,
    CallableConstant,
    type Constant,
    type ConstantId,
    FilledConstant,
    ScalarConstant,
    StaticConstant,
    TextConstant,
} from "@core/storage/constant";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { domainFloat32, NumericDomain } from "@names/declarations/standard";
import type { NumericBits } from "@platform/bits";
import { widen16 } from "@types/domains/numbers";
import { floating, kindBoolean } from "@types/domains/domains";
import { OpenNumber } from "@types/builtins/open-numbers";
import type { TypeId } from "@types/rows/type-rows";
import type { Scalar } from "@types/domains/value";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { ArrayShape, ObjectShape, ListShape, UnionShape, wide, width } from "../../layout/model/shape.js";
import { runtimeChange } from "../../runtime/catalog.js";
import { type Expression, FieldValue } from "../../tree/expression.js";
import { FloatLiteral, IntegerLiteral, TruthLiteral } from "../../tree/literal.js";
import { ConstantItem } from "../../tree/module.js";
import type { Tree } from "../../tree/tree.js";
import { arrayOf, zeroArray } from "./array.js";
import { type ExpressionId, integer, list, nothing, object, reference, text } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { signed, wideLiteral } from "./number.js";
import { inUnion } from "./union.js";

const deepest: uint32 = 256;

function number(tree: mut<Tree>, domain: NumericDomain, pattern: NumericBits): ExpressionId {
    const high = pattern.word2;
    const low = pattern.word3;
    if (floating(domain) && width(domain) === 16) {
        const expanded = widen16(pattern, domain);
        return tree.addExpression(new FloatLiteral(0, expanded.word3, true));
    }
    if (floating(domain)) {
        return tree.addExpression(new FloatLiteral(high, low, domain.same(domainFloat32)));
    }
    if (wide(domain)) {
        return wideLiteral(tree, domain, pattern);
    }
    const bits = width(domain);
    let mask: uint32 = 0xffff_ffff;
    if (bits === 8) {
        mask = 0xff;
    } else if (bits === 16) {
        mask = 0xffff;
    }
    const value = low & mask;
    if (!signed(domain) || value <= mask >> 1) {
        return integer(tree, value);
    }
    return tree.addExpression(new IntegerLiteral(true, mask - value + 1));
}

export function scalar(tree: mut<Tree>, value: Scalar): ExpressionId {
    const subject = value.kind.domain();
    if (subject !== null) {
        return number(tree, subject, value.bits);
    }
    if (value.kind.same(kindBoolean)) {
        return tree.addExpression(new TruthLiteral(value.bits.word3 !== 0));
    }
    // A character or index uses the low word of the scalar.
    return integer(tree, value.bits.word3);
}

// The type of a constant that can have an object of its own.
function typeOf(constant: Constant): TypeId | null {
    if (is<AggregateConstant>(constant)) {
        return constant.type;
    }
    return is<FilledConstant>(constant) ? constant.type : null;
}

// Whether the constant is an object of its own.
function built(program: Program, layout: Layout, constant: Constant): boolean {
    if (is<FilledConstant>(constant)) {
        return true;
    }
    if (!is<AggregateConstant>(constant)) {
        return false;
    }
    if (!is<UnionShape>(layout.shapes.at(constant.type)) || layout.shapes.tagged(constant.type)) {
        return true;
    }
    return built(program, layout, program.value(program.at(constant.components, 0)));
}

// A constant where it is used. An object that never changes belongs to the module, any other one is built here.
export function constantValue(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): ExpressionId {
    const constant = program.value(id);
    const type = typeOf(constant);
    if (type !== null && layout.fixed.fixed(type) && built(program, layout, constant)) {
        const shared = link.value(id);
        return reference(link.tree, shared);
    }
    return newConstant(link, program, layout, id);
}

// A constant that is only read. All its uses can have one object.
export function readConstant(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): ExpressionId {
    const constant = program.value(id);
    const type = typeOf(constant);
    if (type !== null && built(program, layout, constant) && !layout.releasing.has(type)) {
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
    const constant = program.value(id);
    if (is<ScalarConstant>(constant)) {
        return scalar(link.tree, constant.value);
    }
    if (is<TextConstant>(constant)) {
        return text(link.tree, constant.value);
    }
    if (is<AbsentConstant>(constant)) {
        return nothing(link.tree);
    }
    if (is<CallableConstant>(constant)) {
        const target = constant.target;
        if (is<Id<InstanceKey>>(target) && program.kernels.deviceOnly(layout.selection.facts.bodies.instance(target))) {
            return integer(link.tree, 0);
        }
        const callee = is<Id<InstanceKey>>(target)
            ? link.instance(program, target)
            : link.external(program, target, false);
        return reference(link.tree, callee);
    }
    if (is<StaticConstant | OpenNumber>(constant)) {
        throw new Error("A body of an instance has a constant of a template");
    }
    if (depth < deepest) {
        if (is<FilledConstant>(constant)) {
            return filled(link, program, layout, constant, depth + 1);
        }
        if (!is<AggregateConstant>(constant)) {
            throw new Error("Expected a closed aggregate constant");
        }
        if (is<UnionShape>(layout.shapes.at(constant.type))) {
            const arm = activeType(program, constant.type, id);
            if (arm === null) {
                throw new Error("Expected a unique active constant arm");
            }
            const item = part(link, program, layout, program.at(constant.components, 0), depth + 1);
            return inUnion(link.tree, layout, constant.type, arm, item);
        }
        return aggregate(link, program, layout, constant, depth + 1);
    }
    link.refuse("Constant is nested too deep");
    return nothing(link.tree);
}

function filled(
    link: mut<Link>,
    program: Program,
    layout: Layout,
    constant: FilledConstant,
    depth: uint32,
): ExpressionId {
    const shape = layout.shapes.at(constant.type);
    if (!is<ArrayShape>(shape)) {
        throw new Error("Expected an array");
    }
    let positions = new IdList<Expression>();
    let values = new IdList<Expression>();
    for (let index: uint32 = 0; index < constant.changes.count; index += 1) {
        const change = program.component(program.at(constant.changes, index));
        positions.append(integer(link.tree, change.position));
        values.append(part(link, program, layout, change.value, depth));
    }
    const zeros = zeroArray(link.tree, layout.shapes, shape);
    if (positions.count() === 0) {
        return zeros;
    }
    let inputs = new IdList<Expression>();
    inputs.append(zeros);
    inputs.append(list(link.tree, positions));
    inputs.append(list(link.tree, values));
    return link.invoke(runtimeChange, inputs);
}

function aggregate(
    link: mut<Link>,
    program: Program,
    layout: Layout,
    constant: AggregateConstant,
    depth: uint32,
): ExpressionId {
    const shape = layout.shapes.at(constant.type);
    let parts = new IdList<Expression>();
    for (let position: uint32 = 0; position < constant.components.count; position += 1) {
        parts.append(part(link, program, layout, program.at(constant.components, position), depth));
    }
    if (is<ArrayShape | ListShape>(shape)) {
        return arrayOf(link, shape, parts);
    }
    if (!is<ObjectShape>(shape)) {
        throw new Error("Expected a constant with parts");
    }
    let fields = new IdList<FieldValue>();
    for (let position: uint32 = 0; position < parts.count(); position += 1) {
        const name = program.field(program.at(shape.fields, position)).name;
        fields.append(link.tree.fields.add(new FieldValue(name, parts.at(position))));
    }
    return object(link.tree, fields);
}

export function writeConstant(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): void {
    const binding = link.value(id);
    const value = newConstant(link, program, layout, id);
    link.item(new ConstantItem(binding, value));
}
