import { readEntry } from "../operations/map.js";
import { fieldWidth } from "./number.js";
import { Bound, below } from "@core/operations/compute";
import type { OperationRow } from "@core/operations/operation";
import { placeText } from "../frame/link.js";
import type { Binding } from "../../tree/binding.js";
import { fieldPath } from "../../layout/packed.js";
import { nativeField } from "../../layout/class.js";
import { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import type { Constant } from "@core/storage/constant";
import {
    stepType,
    SharedStep,
    ArmStep,
    EntryStep,
    PayloadStep,
    ElementStep,
    FieldStep,
    type PlaceId,
    TargetStep,
} from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindArray, kindInterface, kindUnion } from "@types/domains/domains";
import { readPath } from "../../layout/view.js";
import { concat } from "../../platform/format.js";
import { pointer } from "../../layout/loan.js";
import { Forms } from "../types/typing.js";
import { ArmSource, common, selectArm } from "./arm.js";
import { ownedPassing, type PassingMode, type TypeId } from "@types/rows/type-rows";
import {
    Adapt,
    Lent,
    Global,
    Method,
    Address,
    Builtin,
    Element,
    Field,
    type Expression,
    Load,
    Variable,
} from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { constant } from "./constant.js";

// Whether an element needs its writable address is a property of the operation.
export class Access implements ImplicitlyCopyable {
    readonly id: PlaceId;
    readonly write: boolean;

    readonly view: boolean;

    constructor(id: PlaceId, write: boolean, view: boolean) {
        this.view = view;
        this.id = id;
        this.write = write;
    }
}

function baseValue(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    access: Access,
): Id<Expression> | null {
    const path = code.body.place(access.id);
    const root = path.root;
    if (is<Id<Slot>>(root)) {
        const through = path.steps.count > 0 && is<TargetStep>(code.body.step(code.body.at(path.steps, 0)));
        const value = tree.place(frame.name(root), access.write && !through, false);
        return frame.building(root) || tree.bindings.at(frame.name(root)).manual ? tree.dereference(value) : value;
    }
    if (access.write) {
        return null;
    }
    const type = program.constant(root).type;
    return tree.expressions.add(
        new Global(root.position, false, frame.layout.lazyConstants.at(root.position) !== 0, frame.layout.fixed(type)),
    );
}

export function place(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    access: Access,
): Id<Expression> | null {
    const path = code.body.place(access.id);
    const root = path.root;
    const initial = baseValue(tree, frame, program, code, access);
    if (initial === null) {
        return null;
    }
    let value = initial;
    let type = is<Id<Slot>>(root) ? code.body.slot(root).type : program.constant(root).type;
    let content: PassingMode = is<Id<Slot>>(root) ? code.body.slot(root).content : ownedPassing;
    let erased = false;
    let packed = false;
    for (let i: uint32 = 0; i < path.steps.count; i += 1) {
        const step = code.body.step(code.body.at(path.steps, i));
        if (is<TargetStep>(step)) {
            packed = false;
            erased = access.view && i + 1 === path.steps.count && content.read();
            const whole = i === 0 && is<Id<Slot>>(root) && frame.uses.whole(root.position);
            if (whole) {
                value = tree.dereference(value);
            } else if (content.read() && program.types.kind(type).same(kindUnion)) {
                value = tree.expressions.add(new Lent(value));
            } else if (pointer(program, type, content, frame.layout)) {
                value = tree.dereference(value);
            }
        } else if (is<PayloadStep>(step)) {
            const address = tree.expressions.add(new Method(value, access.write ? "payload_mut" : "payload"));
            value = tree.expressions.add(new Load(address, true));
        } else if (is<ArmStep>(step)) {
            const owner = new ArmSource(type, value, is<Lent>(tree.expressions.at(value)), access.write);
            const arm =
                i === 0 && tree.activeArm !== null
                    ? tree.activeArm
                    : selectArm(tree, new Forms(program, frame.layout), owner, step.type);
            if (arm === null) {
                return null;
            }
            value = arm;
            erased = owner.loan && program.types.kind(step.type).same(kindInterface);
        } else if (is<SharedStep>(step)) {
            const owner = new ArmSource(type, value, is<Lent>(tree.expressions.at(value)), access.write);
            const selected = common(tree, new Forms(program, frame.layout), code, owner, step);
            if (selected === null) {
                return null;
            }
            value = selected;
        } else if (is<FieldStep>(step)) {
            if (program.packed(type) !== null) {
                packed = true;
            }
            const fields = program.fieldsOf(type);
            if (fields === null) {
                return null;
            }
            content = program.field(program.at(fields, step.position)).content;
            const local = i === 0 && frame.assembled && is<Id<Slot>>(root) && frame.building(root);
            if (local) {
                value = tree.place(frame.field(step.position), access.write, true);
            } else {
                value = member(tree, new Forms(program, frame.layout), value, type, step.position);
            }
        } else if (is<EntryStep>(step)) {
            const selected = entry(tree, frame, step, value, access.write);
            if (selected === null) {
                return null;
            }
            value = selected;
        } else if (is<ElementStep>(step)) {
            const premise = packed ? null : acknowledged(program, code, step, frame.test);
            const index = elementIndex(frame, step, program.types.kind(type).same(kindArray), packed);
            const selected = element(
                tree,
                new Forms(program, frame.layout),
                new Address(value, access.write, false),
                index,
                premise,
            );
            if (selected === null) {
                return null;
            }
            value = selected;
        } else {
            return null;
        }
        if (!is<FieldStep>(step)) {
            content = ownedPassing;
        }
        type = stepType(step);
    }
    return access.view && !erased ? unbox(tree, frame, type, value) : value;
}

