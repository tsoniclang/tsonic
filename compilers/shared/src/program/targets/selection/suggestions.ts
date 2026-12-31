import { Id } from "../../../base/identity/id.js";
import {
    type ExpressionKind,
    type ArmValue,
    type ThroughLoan,
    Call,
    Cast,
    Compare,
    Construct,
    Element,
    Field,
    FunctionValue,
    Interpolate,
    Initializer,
    Prefix,
    Projection,
    Read,
    SharedField,
    Start,
    TypeTest,
    Wait,
} from "../../../core/bodies/expressions.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { Body } from "../../../core/bodies/body.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow } from "../../../core/operations/transfer.js";
import { Declare, Store } from "../../../core/bodies/statements.js";
import { scalarAt, sliceUnits, startsAt, unitLength } from "../../../platform/strings.js";
import { unitWidth } from "../../../platform/text.js";
import { appendScalar, appendText, createText, finishText } from "../../../platform/unicode.js";
import { ClassType, InterfaceType, type TypeId } from "../../../types/rows/type-rows.js";
import type { Child, Pause, OpenQuotation, OpenScalar } from "../../../core/bodies/links.js";
import { BindingRef, ExpressionRef, StatementRef } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { SlotTarget, type Target } from "../../../core/operations/call.js";
import { ListAction, listLen, MachineTarget, SliceAction, ErrorAction } from "../../../core/operations/machine.js";
import type { ExternalKey, InstanceKey } from "../../../core/storage/key.js";
import { InputSlot, CaptureSlot, isLoop, isResult, Slot, type SlotId } from "../../../core/storage/slot.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { kindArray, kindRecord, kindRefined, kindTask, lengthVaries, steps } from "../../../types/domains/domains.js";
import type { Program } from "../../rows/program.js";

function upper(c: uint32 | null): boolean {
    return c !== null && c >= 65 && c <= 90;
}

function lower(c: uint32 | null): boolean {
    return c !== null && c >= 97 && c <= 122;
}

function joined(left: string, right: string): string {
    let text = createText();
    appendText(text, left);
    appendText(text, right);
    return finishText(text);
}

// Keep an initial acronym together until the capital beginning the next word.
function lowerInitial(name: string): string {
    if (!upper(scalarAt(name, 0))) {
        return name;
    }
    let text = createText();
    let i: uint32 = 0;
    while (true) {
        const c = scalarAt(name, i);
        if (c === null || !upper(c) || (i > 0 && lower(scalarAt(name, i + 1)))) {
            break;
        }
        appendScalar(text, c + 32);
        i += 1;
    }
    appendText(text, sliceUnits(name, i, unitLength(name)) ?? "");
    return finishText(text);
}

function withoutVerb(name: string, prefix: string): string | null {
    if (!startsAt(name, 0, prefix)) {
        return null;
    }
    let offset = unitLength(prefix);
    const c = scalarAt(name, offset);
    if (c !== null && c === 95) {
        offset += 1;
    } else if (!upper(c)) {
        return null;
    }
    const rest = sliceUnits(name, offset, unitLength(name));
    return rest === null || rest === "" ? null : lowerInitial(rest);
}

function operationNoun(name: string): string | null {
    if (name === "next") {
        return "step";
    }
    if (name === "length" || name === "count" || name === "index" || name === "item" || name === "error") {
        return name;
    }
    return (
        withoutVerb(name, "get") ??
        withoutVerb(name, "read") ??
        withoutVerb(name, "create") ??
        withoutVerb(name, "to") ??
        withoutVerb(name, "is") ??
        withoutVerb(name, "Get") ??
        withoutVerb(name, "Read") ??
        withoutVerb(name, "Create") ??
        withoutVerb(name, "To") ??
        withoutVerb(name, "Is")
    );
}

function typeNoun(program: Program, type: TypeId): string | null {
    const kind = program.types.kind(type);
    if (kind.same(kindTask)) {
        return "task";
    }
    if (steps(kind) || kind.same(kindArray) || lengthVaries(kind)) {
        return "items";
    }
    const shape = program.types.at(type).shape;
    if (is<ClassType>(shape)) {
        return lowerInitial(program.rows.nameOfDeclaration(shape.declaration));
    }
    if (is<InterfaceType>(shape)) {
        return lowerInitial(program.rows.nameOfDeclaration(shape.declaration));
    }
    return null;
}

