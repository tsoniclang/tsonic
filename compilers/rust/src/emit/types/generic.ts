import { Host } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import { Cloned, Address, Field, Invoke, Load, Truth, Variable as Local } from "../../tree/expression.js";
import { Literal } from "../../tree/literal.js";
import type { Expression } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { PairIndex } from "@base/identity/pair-index";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { ExpressionRef, type Point } from "@core/bodies/structure";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { sliceUnits } from "@platform/strings";
import type { Use } from "@program/targets/control/events";
import { kindArray, kindList, kindNominal, kindString, kindUnion } from "@types/domains/domains";
import { ClassType, Variable, type TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import { Type } from "../../tree/type.js";
import type { Routine } from "../../tree/routine.js";
import type { Source } from "../frame/source.js";
import { Forms, valueType } from "./typing.js";

function parameter(index: uint32): Type {
    const letter = sliceUnits("TUVWXYZABCDEFGHIJKLMNOPQRS", index, index + 1);
    return new Type(letter === null ? concat("T", decimal(index)) : letter, null, null, null);
}

function parameters(tree: mut<Tree>, offset: uint32, count: uint32, requirements: PairIndex | null): Run<Type> | null {
    if (count === 0) {
        return null;
    }
    let rows = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        let slot = parameter(offset + i);
        if (requirements !== null) {
            if (requirements.lookup(offset + i, 1) !== null) {
                slot.requirement = "Copy";
            } else if (requirements.lookup(offset + i, 2) !== null) {
                slot.requirement = "Clone";
            }
        }
        rows.append(tree.types.add(slot));
    }
    return tree.types.run(rows);
}

export function structParameters(tree: mut<Tree>, count: uint32): Run<Type> | null {
    return parameters(tree, 0, count, null);
}

// The method and its owner each have a position zero. Only their original
// declaration distinguishes these parameters when closed actuals coincide.
function indexOf(forms: Forms, owner: TypeId | null, shape: Variable): uint32 {
    if (owner === null) {
        return shape.position;
    }
    const nominal = forms.program.types.at(owner).shape;
    if (is<ClassType>(nominal) && shape.declaration.same(nominal.declaration)) {
        return shape.position;
    }
    return forms.program.types.argumentCount(owner) + shape.position;
}

function receiver(page: Source, id: InstanceId): TypeId | null {
    const owner = page.program.instance(id).application.owner;
    return owner !== null && page.layout.families.applied(owner) ? owner : null;
}

function argument(tree: mut<Tree>, forms: Forms, owner: TypeId | null, open: TypeId | null, id: TypeId): Type {
    if (open !== null) {
        const shape = forms.program.types.at(open).shape;
        if (is<Variable>(shape) && !shape.asked) {
            return parameter(indexOf(forms, owner, shape));
        }
        const kind = forms.program.types.kind(open);
        if (kind.same(kindList)) {
            const child = argument(
                tree,
                forms,
                owner,
                forms.program.types.argument(open, 0),
                forms.program.types.argument(id, 0),
            );
            return new Type("Vec", tree.types.add(child), null, null);
        }
        if (kind.same(kindNominal) && forms.layout.families.applied(id)) {
            const path = forms.layout.structs.path(id);
            tree.usage.name(path);
            let result = new Type(path, null, null, null);
            result.actuals = typeArguments(tree, forms, owner, open, id);
            return result;
        }
    }
    const value = valueType(tree, forms, id);
    if (value === null) {
        throw new Error("Missing Rust type argument");
    }
    return value;
}

function typeArguments(
    tree: mut<Tree>,
    forms: Forms,
    owner: TypeId | null,
    open: TypeId | null,
    id: TypeId,
): Run<Type> {
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.argumentCount(id); i += 1) {
        const origin = open === null ? null : forms.program.types.argument(open, i);
        const actual = argument(tree, forms, owner, origin, forms.program.types.argument(id, i));
        args.append(tree.types.add(actual));
    }
    return tree.types.run(args);
}

