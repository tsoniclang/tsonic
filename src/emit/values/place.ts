import { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import type { Constant } from "@core/storage/constant";
import { SharedStep, ArmStep, EntryStep, PayloadStep, ElementStep, FieldStep, type PlaceId, TargetStep } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindArray, kindList, kindSlice } from "@types/domains/domains";
import { pointer } from "../../layout/loan.js";
import { armPath, nullable, onlyArm, tagged } from "../../layout/union.js";
import { Forms } from "../types/typing.js";
import { projections } from "./arm.js";
import { ownedPassing, type PassingMode, type TypeId } from "@types/rows/type-rows";
import { Global, Common, Method, Address, Builtin, Extract, Tag, Element, Payload, Field, type Expression, Load, Variable } from "../../tree/expression.js";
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

export function place(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, access: Access): Id<Expression> | null {
    const path = code.body.rows.places.at(access.id);
    const root = path.root;
    let value: Id<Expression>;
    let type: TypeId;
    let content: PassingMode = ownedPassing;
    if (is<Id<Slot>>(root)) {
        const slot = code.body.rows.slots.at(root);
        value = tree.expressions.add(new Variable(frame.name(root)));
        if (frame.building(root) || tree.bindings.at(frame.name(root)).manual) value = tree.expressions.add(new Load(value));
        type = slot.type;
        content = slot.content;
    } else {
        if (access.write) return null;
        type = program.rows.moduleConstants.at(root).type;
        value = tree.expressions.add(new Global(root.position));
    }
    let erased = false;
    for (let i: uint32 = 0; i < path.steps.count; i += 1) {
        const step = code.body.rows.steps.at(code.body.rows.pool.at(path.steps, i));
        if (is<TargetStep>(step)) {
            erased = access.view && i + 1 === path.steps.count && content.read();
            if (pointer(program, type, content)) value = tree.expressions.add(new Load(value));
        } else if (is<PayloadStep>(step)) {
            const address = tree.expressions.add(new Method(value, access.write ? "payload_mut" : "payload"));
            value = tree.expressions.add(new Load(address));
        } else if (is<ArmStep>(step)) {
            const arm = onlyArm(program, type);
            if (tagged(program, type)) {
                const tag = new Tag(armPath(type, step.type), nullable(program, type));
                value = tree.expressions.add(new Extract(value, tag, access.write, false, frame.layout.boxes.has(step.type)));
            } else {
                if (arm === null || !arm.same(step.type)) return null;
                value = tree.expressions.add(new Payload(value, access.write, frame.layout.boxes.has(step.type)));
            }
        } else if (is<SharedStep>(step)) {
            const fields = projections(tree, new Forms(program, frame.layout), code, type, step);
            if (fields === null) return null;
            value = tree.expressions.add(new Common(value, fields, access.write));
        } else if (is<FieldStep>(step)) {
            const fields = program.rows.fieldsOf(type);
            if (fields === null) return null;
            content = program.rows.fields.at(program.rows.pool.at(fields, step.position)).content;
            value = tree.expressions.add(new Field(value, step.position));
        } else if (is<EntryStep>(step)) {
            const selected = entry(tree, frame, step, value, access.write);
            if (selected === null) return null;
            value = selected;
        } else if (is<ElementStep>(step) && (program.types.kind(type).same(kindList) || program.types.kind(type).same(kindArray) || program.types.kind(type).same(kindSlice))) {
            const index = step.index;
            const at = is<Id<Constant>>(index) ? constant(tree, program, index) : tree.expressions.add(new Variable(frame.name(index)));
            if (at === null) return null;
            value = tree.expressions.add(new Element(value, at, access.write));
        } else return null;
        type = step.type;
    }
    // A read loan targets the object. Owners and mutable loans store a box.
    if (access.view && !erased) return tree.expressions.add(new Load(value));
    return value;
}

function entry(tree: mut<Tree>, frame: Frame, step: EntryStep, value: Id<Expression>, write: boolean): Id<Expression> | null {
    if (step.key && write) return null;
    let args = new IdList<Expression>();
    args.append(tree.expressions.add(new Address(value, write, true)));
    args.append(tree.expressions.add(new Variable(frame.name(step.entry))));
    const item = write ? "tsonic_runtime::map::value_mut" : "tsonic_runtime::map::value";
    const name = step.key ? "tsonic_runtime::map::key" : item;
    const run = tree.expressions.run(args);
    const pointerToEntry = tree.expressions.add(new Builtin(name, run, false));
    return tree.expressions.add(new Load(pointerToEntry));
}