// Split only invented spellings. Author-written identifiers never pass here.
function splitWords(name: string): List<string> {
    let out = createList<string>();
    let at: uint32 = 0;
    let start: uint32 = 0;
    let previous: uint32 | null = null;
    while (true) {
        const c = scalarAt(name, at);
        if (c === null) {
            break;
        }
        const next = at + unitWidth(c);
        const separator = c === 95 || c === 45 || c === 32;
        const capital = upper(c) && (!upper(previous) || lower(scalarAt(name, next)));
        if (at > start && (separator || capital)) {
            appendRow(out, lowerInitial(sliceUnits(name, start, at) ?? name));
            start = at;
        }
        if (separator) {
            start = next;
        }
        previous = c;
        at = next;
    }
    if (at > start) {
        appendRow(out, lowerInitial(sliceUnits(name, start, at) ?? name));
    }
    if (rowCount(out) === 0) {
        appendRow(out, "value");
    }
    return move(out);
}

export class Suggestion implements ImplicitlyCopyable {
    readonly stem: string;
    readonly firstSuffix: uint32;
    private second: string | null;
    private third: string | null;
    private fourth: string | null;
    constructor(stem: string, firstSuffix: uint32) {
        this.stem = stem;
        this.firstSuffix = firstSuffix;
        this.second = null;
        this.third = null;
        this.fourth = null;
    }

    private add(this: mut<Suggestion>, value: string | null): void {
        if (
            value === null ||
            value === "" ||
            value === this.stem ||
            (this.second !== null && value === this.second) ||
            (this.third !== null && value === this.third)
        ) {
            return;
        }
        if (this.second === null) {
            this.second = value;
        } else if (this.third === null) {
            this.third = value;
        } else {
            this.fourth = value;
        }
    }

    static result(destination: string | null, noun: string | null, type: string | null, fallback: string): Suggestion {
        const exact = destination !== null && destination === "" ? null : destination;
        const useful = type !== null && type === "" ? null : type;
        let choices = new Suggestion(exact ?? noun ?? useful ?? fallback, exact === null ? 1 : 2);
        choices.add(noun);
        choices.add(useful);
        choices.add(fallback);
        return choices;
    }

    count(): uint32 {
        return this.second === null ? 1 : this.third === null ? 2 : this.fourth === null ? 3 : 4;
    }

    private at(position: uint32): string {
        const value =
            position === 0
                ? this.stem
                : position === 1
                  ? this.second
                  : position === 2
                    ? this.third
                    : position === 3
                      ? this.fourth
                      : null;
        if (value === null) {
            throw new Error("Missing name candidate");
        }
        return value;
    }

    authored(position: uint32): string | null {
        const value = this.at(position);
        return position === 0 && this.firstSuffix === 2 ? value : null;
    }

    words(position: uint32): List<string> {
        const name = this.authored(position);
        if (name === null) {
            return splitWords(this.at(position));
        }
        let out = createList<string>();
        appendRow(out, name);
        return move(out);
    }
}

function named(name: string | null, role: string): Suggestion {
    return name === null || name === "" ? new Suggestion(role, 1) : new Suggestion(name, 2);
}

function operationName(program: Program, code: Verified, call: Call<Child, Target>): string | null {
    const target = call.target;
    if (is<Id<InstanceKey>>(target)) {
        return program.instance(target).name;
    }
    if (is<Id<ExternalKey>>(target)) {
        return program.external(target).name;
    }
    if (is<SlotTarget>(target)) {
        const receiver = call.receiver ?? (rowCount(call.inputs) === 0 ? null : rowAt(call.inputs, 0));
        if (receiver !== null) {
            const type = rowAt(code.body.structure().expressions, receiver.expression.position).type;
            const layout = program.interfaceLayout(type);
            if (layout !== null && target.position < layout.requirements.count) {
                return program.requirement(program.at(layout.requirements, target.position)).name;
            }
        }
    }
    if (is<MachineTarget>(target)) {
        const op = target.operation;
        if (is<ListAction>(op)) {
            return listLen.same(op.action) ? "length" : "item";
        }
        if (is<SliceAction>(op)) {
            return "slice";
        }
        if (is<ErrorAction>(op)) {
            return "error";
        }
    }
    return null;
}

