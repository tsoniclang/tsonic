import type { TypeNames } from "../../types/public-names.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { choiceSource } from "./sources.js";
import { Id } from "../../../base/identity/id.js";
import {
    type ExpressionKind,
    ArmValue,
    ThroughLoan,
    Call,
    Cast,
    Compare,
    Coalesce,
    Conditional,
    Negate,
    Scalar,
    ShortCircuit,
    Fill,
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
import { Declare, Store, Traversal, Update } from "../../../core/bodies/statements.js";
import { scalarAt, sliceUnits, startsAt, unitLength } from "../../../platform/strings.js";
import { unitWidth } from "../../../platform/text.js";
import { appendScalar, appendText, createText, finishText } from "../../../platform/unicode.js";
import { ClassType, InterfaceType, type TypeId } from "../../../types/rows/type-rows.js";
import type { Child, Pause, OpenQuotation, OpenScalar } from "../../../core/bodies/links.js";
import { BindingRef, ExpressionRef, StatementRef, type Point } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { Call as Invoke, SlotTarget, type Target } from "../../../core/operations/call.js";
import { ListAction, listLen, MachineTarget, SliceAction, ErrorAction } from "../../../core/operations/machine.js";
import type { ExternalKey, InstanceKey } from "../../../core/storage/key.js";
import { InputSlot, CaptureSlot, isLoop, isResult, type Slot, type SlotId } from "../../../core/storage/slot.js";
import {
    type owned,
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import {
    kindAbsence,
    kindArray,
    kindRecord,
    kindRefined,
    kindTask,
    kindUnion,
    lengthVaries,
    steps,
} from "../../../types/domains/domains.js";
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

function presentArm(program: Program, type: TypeId): TypeId | null {
    if (!program.types.kind(type).same(kindUnion) || program.types.partCount(type) !== 2) {
        return null;
    }
    const a = program.types.part(type, 0);
    const b = program.types.part(type, 1);
    if (program.types.kind(a).same(kindAbsence)) {
        return b;
    }
    return program.types.kind(b).same(kindAbsence) ? a : null;
}

function typeNoun(program: Program, source: TypeId): string | null {
    const type = presentArm(program, source) ?? source;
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
    constructor(stem: owned<string>, firstSuffix: uint32) {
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

function qualified(owner: string | null, noun: string): string | null {
    if (owner === null || owner === "" || owner === "this" || owner === noun) {
        return null;
    }
    const first = lowerInitial(owner);
    const c = scalarAt(noun, 0);
    if (c === null || first === lowerInitial(noun)) {
        return null;
    }
    if (!lower(c)) {
        return joined(first, noun);
    }
    let text = createText();
    appendText(text, first);
    appendScalar(text, c - 32);
    appendText(text, sliceUnits(noun, 1, unitLength(noun)) ?? "");
    return finishText(text);
}

// A native writer may need storage without a dedicated selected expression.
// Only the reason for such storage is chosen there. The word is shared.
export class ValueRole implements ImplicitlyCopyable {
    private readonly word: string;

    private readonly prefix: string | null;

    constructor(word: string, prefix: string | null) {
        this.word = word;
        this.prefix = prefix;
    }

    names(subject: Suggestion | null): Suggestion {
        if (subject === null || subject.stem === "this") {
            return new Suggestion(this.word, 1);
        }
        const prefix = this.prefix;
        const related = prefix === null ? qualified(subject.stem, this.word) : qualified(prefix, subject.stem);
        return Suggestion.result(null, related, null, this.word);
    }
}

export const valueRole = new ValueRole("value", null);
export const resultRole = new ValueRole("result", null);
export const argumentRole = new ValueRole("argument", null);
export const receiverRole = new ValueRole("receiver", null);
export const savedReceiverRole = new ValueRole("savedReceiver", "saved");
export const captureRole = new ValueRole("capture", null);
export const capturedReceiverRole = new ValueRole("capturedReceiver", "captured");
export const environmentRole = new ValueRole("environment", null);
export const callbackRole = new ValueRole("callback", null);
export const groupRole = new ValueRole("group", null);
export const indexRole = new ValueRole("index", null);
export const sequenceRole = new ValueRole("sequence", null);
export const conditionRole = new ValueRole("condition", null);
export const branchRole = new ValueRole("branch", null);
export const previousRole = new ValueRole("previous", "previous");
export const nextRole = new ValueRole("next", "next");
export const fieldRole = new ValueRole("field", null);
export const errorRole = new ValueRole("error", null);
export const liveRole = new ValueRole("live", null);

function named(name: string | null, role: string): Suggestion {
    return name === null || name === "" ? new Suggestion(role, 1) : new Suggestion(name, 2);
}

function operationName(program: Program, code: Verified, call: Call<Child, Target>): string | null {
    const target = call.target;
    if (code.body.rows.joined !== null && (is<Id<InstanceKey>>(target) || is<Id<ExternalKey>>(target))) {
        return null;
    }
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

function subjectNames(name: string | null): Suggestion | null {
    return name === null || name === "" ? null : new Suggestion(name, 2);
}

export function armNames(
    program: Program,
    names: TypeNames,
    union: TypeId,
    arm: TypeId,
    subject: Suggestion | null,
): Suggestion {
    const present = presentArm(program, union);
    const selected = names.plainType(arm);
    const noun = selected === "" ? null : lowerInitial(selected);
    if (present !== null && arm.same(present) && subject !== null) {
        const exact = subject.authored(0);
        return Suggestion.result(
            exact,
            exact === null ? subject.stem : noun,
            qualified("present", subject.stem),
            noun ?? "item",
        );
    }
    const kind = noun ?? "item";
    return Suggestion.result(null, noun, subject === null ? null : qualified(subject.stem, kind), kind);
}

function selectedField(owner: string | null, field: string | null, target: string | null): Suggestion {
    if (field === null) {
        return fieldRole.names(subjectNames(owner));
    }
    return Suggestion.result(null, field, qualified(owner, field), target ?? field);
}

export function fieldNames(program: Program, owner: TypeId, position: uint32, subject: Suggestion | null): Suggestion {
    const name = subject === null ? typeNoun(program, owner) : subject.stem;
    return selectedField(name, fieldName(program, owner, position), null);
}

// Only move towards the root of a place. Do not descend into a call or a
// computed selector to find its owner's spelling.
function bindingName(code: Verified, ref: BindingRef): string | null {
    const local = rowAt(code.body.structure().bindings, ref.position);
    const name = code.body.slot(local.slot).name;
    return name === null ? null : name.text;
}

function placeName(program: Program, code: Verified, ref: ExpressionRef): string | null {
    const tree = code.body.structure();
    let current = ref;
    while (true) {
        const row = rowAt(tree.expressions, current.position);
        if (is<Read>(row.kind)) {
            const root = row.kind.root;
            return is<BindingRef>(root) ? bindingName(code, root) : program.constant(root).name;
        }
        if (is<Cast<Child>>(row.kind)) {
            current = row.kind.value.expression;
            continue;
        }
        if (!is<Projection<Child>>(row.kind)) {
            return null;
        }
        const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = row.kind.part;
        if (is<SharedField>(part)) {
            return part.name;
        }
        current = row.kind.base.expression;
        const owner = rowAt(tree.expressions, current.position).type;
        if (is<Field>(part)) {
            return fieldName(program, owner, part.position);
        }
        if (is<Element<Child>>(part)) {
            return typeNoun(program, row.type);
        }
        if (is<ArmValue>(part) && presentArm(program, owner) === null) {
            return typeNoun(program, part.type);
        }
    }
}

function parameter(call: Call<Child, Target>, program: Program, value: ExpressionRef): string | null {
    const target = call.target;
    if (!is<Id<InstanceKey>>(target) && !is<Id<ExternalKey>>(target)) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        if (rowAt(call.inputs, i).expression.position !== value.position) {
            continue;
        }
        if (is<Id<ExternalKey>>(target)) {
            const external = program.external(target);
            return external.parameterName(external.signature.receiver ? i + 1 : i);
        }
        const instance = program.instance(target);
        const body: borrow<Body> = instance.code.body;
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
                return bindingName(code, statement.kind.binding);
            }
            if (is<Store<Child>>(statement.kind) && statement.kind.value.expression.position === current.position) {
                return placeName(program, code, statement.kind.place.expression);
            }
            return null;
        }
        const row = rowAt(tree.expressions, parent.position);
        if (is<Call<Child, Target>>(row.kind)) {
            return code.body.rows.joined === null ? parameter(row.kind, program, current) : null;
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
            is<Coalesce<Child>>(row.kind) ||
            (is<Conditional<Child>>(row.kind) && row.kind.test.expression.position !== current.position) ||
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
    if (
        end > 4 &&
        (startsAt(name, end - 4, "sses") ||
            startsAt(name, end - 4, "ches") ||
            startsAt(name, end - 4, "shes") ||
            startsAt(name, end - 3, "xes"))
    ) {
        return sliceUnits(name, 0, end - 2);
    }
    if (end > 1 && startsAt(name, end - 1, "s") && !startsAt(name, end - 2, "ss") && !startsAt(name, end - 2, "us")) {
        return sliceUnits(name, 0, end - 1);
    }
    return null;
}

export function elementNames(
    program: Program,
    type: TypeId,
    collection: Suggestion | null,
    destination: string | null,
): Suggestion {
    const item = collection === null ? null : singular(collection.stem);
    return Suggestion.result(destination, item, typeNoun(program, type), "item");
}

function arithmetic(op: Scalar<Child>): string {
    const operator = op.operation.operator.label;
    if (operator === "Add") {
        return "sum";
    }
    if (operator === "Subtract") {
        return "difference";
    }
    if (operator === "Multiply") {
        return "product";
    }
    if (operator === "Divide") {
        return "quotient";
    }
    return operator === "Remainder" ? "remainder" : "result";
}

function callNames(
    program: Program,
    code: Verified,
    op: Call<Child, Target>,
    type: TypeId,
    target: string | null,
): Suggestion {
    const callee = op.callee;
    const name =
        operationName(program, code, op) ?? (callee === null ? null : placeName(program, code, callee.expression));
    const noun = name === null ? null : operationNoun(name);
    const receiver = op.receiver;
    const owner = receiver === null ? null : placeName(program, code, receiver.expression);
    const result = typeNoun(program, type);
    const fallback = name === null || name === "" ? "result" : joined(lowerInitial(name), "Result");
    const role = qualified(owner, noun ?? result ?? fallback);
    return Suggestion.result(target, noun, result, role ?? fallback);
}

// A read keeps its declared spelling. A writer that must retain another
// local can use the consumer's role without guessing from a binding number.
function reading(program: Program, code: Verified, points: PointUses, id: ExpressionRef, op: Read): Suggestion {
    const tree = code.body.structure();
    const root = op.root;
    const local = is<BindingRef>(root);
    const name = is<BindingRef>(root) ? bindingName(code, root) : program.constant(root).name;
    const parent = points.parent(id);
    let role: string | null = null;
    if (is<ExpressionRef>(parent)) {
        const row = rowAt(tree.expressions, parent.position);
        if (is<Call<Child, Target>>(row.kind)) {
            const receiver = row.kind.receiver;
            if (receiver !== null && receiver.expression.position === id.position) {
                role = savedReceiverRole.names(subjectNames(name)).stem;
            }
        } else if (is<FunctionValue<Child>>(row.kind)) {
            role = captureRole.names(subjectNames(name)).stem;
        } else if (
            is<Projection<Child>>(row.kind) &&
            is<Element<Child>>(row.kind.part) &&
            row.kind.part.selector.expression.position === id.position
        ) {
            const collection = placeName(program, code, row.kind.base.expression);
            role = indexRole.names(subjectNames(singular(collection) ?? collection)).stem;
        }
    } else {
        const statement = rowAt(tree.statements, parent.position);
        if (is<Update<Child>>(statement.kind) && statement.kind.place.expression.position === id.position) {
            role = previousRole.names(subjectNames(name)).stem;
        } else if (is<Store<Child>>(statement.kind) && statement.kind.previous !== null) {
            const place = placeName(program, code, statement.kind.place.expression);
            const purpose = statement.kind.place.expression.position === id.position ? previousRole : nextRole;
            role = purpose.names(subjectNames(place)).stem;
        }
    }
    const target = destination(program, code, points, id);
    const type = rowAt(tree.expressions, id.position).type;
    const word = name ?? typeNoun(program, type) ?? (local ? "value" : "constant");
    return Suggestion.result(name, target, role, word);
}

// Only walk toward children. Spelling cannot establish identity or lifetime.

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

export class BodyNames {
    private choices: PairIndex;
    private readonly program: borrow<Program, program>;
    private readonly names: borrow<TypeNames, names>;
    private readonly code: borrow<Verified, code>;

    constructor(program: Program, names: TypeNames, code: Verified) {
        this.choices = new PairIndex();
        this.program = program;
        this.names = names;
        this.code = code;
    }

    // Neither arm is a unique producer. Name the shared temporary for
    // the complete expression that supplies the destination.
    choice(this: mut<BodyNames>, points: PointUses, id: ExpressionRef): void {
        const source = choiceSource(this.code, points, id);
        if (source !== null) {
            this.choices.insert(0, source.slot.position, id.position);
        }
    }

    private projection(op: Projection<Child>, type: TypeId, target: string | null): Suggestion {
        const program: borrow<Program> = this.program;
        const code: borrow<Verified> = this.code;
        const base = op.base.expression;
        const owner = rowAt(code.body.structure().expressions, base.position).type;
        const subject = placeName(program, code, base);
        const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = op.part;
        if (is<Element<Child>>(part)) {
            return elementNames(program, type, subjectNames(subject), target);
        }
        if (is<ArmValue>(part)) {
            return armNames(program, this.names, owner, part.type, subjectNames(subject));
        }
        if (is<Field>(part) || is<SharedField>(part)) {
            const field = is<Field>(part) ? fieldName(program, owner, part.position) : part.name;
            return selectedField(subject ?? typeNoun(program, owner), field, target);
        }
        throw new Error("Expected a named projection");
    }

    expression(points: PointUses, id: ExpressionRef): Suggestion {
        const program: borrow<Program> = this.program;
        const code: borrow<Verified> = this.code;
        const tree = code.body.structure();
        const type = rowAt(tree.expressions, id.position).type;
        let at = id;
        while (true) {
            const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
                tree.expressions,
                at.position,
            ).kind;
            if (is<Cast<Child>>(op)) {
                at = op.value.expression;
                continue;
            }
            if (is<Prefix<Child>>(op)) {
                at = op.result.expression;
                continue;
            }
            if (is<Wait<Child, Pause>>(op)) {
                at = op.task.expression;
                continue;
            }
            if (is<Projection<Child>>(op) && is<ThroughLoan>(op.part)) {
                at = op.base.expression;
                continue;
            }
            if (is<Read>(op)) {
                return reading(program, code, points, id, op);
            }
            const target = destination(program, code, points, id);
            if (is<Projection<Child>>(op)) {
                return this.projection(op, type, target);
            }
            if (is<Call<Child, Target>>(op)) {
                return callNames(program, code, op, type, target);
            }
            if (is<FunctionValue<Child>>(op)) {
                if (code.body.rows.joined !== null) {
                    return callbackRole.names(subjectNames(target));
                }
                const functionId = op.functionId;
                if (is<Id<InstanceKey>>(functionId)) {
                    return named(program.instance(functionId).name, "callback");
                }
                if (is<Id<ExternalKey>>(functionId)) {
                    return named(program.external(functionId).name, "callback");
                }
                return callbackRole.names(subjectNames(target));
            }
            if (
                is<TypeTest<Child>>(op) ||
                is<Compare<Child>>(op) ||
                is<Negate<Child>>(op) ||
                is<ShortCircuit<Child>>(op)
            ) {
                return Suggestion.result(target, null, null, "condition");
            }
            if (is<Interpolate<Child>>(op)) {
                return Suggestion.result(target, null, null, "text");
            }
            if (is<Start<Child>>(op)) {
                return Suggestion.result(target, null, null, "task");
            }
            if (is<Construct<Child>>(op) || is<Fill>(op)) {
                return Suggestion.result(target, typeNoun(program, type), null, "instance");
            }
            if (is<Conditional<Child>>(op) || is<Coalesce<Child>>(op)) {
                const subject = is<Conditional<Child>>(op) ? op.test.expression : op.left.expression;
                const noun = qualified(placeName(program, code, subject), "result");
                return Suggestion.result(target, noun, typeNoun(program, type), "result");
            }
            if (is<Scalar<Child>>(op)) {
                const noun = arithmetic(op);
                const left = placeName(program, code, op.left.expression);
                return Suggestion.result(target, noun, qualified(left, noun), noun);
            }
            return Suggestion.result(target, typeNoun(program, type), null, "value");
        }
    }

    binding(points: PointUses, slot: SlotId, source: OperationId | BodyId): Suggestion {
        const program: borrow<Program> = this.program;
        const code: borrow<Verified> = this.code;
        const home = code.body.slot(slot);
        if (isLoop(home)) {
            const role = steps(program.types.kind(home.type)) ? sequenceRole : indexRole;
            if (is<Id<OperationRow>>(source)) {
                const tree = code.body.structure();
                const site = tree.link(source).point.node;
                if (is<StatementRef>(site)) {
                    const loop = rowAt(tree.statements, site.position);
                    if (is<Traversal<Child, Pause, Point>>(loop.kind)) {
                        const list = placeName(program, code, loop.kind.source.expression);
                        return role.names(subjectNames(singular(list) ?? list));
                    }
                }
            }
            return role.names(null);
        }
        if (isResult(home)) {
            return resultRole.names(subjectNames(typeNoun(program, home.type)));
        }
        const input = home.role;
        if (is<InputSlot>(input)) {
            if (is<Id<InstanceKey>>(source)) {
                const owner = program.instance(source).application.owner;
                if (owner !== null && program.types.kind(owner).same(kindRefined)) {
                    return new Suggestion("value", 1);
                }
            }
            if (input.position === 0 && is<Id<InstanceKey>>(source) && program.instance(source).signature.receiver) {
                return receiverRole.names(subjectNames(typeNoun(program, home.type)));
            }
            return Suggestion.result(null, typeNoun(program, home.type), null, "input");
        }
        if (is<CaptureSlot>(input)) {
            return captureRole.names(subjectNames(typeNoun(program, home.type)));
        }
        if (is<Id<OperationRow>>(source)) {
            const tree = code.body.structure();
            const node = tree.link(source).point.node;
            if (is<StatementRef>(node)) {
                const statement = rowAt(tree.statements, node.position);
                if (is<Update<Child>>(statement.kind)) {
                    const saved = statement.kind.saved;
                    if (saved !== null && rowAt(tree.bindings, saved.position).slot.same(slot)) {
                        return previousRole.names(
                            subjectNames(placeName(program, code, statement.kind.place.expression)),
                        );
                    }
                }
                if (is<Store<Child>>(statement.kind)) {
                    const previous = statement.kind.previous;
                    if (previous !== null && rowAt(tree.bindings, previous.saved.position).slot.same(slot)) {
                        return previousRole.names(
                            subjectNames(placeName(program, code, statement.kind.place.expression)),
                        );
                    }
                    return this.expression(points, statement.kind.value.expression);
                }
            } else {
                const row = rowAt(tree.expressions, node.position);
                const maker = code.body.row(source).operation;
                if (is<Invoke>(maker) && is<MachineTarget>(maker.target)) {
                    const op = maker.target.operation;
                    if (
                        is<ListAction>(op) &&
                        listLen.same(op.action) &&
                        (is<Projection<Child>>(row.kind) ||
                            (is<Call<Child, Target>>(row.kind) &&
                                tree.link(source).point.phase < row.kind.invoke.phase))
                    ) {
                        return Suggestion.result(null, "count", "length", "size");
                    }
                }
                if (is<Call<Child, Target>>(row.kind) && is<Borrow>(maker)) {
                    const receiver = row.kind.receiver;
                    if (receiver !== null && suppliedBy(code, points, receiver, slot)) {
                        const subject = this.expression(points, receiver.expression);
                        return savedReceiverRole.names(subject);
                    }
                    for (let i: uint32 = 0; i < rowCount(row.kind.inputs); i += 1) {
                        const child = rowAt(row.kind.inputs, i);
                        if (suppliedBy(code, points, child, slot)) {
                            return this.expression(points, child.expression);
                        }
                    }
                    return new Suggestion("input", 1);
                }
                return this.expression(points, node);
            }
        }
        const choice = this.choices.lookup(0, slot.position);
        if (choice !== null) {
            return this.expression(points, new ExpressionRef(code.body.structure().owner, choice));
        }
        return Suggestion.result(null, typeNoun(program, home.type), null, "value");
    }
}
