import type { Layout } from "../../layout/layout.js";
import { nullable } from "../../layout/union.js";
import { optionalPayload } from "@program/types/type-contents";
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
import { Variable, InterfaceType, type TypeId } from "@types/rows/type-rows";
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

// Only an actual call to the explicit end trait requires a bound. Native
// destruction is available at every Rust type and imposes no requirement.
function endBound(layout: Layout, type: TypeId, ordered: boolean): string | null {
    if (!layout.ends(type) || (!ordered && layout.nativeEnd(type))) {
        return null;
    }
    const name = layout.releasing.throws(type) ? "tsonic_runtime::TryRelease" : "tsonic_runtime::Release";
    const executor = layout.releaseExecutor(type);
    return executor === null ? name : concat(name, concat("With<", concat(executor, ">")));
}

export function releaseParameters(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    const count = forms.layout.families.arity(forms.program, owner);
    let slots = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        let slot = parameter(i);
        const ordered = forms.layout.families.orderedStorage(forms.program, owner, i);
        if (ordered || forms.program.types.kind(owner).same(kindUnion)) {
            const argument = forms.layout.families.argument(forms.program, owner, owner, i);
            slot.requirement = endBound(forms.layout, argument, ordered);
        }
        slots.append(tree.types.add(slot));
    }
    return count === 0 ? null : tree.types.run(slots);
}

function endOfParameter(page: Source, id: InstanceId, position: uint32): string | null {
    const app = page.program.instance(id).application;
    const owner = app.owner;
    const width: uint32 = owner === null ? 0 : page.program.types.argumentCount(owner);
    const type =
        owner !== null && position < width
            ? page.program.types.argument(owner, position)
            : page.program.at(app.actuals, position - width);
    return endBound(page.layout, type, false);
}

function bounds(tree: mut<Tree>, page: Source, position: uint32): Run<Type> | null {
    const id = page.body.id;
    if (!is<Id<InstanceKey>>(id)) {
        return null;
    }
    let rows = new IdList<Type>();
    const forms = new Forms(page.program, page.layout);
    for (let i: uint32 = 0; i < rowCount(page.layout.families.bounds.clauses); i += 1) {
        const bound = rowAt(page.layout.families.bounds.clauses, i);
        if (!bound.routine.same(id) || position !== bound.slot) {
            continue;
        }
        const witness = rowAt(page.layout.families.bounds.witnesses, bound.witness);
        const head = page.program.types.at(witness.requirement.contract).shape;
        if (!is<InterfaceType>(head)) {
            throw new Error("Missing interface of Rust bound");
        }
        const name = rowAt(page.layout.structs.contracts, bound.witness);
        const path = concat("crate::tsonic_types::", name);
        tree.usage.name(path);
        let type = new Type(path, null, null, null);
        if (head.actuals.count !== 0) {
            let args = new IdList<Type>();
            for (let j: uint32 = 0; j < head.actuals.count; j += 1) {
                const term = rowAt(page.layout.families.bounds.arguments, bound.first + j);
                const slot = term.slot;
                const item = slot === null ? argument(tree, forms, null, null, term.type) : parameter(slot);
                args.append(tree.types.add(item));
            }
            type.actuals = tree.types.run(args);
        }
        rows.append(tree.types.add(type));
    }
    return rows.count() === 0 ? null : tree.types.run(rows);
}

function parameters(
    tree: mut<Tree>,
    offset: uint32,
    count: uint32,
    requirements: PairIndex | null,
    page: Source | null,
): Run<Type> | null {
    if (count === 0) {
        return null;
    }
    let rows = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        if (page !== null) {
            const key = page.body.id;
            if (!is<Id<InstanceKey>>(key) || !page.layout.families.varying(key, offset + i)) {
                continue;
            }
        }
        let slot = parameter(offset + i);
        if (page !== null) {
            slot.bounds = bounds(tree, page, offset + i);
        }
        if (requirements !== null) {
            if (requirements.lookup(offset + i, 1) !== null) {
                slot.requirement = "Copy";
            } else if (requirements.lookup(offset + i, 2) !== null) {
                slot.requirement = "Clone";
            }
        }
        if (page !== null) {
            const key = page.body.id;
            if (is<Id<InstanceKey>>(key)) {
                const release = endOfParameter(page, key, offset + i);
                if (release !== null) {
                    const prior = slot.requirement;
                    slot.requirement = prior === null ? release : concat(prior, concat(" + ", release));
                }
            }
        }
        rows.append(tree.types.add(slot));
    }
    return rows.count() === 0 ? null : tree.types.run(rows);
}

export function structParameters(tree: mut<Tree>, count: uint32): Run<Type> | null {
    return parameters(tree, 0, count, null, null);
}