function fieldName(program: Program, type: TypeId, position: uint32): string | null {
    if (program.types.kind(type).same(kindRecord)) {
        return program.types.fieldName(type, position);
    }
    const fields = program.rows.fieldsOf(type);
    if (fields === null || position >= fields.count) {
        return null;
    }
    return program.field(program.at(fields, position)).name;
}

function placeName(program: Program, code: Verified, ref: ExpressionRef): string | null {
    const tree = code.body.structure();
    const row = rowAt(tree.expressions, ref.position);
    if (is<Read>(row.kind)) {
        const root = row.kind.root;
        return is<BindingRef>(root) ? rowAt(tree.bindings, root.position).name : program.constant(root).name;
    }
    if (is<Projection<Child>>(row.kind)) {
        const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = row.kind.part;
        if (is<SharedField>(part)) {
            return part.name;
        }
        if (is<Field>(part)) {
            const type = rowAt(tree.expressions, row.kind.base.expression.position).type;
            return fieldName(program, type, part.position);
        }
    }
    return null;
}

function parameter(call: Call<Child, Target>, program: Program, value: ExpressionRef): string | null {
    const target = call.target;
    if (!is<Id<InstanceKey>>(target)) {
        return null;
    }
    const instance = program.instance(target);
    const body: borrow<Body> = instance.code.body;
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        if (rowAt(call.inputs, i).expression.position !== value.position) {
            continue;
        }
        const index = instance.signature.receiver ? i + 1 : i;
        if (index < body.inputs.count) {
            const name = body.slot(body.at(body.inputs, index)).name;
            return name === null ? null : name.text;
        }
        break;
    }
    return null;
}

// Read the next authored destination from the verified occurrence graph.
// Casts and waits can stand between a producer and its consumer.
function destination(program: Program, code: Verified, points: PointUses, id: ExpressionRef): string | null {
    const tree = code.body.structure();
    let current = id;
    while (true) {
        const parent = points.parent(current);
        if (is<StatementRef>(parent)) {
            const statement = rowAt(tree.statements, parent.position);
            if (is<Declare<Child>>(statement.kind)) {
                return rowAt(tree.bindings, statement.kind.binding.position).name;
            }
            if (is<Store<Child>>(statement.kind) && statement.kind.value.expression.position === current.position) {
                return placeName(program, code, statement.kind.place.expression);
            }
            return null;
        }
        const row = rowAt(tree.expressions, parent.position);
        if (is<Call<Child, Target>>(row.kind)) {
            return parameter(row.kind, program, current);
        }
        if (is<Construct<Child>>(row.kind)) {
            for (let i: uint32 = 0; i < rowCount(row.kind.parts); i += 1) {
                const part = rowAt(row.kind.parts, i);
                if (is<Initializer<Child>>(part) && part.value.expression.position === current.position) {
                    return fieldName(program, row.type, part.position);
                }
            }
            return null;
        }
        if (
            is<Cast<Child>>(row.kind) ||
            is<Wait<Child, Pause>>(row.kind) ||
            (is<Prefix<Child>>(row.kind) && row.kind.result.expression.position === current.position)
        ) {
            current = parent;
        } else {
            return null;
        }
    }
}

function singular(name: string | null): string | null {
    if (name === null) {
        return null;
    }
    const end = unitLength(name);
    if (end > 3 && startsAt(name, end - 3, "ies")) {
        return joined(sliceUnits(name, 0, end - 3) ?? "", "y");
    }
    if (end > 1 && startsAt(name, end - 1, "s") && !startsAt(name, end - 2, "ss") && !startsAt(name, end - 2, "us")) {
        return sliceUnits(name, 0, end - 1);
    }
    return null;
}