export function fieldStorage(tree: mut<Tree>, forms: Forms, owner: TypeId, index: uint32, storage: Type): Type {
    const fields = forms.program.fieldsOf(owner);
    if (fields === null || !forms.layout.families.applied(owner)) {
        return storage;
    }
    const field = forms.program.field(forms.program.at(fields, index));
    const open = field.declared;
    return open === null || !forms.program.types.at(open).open
        ? storage
        : argument(tree, forms, owner, open, field.type);
}

export function routineStorage(tree: mut<Tree>, page: Source, open: TypeId | null, id: TypeId, storage: Type): Type {
    const key = page.body.id;
    if (
        !is<Id<InstanceKey>>(key) ||
        !page.layout.families.generic(key) ||
        open === null ||
        !page.program.types.at(open).open
    ) {
        return storage;
    }
    const value = argument(tree, new Forms(page.program, page.layout), receiver(page, key), open, id);
    return storage.name === "&" || storage.name === "&mut"
        ? new Type(storage.name, tree.types.add(value), null, null)
        : value;
}

export function requireCopy(requirements: mut<PairIndex>, page: Source, use: Use): void {
    const key = page.body.id;
    if (!is<Id<InstanceKey>>(key) || !page.layout.families.generic(key)) {
        return;
    }
    const open = page.layout.families.source.expression(key, use.expression);
    if (open === null) {
        return;
    }
    const shape = page.program.types.at(open).shape;
    if (is<Variable>(shape) && !shape.asked) {
        const position = indexOf(new Forms(page.program, page.layout), receiver(page, key), shape);
        const plain = page.layout.bitwise(page.body.expression(use.expression).type);
        requirements.insert(position, plain ? 1 : 2, 1);
    }
}

export function bindRoutine(
    tree: mut<Tree>,
    requirements: mut<PairIndex>,
    page: Source,
    item: mut<Routine>,
    id: InstanceId,
): void {
    const owner = receiver(page, id);
    if (!page.layout.families.generic(id)) {
        if (owner !== null && item.item.owner !== null) {
            item.application = owner.position;
            item.ownerActuals = typeArguments(tree, new Forms(page.program, page.layout), null, null, owner);
        }
        return;
    }
    const result = page.body.signature.result;
    const open = page.layout.families.source.result(id);
    if (
        open !== null &&
        result.mode.read() &&
        !page.layout.pointer(result.type, result.mode) &&
        page.layout.bitwise(result.type)
    ) {
        const shape = page.program.types.at(open).shape;
        if (is<Variable>(shape) && !shape.asked) {
            const position = indexOf(new Forms(page.program, page.layout), owner, shape);
            requirements.insert(position, 1, 1);
        }
    }
    const offset: uint32 = owner === null ? 0 : page.program.types.argumentCount(owner);
    const count = page.program.instance(id).application.actuals.count;
    item.ownerParameters = parameters(tree, 0, offset, requirements);
    item.parameters = parameters(tree, offset, count, requirements);
}

// A typed place or scalar fixes its own type without the callee's help.
// Contextual constructors such as None and an empty Vec do not.
function determines(tree: Tree, id: Id<Expression>): boolean {
    const value = tree.expressionAt(id);
    if (is<Address>(value)) {
        return determines(tree, value.place);
    }
    if (is<Load>(value)) {
        return value.safe && determines(tree, value.pointer);
    }
    if (is<Field>(value)) {
        return value.storage === "direct";
    }
    return is<Literal | Truth | Local | Invoke>(value);
}

function constrains(forms: Forms, owner: TypeId | null, open: TypeId, closed: TypeId, slot: uint32): boolean {
    const shape = forms.program.types.at(open).shape;
    if (is<Variable>(shape)) {
        return !shape.asked && indexOf(forms, owner, shape) === slot;
    }
    const kind = forms.program.types.kind(open);
    if (!kind.same(kindList) && !(kind.same(kindNominal) && forms.layout.families.applied(closed))) {
        return false;
    }
    for (let i: uint32 = 0; i < forms.program.types.argumentCount(open); i += 1) {
        const child = forms.program.types.argument(open, i);
        if (constrains(forms, owner, child, forms.program.types.argument(closed, i), slot)) {
            return true;
        }
    }
    return false;
}