function ownerCount(page: Source, id: InstanceId): uint32 {
    const owner = page.program.instance(id).application.owner;
    return owner === null ? 0 : page.program.types.argumentCount(owner);
}

function receiver(page: Source, id: InstanceId): TypeId | null {
    const owner = page.program.instance(id).application.owner;
    return owner !== null && page.layout.families.applied(owner) ? owner : null;
}

function parameterSlot(forms: Forms, scope: InstanceId | TypeId | null, shape: Variable, open: TypeId): uint32 | null {
    if (scope === null) {
        return shape.position;
    }
    if (is<Id<InstanceKey>>(scope)) {
        return forms.layout.families.binder(forms.program, scope, shape);
    }
    if (forms.program.types.kind(scope).same(kindUnion)) {
        const family = forms.layout.families.source.unionBindings(scope);
        if (family !== null) {
            for (let i: uint32 = 0; i < rowCount(family.parameters); i += 1) {
                const slot = family.argument(family.source, i);
                if (slot !== null && slot.same(open)) {
                    return i;
                }
            }
        }
        throw new Error("Missing parameter of Rust enum");
    }
    const contract = forms.program.types.at(scope).shape;
    if (is<InterfaceType>(contract)) {
        if (shape.declaration.same(contract.declaration)) {
            return shape.position;
        }
        for (let i: uint32 = 0; i < contract.actuals.count; i += 1) {
            if (open.same(forms.program.types.argument(contract.actuals, i))) {
                return i;
            }
        }
    }
    throw new Error("Missing parameter of Rust contract");
}

export function contractType(tree: mut<Tree>, forms: Forms, contract: TypeId, open: TypeId, closed: TypeId): Type {
    return argument(tree, forms, contract, open, closed);
}