function member(tree: mut<Tree>, forms: Forms, value: Id<Expression>, type: TypeId, position: uint32): Id<Expression> {
    const link = nativeField(forms.program, forms.layout.fields, type, position);
    const name =
        link === null ? fieldPath(forms.program, forms.layout.fields, type, position) : concat("r#", link.native);
    const field = tree.expressions.add(new Field(value, name));
    if (link === null || link.storage === "direct") {
        return field;
    }
    if (link.storage === "usize" || link.storage === "isize") {
        return fieldWidth(tree, field, link.storage === "isize", false);
    }
    return tree.expressions.add(new Adapt(field, link.storage));
}

function unbox(tree: mut<Tree>, frame: Frame, type: TypeId, value: Id<Expression>): Id<Expression> {
    const object = tree.expressions.add(new Load(value, true));
    if (!frame.layout.sliced(type)) {
        return object;
    }
    let args = new IdList<Expression>();
    args.append(tree.expressions.add(new Address(object, false, false)));
    const inputs = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(concat(readPath(type), "::Object"), inputs, false));
}

function entry(
    tree: mut<Tree>,
    frame: Frame,
    step: EntryStep,
    value: Id<Expression>,
    write: boolean,
): Id<Expression> | null {
    if (step.key && write) {
        return null;
    }
    const index = tree.expressions.add(new Variable(frame.name(step.entry)));
    if (!write) {
        const selected = readEntry(tree, value, index, step.key);
        return tree.expressions.add(new Load(selected, true));
    }
    let args = new IdList<Expression>();
    args.append(tree.expressions.add(new Address(value, true, false)));
    args.append(index);
    const run = tree.expressions.run(args);
    const selected = tree.verified(new Builtin("tsonic_runtime::map::value_mut", run, false));
    return tree.expressions.add(new Load(selected, false));
}

class Subscript implements ImplicitlyCopyable {
    readonly packed: boolean;
    readonly index: Id<Binding> | Id<Constant>;
    readonly fixed: boolean;
    constructor(index: Id<Binding> | Id<Constant>, fixed: boolean, packed: boolean) {
        this.packed = packed;
        this.index = index;
        this.fixed = fixed;
    }
}

function elementIndex(frame: Frame, step: ElementStep, fixed: boolean, packed: boolean): Subscript {
    const index = step.index;
    if (is<Id<Constant>>(index)) {
        return new Subscript(index, fixed && step.bound === null, packed);
    }
    return new Subscript(frame.name(index), false, packed);
}

function acknowledged(program: Program, code: Verified, step: ElementStep, test: boolean): string | null {
    const position = step.bound;
    if (position === null || test) {
        return null;
    }
    const operation = code.body.row(new Id<OperationRow>(position));
    const bound = operation.operation;
    if (!is<Bound>(bound) || !bound.comparison.same(below) || !bound.fails || !bound.acknowledged) {
        return null;
    }
    return placeText(program, operation.origin);
}

function element(
    tree: mut<Tree>,
    forms: Forms,
    owner: Address,
    selected: Subscript,
    premise: string | null,
): Id<Expression> | null {
    const index = selected.index;
    if (is<Id<Binding>>(index)) {
        const current = tree.element(index);
        if (current !== null) {
            const reference = tree.read(current);
            return tree.dereference(reference);
        }
    }
    const at = is<Id<Constant>>(index) ? constant(tree, forms, index) : tree.read(index);
    if (at === null) {
        return null;
    }
    let access = new Element(owner.place, at, owner.mutable, premise, selected.fixed);
    access.packed = selected.packed;
    return tree.expressions.add(access);
}
