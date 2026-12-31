import type { Field } from "@core/storage/layout";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import type { KernelLaunch } from "@program/rows/kernels";
import { type TypeId, ownedPassing, type PassingMode, readPassing } from "@types/rows/type-rows";
import { kindArray, kindUnion } from "@types/domains/domains";
import { loanForm } from "../../layout/loan.js";
import { absence, onlyArm } from "../../layout/union.js";
import { runtimeArmof } from "../../runtime/catalog.js";
import { intrinsicArray, intrinsicOptional } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual, operatorIsNot } from "../../tree/operator.js";
import { applied2 } from "../adapters/apply.js";
import { copiedArm, noArm, armOut } from "../values/arm.js";
import { fieldAt } from "../../layout/class.js";
import { Binding } from "../../tree/binding.js";
import { Choice, type Expression, Subscript } from "../../tree/expression.js";
import { copyBits, copyWritten, type Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Associated, CountName, type Type } from "../../tree/type.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke,
    invoke1,
    list,
    member,
    method2,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { deviceUnion } from "./variant.js";
import { nativeChoice, testChoice } from "../values/choice.js";
import { valueType } from "./typing.js";

function extent(link: Link, type: TypeId): uint32 {
    const size = link.program.types.size(link.program.types.extent(type));
    if (size === null) {
        throw new Error("A device array without a fixed extent");
    }
    return size;
}

function containerForm(link: mut<Link>, type: TypeId): Id<Type> | null {
    if (link.program.types.kind(type).same(kindArray)) {
        const element = link.program.types.argument(type, 0);
        const size = extent(link, type);
        if (size === 0) {
            return null;
        }
        const inside = deviceForm(link, element);
        if (inside.same(valueType(link, element))) {
            return null;
        }
        const count = link.plain(new CountName(size));
        return link.typeOf2(intrinsicArray, inside, count);
    }
    let changed = false;
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        if (absence(link.program, arm)) {
            continue;
        }
        const body = deviceForm(link, arm);
        if (!body.same(valueType(link, arm))) {
            changed = true;
        }
    }
    if (!changed) {
        return null;
    }
    const only = onlyArm(link.program, type);
    if (only === null) {
        return deviceUnion(link, type);
    }
    const body = deviceForm(link, only);
    return link.typeOf1(intrinsicOptional, body);
}

// Plain fields retain their usual types. Only a layout containing encoded state needs another struct.
export function deviceForm(link: mut<Link>, type: TypeId): Id<Type> {
    const known = link.gpu.forms.lookup(type.position, 0);
    if (known !== null) {
        return new Id<Type>(known);
    }
    const host = valueType(link, type);
    // Packed Plain classes must have exactly the host storage and stride.
    if (link.program.packed(type) !== null) {
        link.gpu.markPacked(host.position);
        return host;
    }
    const layout = link.program.classLayout(type);
    if (layout !== null && layout.form.encoded) {
        const form = link.plain(new Associated(host, "DeviceType"));
        link.gpu.forms.insert(type.position, 0, form.position);
        return form;
    }
    const kind = link.program.types.kind(type);
    if (kind.same(kindArray) || kind.same(kindUnion)) {
        const container = containerForm(link, type);
        if (container !== null) {
            link.gpu.forms.insert(type.position, 0, container.position);
        }
        const value = container ?? host;
        link.gpu.markPacked(value.position);
        return value;
    }
    const members = link.program.fieldsOf(type);
    if (members === null || (layout !== null && layout.form.external !== null)) {
        return host;
    }
    let fields = new IdList<StructField>();
    let changed = false;
    let packed = false;
    for (let i: uint32 = 0; i < members.count; i += 1) {
        const field: Field = fieldAt(link.program, type, i);
        const original = valueType(link, field.type);
        const device = deviceForm(link, field.type);
        if (!device.same(original)) {
            changed = true;
        }
        if (link.gpu.needsPacking(device.position)) {
            packed = true;
        }
        fields.append(link.tree.fields.add(new StructField(link.names.structs.field(type, field.name), device)));
    }
    if (!changed) {
        link.gpu.markPacked(host.position);
        return host;
    }
    const binding = link.tree.bindings.add(new Binding("DeviceValue"));
    const form = new StructForm(false, false, packed ? copyWritten : copyBits, null, null);
    const parts = link.tree.fields.run(fields);
    const methods = link.tree.methods.run(new IdList<Method>());
    link.item(new StructItem(binding, form, parts, methods, null));
    const result = link.plain(binding);
    if (packed) {
        link.gpu.markPacked(result.position);
    }
    link.gpu.forms.insert(type.position, 0, result.position);
    return result;
}

export class Projection implements ImplicitlyCopyable {
    readonly plan: ExpressionId;
    readonly capture: uint32;
    readonly path: uint32 | null;
    private readonly inherited: uint32;

    constructor(plan: ExpressionId, capture: uint32, path: uint32 | null, inherited: uint32) {
        this.plan = plan;
        this.capture = capture;
        this.path = path;
        this.inherited = inherited;
    }

    // Some accesses name the wrapper and others name the encoded field itself.
    part(link: Link, launch: KernelLaunch, index: uint32): Projection {
        const path = this.path;
        if (path === null) {
            return this;
        }
        const mode = this.mode(link, launch);
        return new Projection(this.plan, this.capture, launch.plan.part(path, index), mode);
    }