// A transparent operation preserves the preferred spelling of its operand.
// Only walk toward children. The spellings must never establish value identity.
export function expressionName(program: Program, code: Verified, points: PointUses, id: ExpressionRef): Suggestion {
    const tree = code.body.structure();
    let at = id;
    while (true) {
        const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
            tree.expressions,
            at.position,
        ).kind;
        if (is<Cast<Child>>(op)) {
            at = op.value.expression;
        } else if (is<Prefix<Child>>(op)) {
            at = op.result.expression;
        } else if (is<Wait<Child, Pause>>(op)) {
            at = op.task.expression;
        } else if (is<Read>(op)) {
            const root = op.root;
            if (is<BindingRef>(root)) {
                return named(rowAt(tree.bindings, root.position).name, "value");
            }
            return named(program.constant(root).name, "constant");
        } else if (is<Projection<Child>>(op)) {
            const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = op.part;
            if (is<SharedField>(part) || is<Field>(part)) {
                return new Suggestion(placeName(program, code, at) ?? "field", 1);
            }
            if (is<Element<Child>>(part)) {
                const name = placeName(program, code, op.base.expression);
                const type = rowAt(tree.expressions, id.position).type;
                return Suggestion.result(
                    destination(program, code, points, id),
                    singular(name),
                    typeNoun(program, type),
                    "item",
                );
            }
            at = op.base.expression;
        } else if (is<Call<Child, Target>>(op)) {
            const callee = op.callee;
            const name =
                operationName(program, code, op) ??
                (callee === null ? null : placeName(program, code, callee.expression));
            const noun = name === null ? null : operationNoun(name);
            const type = rowAt(tree.expressions, id.position).type;
            const fallback = name === null || name === "" ? "result" : joined(lowerInitial(name), "Result");
            return Suggestion.result(destination(program, code, points, id), noun, typeNoun(program, type), fallback);
        } else if (is<FunctionValue<Child>>(op)) {
            const target = op.functionId;
            if (is<Id<InstanceKey>>(target)) {
                return named(program.instance(target).name, "callback");
            }
            if (is<Id<ExternalKey>>(target)) {
                return named(program.external(target).name, "callback");
            }
            return new Suggestion("callback", 1);
        } else if (is<TypeTest<Child>>(op) || is<Compare<Child>>(op)) {
            return new Suggestion("condition", 1);
        } else if (is<Interpolate<Child>>(op)) {
            return new Suggestion("text", 1);
        } else if (is<Start<Child>>(op)) {
            return new Suggestion("task", 1);
        } else if (is<Construct<Child>>(op)) {
            return new Suggestion("instance", 1);
        } else {
            return new Suggestion("value", 1);
        }
    }
}

// Argument borrows are installed at the call point. Match the selected
// slot to the exact operand instead of naming it after the call result.
function suppliedBy(code: Verified, points: PointUses, child: Child, slot: SlotId): boolean {
    const uses = points.takes(child.expression);
    for (let i: uint32 = 0; i < uses.count(); i += 1) {
        const subject = code.use(uses.at(i)).subject;
        if (is<Id<Slot>>(subject) && subject.same(slot)) {
            return true;
        }
    }
    return false;
}

export function bindingName(
    program: Program,
    code: Verified,
    points: PointUses,
    slot: SlotId,
    source: OperationId | BodyId,
): Suggestion {
    const home = code.body.slot(slot);
    if (isLoop(home)) {
        return new Suggestion(steps(program.types.kind(home.type)) ? "sequence" : "index", 1);
    }
    if (isResult(home)) {
        return new Suggestion("result", 1);
    }
    if (is<InputSlot>(home.role)) {
        if (is<Id<InstanceKey>>(source)) {
            const owner = program.instance(source).application.owner;
            if (owner !== null && program.types.kind(owner).same(kindRefined)) {
                return new Suggestion("value", 1);
            }
        }
        return new Suggestion("input", 1);
    }
    if (is<CaptureSlot>(home.role)) {
        return new Suggestion("capture", 1);
    }
    if (is<Id<OperationRow>>(source)) {
        const tree = code.body.structure();
        const node = tree.link(source).point.node;
        if (is<ExpressionRef>(node)) {
            const row = rowAt(tree.expressions, node.position);
            if (is<Call<Child, Target>>(row.kind) && is<Borrow>(code.body.row(source).operation)) {
                const receiver = row.kind.receiver;
                if (receiver !== null && suppliedBy(code, points, receiver, slot)) {
                    return expressionName(program, code, points, receiver.expression);
                }
                for (let i: uint32 = 0; i < rowCount(row.kind.inputs); i += 1) {
                    const child = rowAt(row.kind.inputs, i);
                    if (suppliedBy(code, points, child, slot)) {
                        return expressionName(program, code, points, child.expression);
                    }
                }
                return new Suggestion("input", 1);
            }
            return expressionName(program, code, points, node);
        }
    }
    return new Suggestion("value", 1);
}