function argument(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | null,
    open: TypeId | null,
    id: TypeId,
): Type {
    if (open !== null) {
        const shape = forms.program.types.at(open).shape;
        if (is<Variable>(shape) && !shape.asked) {
            const slot = parameterSlot(forms, scope, shape, open);
            if (slot !== null) {
                return parameter(slot);
            }
        }
        const kind = forms.program.types.kind(open);
        const present = optionalPayload(forms.program, open);
        const closed = optionalPayload(forms.program, id);
        if (present !== null && closed !== null) {
            const child = argument(tree, forms, scope, present, closed);
            return new Type("Option", tree.types.add(child), null, null);
        }
        if (kind.same(kindList)) {
            const child = argument(
                tree,
                forms,
                scope,
                forms.program.types.argument(open, 0),
                forms.program.types.argument(id, 0),
            );
            return new Type("Vec", tree.types.add(child), null, null);
        }
        if (kind.same(kindUnion) && forms.layout.families.applied(id)) {
            const path = forms.layout.structs.unions.path(forms.program, id, false);
            tree.usage.name(path);
            let choice = new Type(path, null, null, null);
            choice.actuals = typeArguments(tree, forms, scope, open, id);
            choice.lifetimes = forms.layout.lifetime(id) ? 1 : 0;
            return nullable(forms.program, id) ? new Type("Option", tree.types.add(choice), null, null) : choice;
        }
        if (kind.same(kindNominal) && forms.layout.families.applied(id)) {
            const path = forms.layout.structs.path(id);
            tree.usage.name(path);
            let result = new Type(path, null, null, null);
            result.lifetimes = forms.layout.lifetimeCount(id);
            result.actuals = typeArguments(tree, forms, scope, open, id);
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
    scope: InstanceId | TypeId | null,
    open: TypeId | null,
    id: TypeId,
): Run<Type> {
    let args = new IdList<Type>();
    const count = forms.layout.families.arity(forms.program, id);
    for (let i: uint32 = 0; i < count; i += 1) {
        const origin = open === null ? null : forms.layout.families.argument(forms.program, id, open, i);
        const actual = argument(tree, forms, scope, origin, forms.layout.families.argument(forms.program, id, id, i));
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
    if (open === null || !forms.program.types.at(open).open) {
        return storage;
    }
    const value = argument(tree, forms, null, open, field.type);
    if (field.content.owned()) {
        return value;
    }
    let reference = new Type(storage.name, tree.types.add(value), null, null);
    reference.letter = storage.letter;
    reference.permanent = storage.permanent;
    return reference;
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
    const value = argument(tree, new Forms(page.program, page.layout), key, open, id);
    return wrapped(tree, storage, value);
}

export function wrapped(tree: mut<Tree>, storage: Type, value: Type): Type {
    const source = storage.inner;
    const child = value.inner;
    if (storage.name === "Option" && value.name === "Option" && source !== null && child !== null) {
        const inner = tree.types.at(source);
        if (inner.name === "&" || inner.name === "&mut") {
            const address = new Type(inner.name, child, null, null);
            return new Type("Option", tree.types.add(address), null, null);
        }
        const present = tree.types.at(child);
        if (inner.actuals !== null && present.actuals !== null) {
            const applied = wrapped(tree, inner, present);
            return new Type("Option", tree.types.add(applied), null, null);
        }
    }
    if (storage.actuals !== null && value.actuals !== null) {
        let applied = storage;
        applied.actuals = value.actuals;
        return applied;
    }
    return storage.name === "&" || storage.name === "&mut"
        ? new Type(storage.name, tree.types.add(value), null, null)
        : value;
}

export function variantStorage(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, storage: Type): Type {
    if (!forms.layout.families.applied(union)) {
        return storage;
    }
    const family = forms.layout.families.source.unionBindings(union);
    const member = family === null ? null : forms.layout.families.source.arm(family.source, arm);
    if (member === null || !forms.program.types.open(member)) {
        return storage;
    }
    const value = argument(tree, forms, union, member, arm);
    return wrapped(tree, storage, value);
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
        const position = page.layout.families.binder(page.program, key, shape);
        if (position === null) {
            return;
        }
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
            const position = page.layout.families.binder(page.program, id, shape);
            if (position !== null) {
                requirements.insert(position, 1, 1);
            }
        }
    }
    const offset = ownerCount(page, id);
    const count = page.program.instance(id).application.actuals.count;
    item.parameters = parameters(tree, offset, count, requirements, page);
    if (owner === null) {
        return;
    }
    const retained = parameters(tree, 0, offset, requirements, page);
    item.ownerParameters = retained;
    if (retained === null || retained.count !== offset) {
        let args = new IdList<Type>();
        const forms = new Forms(page.program, page.layout);
        for (let i: uint32 = 0; i < offset; i += 1) {
            const actual = page.layout.families.varying(id, i)
                ? parameter(i)
                : argument(tree, forms, null, null, page.program.types.argument(owner, i));
            args.append(tree.types.add(actual));
        }
        item.application = owner.position;
        item.ownerActuals = tree.types.run(args);
    }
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

function constrains(forms: Forms, id: InstanceId, open: TypeId, closed: TypeId, slot: uint32): boolean {
    const shape = forms.program.types.at(open).shape;
    if (is<Variable>(shape)) {
        const position = forms.layout.families.binder(forms.program, id, shape);
        return position !== null && position === slot;
    }
    const kind = forms.program.types.kind(open);
    const payload = optionalPayload(forms.program, open);
    if (payload !== null) {
        const value = optionalPayload(forms.program, closed);
        return value !== null && constrains(forms, id, payload, value, slot);
    }
    if (
        !kind.same(kindList) &&
        !((kind.same(kindNominal) || kind.same(kindUnion)) && forms.layout.families.applied(closed))
    ) {
        return false;
    }
    const count = forms.layout.families.arity(forms.program, closed);
    for (let i: uint32 = 0; i < count; i += 1) {
        const child = forms.layout.families.argument(forms.program, closed, open, i);
        const actual = forms.layout.families.argument(forms.program, closed, closed, i);
        if (constrains(forms, id, child, actual, slot)) {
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
    const width = ownerCount(page, id);
    const start: uint32 = forOwner ? 0 : width;
    const count = forOwner ? width : page.program.instance(id).application.actuals.count;
    const forms = new Forms(page.program, page.layout);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (!page.layout.families.varying(id, start + slot)) {
            if (forOwner) {
                return false;
            }
            continue;
        }
        let found = false;
        for (let i: uint32 = 0; i < size; i += 1) {
            const parameter = body.binding(rowAt(body.signature.parameters, i));
            const open = parameter.declared;
            if (
                open !== null &&
                constrains(forms, id, open, parameter.type, start + slot) &&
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
    const scope = shared && is<Id<InstanceKey>>(key) ? key : null;
    return typeArguments(tree, new Forms(page.program, page.layout), scope, open === null ? null : open.owner, type);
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
    const scope = shared && is<Id<InstanceKey>>(key) ? key : null;
    const forms = new Forms(page.program, page.layout);
    let args = new IdList<Type>();
    const offset = ownerCount(page, id);
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        if (!page.layout.families.varying(id, offset + i)) {
            continue;
        }
        const origin = open === null ? null : page.program.types.argument(open.actuals, i);
        const type = argument(tree, forms, scope, origin, page.program.at(actuals, i));
        args.append(tree.types.add(type));
    }
    return args.count() === 0 ? null : tree.types.run(args);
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