    mode(link: Link, launch: KernelLaunch): uint32 {
        const path = this.path;
        if (path === null) {
            return this.inherited;
        }
        let mode = this.inherited;
        for (let use = launch.plan.firstAccess(this.capture, path); use !== 0; use = launch.plan.nextAccess(use)) {
            const access = rowAt(launch.plan.accesses, use - 1);
            if (!launch.plan.enabled(link.current().answers, access.guard)) {
                continue;
            }
            if (access.role === "cells") {
                return 3;
            }
            mode = access.role === "read" ? 1 : 2;
        }
        return mode;
    }
}

function elements(
    link: mut<Link>,
    launch: KernelLaunch,
    at: Projection,
    type: TypeId,
    value: ExpressionId,
): ExpressionId {
    let items = new IdList<Expression>();
    const element = link.program.types.argument(type, 0);
    const size = extent(link, type);
    for (let i: uint32 = 0; i < size; i += 1) {
        const index = integer(link.tree, i);
        const part = link.tree.addExpression(new Subscript(value, index));
        const child = at.part(link, launch, i);
        items.append(encodeField(link, launch, child, new EncodedField(part, element, ownedPassing)));
    }
    return list(link.tree, items);
}

function alternative(link: mut<Link>, launch: KernelLaunch, at: Projection, spot: EncodedField): ExpressionId {
    const type = spot.type;
    const value = spot.value;
    const form = deviceForm(link, type);
    const make = typeValue(link.tree, form);
    const only = onlyArm(link.program, type);
    if (only !== null) {
        const none = link.tree.addExpression(absent);
        const test = binary(link.tree, operatorIsNot, value, none);
        const part = selected(link, spot, only);
        const child = at.part(link, launch, only.position);
        const item = encodeField(link, launch, child, part);
        const yes = invoke1(link.tree, make, item);
        const no = invoke1(link.tree, make, none);
        return link.tree.addExpression(new Choice(test, yes, no));
    }
    const tag = nativeChoice(link, type) ? null : member(link.tree, value, "tag");
    const empty = noArm(link);
    let result = invoke1(link.tree, make, empty);
    for (let i = link.program.types.memberCount(type); i > 0; i -= 1) {
        const arm = link.program.types.member(type, i - 1);
        if (absence(link.program, arm)) {
            continue;
        }
        const number = integer(link.tree, link.names.families.tag(link.program, type, arm));
        const test =
            tag === null ? testChoice(link, type, value, arm, false) : binary(link.tree, operatorEqual, tag, number);
        const part = selected(link, spot, arm);
        const child = at.part(link, launch, arm.position);
        const item = encodeField(link, launch, child, part);
        const body = deviceForm(link, arm);
        const pieces = applied2(link, runtimeArmof, body, item, number);
        const yes = invoke1(link.tree, make, pieces);
        result = link.tree.addExpression(new Choice(test, yes, result));
    }
    return result;
}

// Encode the leaves independently and rebuild the aggregate in field order.
class EncodedField implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly type: TypeId;
    readonly content: PassingMode;
    constructor(value: ExpressionId, type: TypeId, content: PassingMode) {
        this.value = value;
        this.type = type;
        this.content = content;
    }
}
function selected(link: mut<Link>, field: EncodedField, arm: TypeId): EncodedField {
    return new EncodedField(armOut(link, field.type, arm, field.value), arm, ownedPassing);
}
export function encode(link: mut<Link>, launch: KernelLaunch, at: Projection, value: ExpressionId): ExpressionId {
    const type = rowAt(launch.captures, at.capture).type;
    return encodeField(link, launch, at, new EncodedField(value, type, readPassing));
}
function encodeField(link: mut<Link>, launch: KernelLaunch, at: Projection, spot: EncodedField): ExpressionId {
    const type = spot.type;
    const value = spot.value;
    const form = link.gpu.forms.lookup(type.position, 0);
    if (form === null) {
        if (!spot.content.read() || !link.program.types.kind(type).same(kindUnion)) {
            return value;
        }
        const loan = loanForm(link.program, type, false);
        return copiedArm(link, type, loan, value);
    }
    const layout = link.program.classLayout(type);
    if (layout !== null && layout.form.encoded) {
        const access = at.mode(link, launch);
        const mode = integer(link.tree, access);
        return method2(link.tree, at.plan, "encode", value, mode);
    }
    const kind = link.program.types.kind(type);
    if (kind.same(kindArray)) {
        return elements(link, launch, at, type, value);
    }
    if (kind.same(kindUnion)) {
        return alternative(link, launch, at, spot);
    }
    const fields = link.program.fieldsOf(type);
    if (fields === null) {
        return value;
    }
    let inputs = new IdList<Expression>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field: Field = fieldAt(link.program, type, i);
        const part = member(link.tree, value, link.names.structs.field(type, field.name));
        const child = at.part(link, launch, i);
        inputs.append(encodeField(link, launch, child, new EncodedField(part, field.type, field.content)));
    }
    const make = typeValue(link.tree, new Id<Type>(form));
    return invoke(link.tree, make, inputs);
}