function inferred(tree: Tree, page: Source, id: InstanceId, inputs: Run<Expression>, forOwner: boolean): boolean {
    const body = page.layout.selection.body(id.position, new Host());
    const offset: uint32 = body.signature.receiver === null ? 0 : 1;
    const size = rowCount(body.signature.parameters);
    if (size + offset !== inputs.count) {
        return false;
    }
    const owner = receiver(page, id);
    const ownerCount: uint32 = owner === null ? 0 : page.program.types.argumentCount(owner);
    const start: uint32 = forOwner ? 0 : ownerCount;
    const count = forOwner ? ownerCount : page.program.instance(id).application.actuals.count;
    const forms = new Forms(page.program, page.layout);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        let found = false;
        for (let i: uint32 = 0; i < size; i += 1) {
            const parameter = body.binding(rowAt(body.signature.parameters, i));
            const open = parameter.declared;
            if (
                open !== null &&
                constrains(forms, owner, open, parameter.type, start + slot) &&
                determines(tree, tree.expressions.item(inputs, offset + i))
            ) {
                found = true;
                break;
            }
        }
        if (!found) {
            return false;
        }
    }
    return true;
}

export function ownerTypes(
    tree: mut<Tree>,
    page: Source,
    point: Point,
    id: InstanceId,
    inputs: Run<Expression>,
): Run<Type> | null {
    const type = receiver(page, id);
    if (type === null || (page.layout.families.generic(id) && inferred(tree, page, id, inputs, true))) {
        return null;
    }
    const key = page.body.id;
    const node = point.node;
    const shared = is<Id<InstanceKey>>(key) && page.layout.families.generic(key);
    const open =
        shared && is<Id<InstanceKey>>(key) && is<ExpressionRef>(node)
            ? page.layout.families.source.call(key, node)
            : null;
    const owner = shared && is<Id<InstanceKey>>(key) ? receiver(page, key) : null;
    return typeArguments(tree, new Forms(page.program, page.layout), owner, open === null ? null : open.owner, type);
}

export function callTypes(
    tree: mut<Tree>,
    page: Source,
    point: Point,
    id: InstanceId,
    inputs: Run<Expression>,
): Run<Type> | null {
    if (!page.layout.families.generic(id)) {
        return null;
    }
    const actuals = page.program.instance(id).application.actuals;
    if (actuals.count === 0 || inferred(tree, page, id, inputs, false)) {
        return null;
    }
    const key = page.body.id;
    const node = point.node;
    const shared = is<Id<InstanceKey>>(key) && page.layout.families.generic(key);
    const open =
        shared && is<Id<InstanceKey>>(key) && is<ExpressionRef>(node)
            ? page.layout.families.source.call(key, node)
            : null;
    const owner = shared && is<Id<InstanceKey>>(key) ? receiver(page, key) : null;
    const forms = new Forms(page.program, page.layout);
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        const origin = open === null ? null : page.program.types.argument(open.actuals, i);
        const type = argument(tree, forms, owner, origin, page.program.at(actuals, i));
        args.append(tree.types.add(type));
    }
    return tree.types.run(args);
}

export function cloneValue(page: Source, type: TypeId, value: Id<Expression>): Cloned {
    const key = page.body.id;
    if (is<Id<InstanceKey>>(key) && page.layout.families.generic(key)) {
        return new Cloned(value, false);
    }
    const kind = page.program.types.storageKind(type);
    if (kind.same(kindNominal)) {
        const record = page.program.classLayout(type);
        return new Cloned(
            value,
            page.program.types.carrier(type) === null && (record === null || record.form.external === null),
        );
    }
    return new Cloned(
        value,
        kind.same(kindString) || kind.same(kindUnion) || kind.same(kindList) || kind.same(kindArray),
    );
}
