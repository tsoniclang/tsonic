import {
    type ArmAction,
    BorrowBlockArm,
    CloneArm,
    OwnTextArm,
    ReadArm,
    ReboxArm,
    SameArm,
    OwnTextOption,
    ViewTextOption,
    CopyOption,
    TextSlice,
} from "../../tree/choices.js";
import type { InstanceKey } from "@core/storage/key";
import { cloneValue } from "../types/generic.js";
import { localMode } from "../frame/bindings.js";
import { Evaluate, Hold } from "../../tree/statement.js";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import {
    Call,
    Cast,
    Conditional,
    Element,
    Literal,
    Projection,
    Read,
    type TypeTest,
    Coalesce,
    ThroughLoan,
    Wait,
} from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import { Declared, type PublishedExpression, type Invocation, type Target } from "@program/targets/control/bodies";
import { MoveValue, type Suspension, type Use } from "@program/targets/control/events";
import { type TypeId, type TypeRow, readPassing } from "@types/rows/type-rows";
import { type Source, sourceSignature, directRoutine } from "../frame/source.js";
import type { Program } from "@program/rows/program";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { rowAt, rowCount } from "@platform/list";
import { joinedArm, joinedRead, joinedTest } from "../types/joins.js";
import { optionalPayload } from "@program/types/type-contents";
import { arrowPath, supplierTag } from "../../selection/names.js";
import {
    Adapt,
    Address,
    Builtin,
    Cloned,
    type Expression,
    Load,
    Mapping,
    Matches,
    Method,
    Optional,
    Receiver,
    Remap,
    UnionView,
    Fallible,
    Invoke,
    TailValue,
    IfValue,
    Variable,
    VariantPath,
} from "../../tree/expression.js";
import { kindCallable, kindInt32, kindString, kindUnion } from "@types/domains/domains";
import type { Tree } from "../../tree/tree.js";
import { concat } from "../../platform/format.js";
import { absence, nullable, tagged, type UnionNames } from "../../layout/union.js";
import type { Families } from "../../layout/definitions.js";
import { ViewMethod } from "../../tree/item.js";
import { snakeCase } from "@base/text/name-style";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { carriesAddress, Forms, valueType } from "../types/typing.js";
import { ArmSource, armPath, armWord, pack, selectArm } from "./arm.js";

export function tag(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, loan: boolean): VariantPath {
    const program: borrow<Program> = forms.program;
    if (absence(program, arm)) {
        return new VariantPath("", false, "");
    }
    const only = optionalPayload(program, union);
    if (only !== null) {
        if (!only.same(arm)) {
            throw new Error("Excluded Rust optional arm");
        }
        return new VariantPath("Some", false, armWord(forms, union, arm));
    }
    return new VariantPath(
        armPath(tree, forms, union, arm, loan),
        nullable(program, union),
        armWord(forms, union, arm),
    );
}

export function nativeCode(tree: mut<Tree>, forms: Forms, code: TypeId, value: Id<Expression>): Id<Expression> {
    let arms = new IdList<Mapping>();
    for (let i: uint32 = 0; i < forms.program.types.memberCount(code); i += 1) {
        const arm = forms.program.types.member(code, i);
        const kind = forms.program.types.kind(arm);
        const text = kind.same(kindString);
        const name = text ? "Name" : kind.same(kindInt32) ? "Number" : "Absent";
        const path = new VariantPath(
            concat("tsonic_runtime::fault::NativeCode::", name),
            false,
            armWord(forms, code, arm),
        );
        const source = tag(tree, forms, code, arm, true);
        arms.append(tree.mappings.add(new Mapping(source, path, text ? new OwnTextArm() : new SameArm())));
    }
    return tree.expressions.add(new Remap(value, tree.mappings.run(arms), false, false));
}

export function readMember(
    frame: mut<Frame>,
    page: Source,
    type: TypeId,
    root: BindingRef,
    value: ExpressionId,
): ExpressionId {
    const home = page.body.binding(root);
    const whole = frame.wholeBinding(page, root);
    const place = whole ? frame.tree.loanPlace(value) : value;
    if (
        page.program.types.kind(type).same(kindUnion) &&
        !page.program.types.kind(home.type).same(kindUnion) &&
        !absence(page.program, home.type)
    ) {
        // The home holds the single arm that the wider reading expects.
        const read = home.mode.read();
        return convertUnion(frame, page, new ArmSource(home.type, value, read, false), type, read);
    }
    if (
        home.type.same(type) ||
        !page.program.types.kind(home.type).same(kindUnion) ||
        page.program.types.kind(type).same(kindUnion) ||
        absence(page.program, type)
    ) {
        return place;
    }
    const source = new ArmSource(home.type, place, !whole && home.mode.read(), home.mode.mutable());
    if (page.program.types.open(home.type)) {
        const projected = joinedRead(frame, page, source, type, false);
        if (projected !== null) {
            return projected;
        }
    }
    const result = selectArm(frame.tree, new Forms(page.program, page.layout), source, type);
    if (result === null) {
        throw new Error("Missing selected Rust member");
    }
    return result;
}

export function test(frame: mut<Frame>, page: Source, row: TypeTest<Use>, value: ExpressionId): ExpressionId {
    const input = page.body.expression(row.value.expression);
    let type = input.type;
    const kind: borrow<PublishedExpression> = input.kind;
    if (is<Read>(kind) && is<BindingRef>(kind.root) && page.program.types.kind(type).same(kindUnion)) {
        type = page.body.binding(kind.root).type;
    }
    const forms = new Forms(page.program, page.layout);
    const loan = storedView(frame, page, row.value);
    const union = page.program.types.kind(type).same(kindUnion);
    if (union && page.program.types.open(type)) {
        let members = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < rowCount(row.types); i += 1) {
            members.append(rowAt(row.types, i));
        }
        const answer = joinedTest(frame, page, type, value, members);
        if (answer !== null) {
            return answer;
        }
    }
    // The declared union determines the type test. The physical storage
    // determines the enum and the spelling of its corresponding variant.
    const storage = union ? page.unionStorage(row.value.expression, type) : type;
    let tags = new IdList<VariantPath>();
    for (let i: uint32 = 0; i < rowCount(row.types); i += 1) {
        const member = rowAt(row.types, i);
        if (type.same(member)) {
            return frame.expression(new Matches(value, true));
        }
        if (union && contains(page.program, type, member)) {
            const image = page.armImage(storage, type, member);
            const arm = tag(frame.tree, forms, storage, image, loan);
            tags.append(frame.tree.tags.add(arm));
        }
    }
    if (tags.count() === 0) {
        return frame.expression(new Matches(value, false));
    }
    const pattern = new Matches(value, frame.tree.tags.run(tags));
    return frame.expression(pattern);
}
// A function value keeps its own type inside the type that a caller sees.
function supplied(frame: mut<Frame>, from: TypeId, target: TypeId, value: ExpressionId): ExpressionId {
    const path = arrowPath(target);
    frame.tree.usage.name(path);
    let inputs = new IdList<Expression>();
    inputs.append(value);
    const variant = concat(path, concat("::", supplierTag(from)));
    const args = frame.tree.expressions.run(inputs);
    return frame.expression(new Builtin(variant, args, false));
}

export function widen(
    frame: mut<Frame>,
    page: Source,
    row: Cast<Use>,
    value: ExpressionId,
    consumer: Use,
): ExpressionId | null {
    const target = page.body.expression(consumer.expression).type;
    const type = page.body.expression(row.value.expression).type;
    if (type.same(target)) {
        return value;
    }
    const forms = new Forms(page.program, page.layout);
    if (page.program.types.kind(target).same(kindCallable) && page.program.types.kind(type).same(kindCallable)) {
        return supplied(frame, type, target, value);
    }
    const loan = storedView(frame, page, row.value);
    const origin = page.body.expression(row.value.expression);
    const copySource =
        consumer.mode.owned() &&
        !is<MoveValue>(row.value.access) &&
        !loan &&
        is<Projection<Use> | Read>(origin.kind) &&
        !is<Cloned>(frame.tree.expressionAt(value)) &&
        page.program.types.kind(type).same(kindUnion) &&
        page.program.implicit(type) &&
        !page.layout.bitwise(type);
    const operand = copySource ? frame.expression(cloneValue(page, type, value)) : value;
    const source = new ArmSource(type, operand, loan, false);
    if (page.program.types.kind(target).same(kindUnion)) {
        return convertUnion(frame, page, source, target, consumer.mode.read());
    }
    if (page.program.types.kind(type).same(kindUnion)) {
        return selectArm(frame.tree, forms, source, target);
    }
    return value;
}

export function storedView(frame: Frame, page: Source, use: Use): boolean {
    const expression = page.body.expression(use.expression);
    const kind: borrow<PublishedExpression> = expression.kind;
    if (
        is<Cast<Use>>(kind) &&
        kind.numeric === null &&
        kind.delivery === null &&
        page.body.expression(kind.value.expression).type.same(expression.type)
    ) {
        // The closed cast forwards its input. A read here has not built a loan enum.
        return storedView(frame, page, kind.value);
    }
    if (is<Read>(kind)) {
        const root = kind.root;
        return (
            is<BindingRef>(root) &&
            localMode(page.layout, page.body.binding(root)).read() &&
            !frame.wholeBinding(page, root)
        );
    }
    if (is<Literal | Wait<Use, Suspension>>(kind)) {
        return false;
    }
    if (is<Conditional<Use>>(kind)) {
        // Each arm was delivered in the mode of its own use, and that is the form of the result.
        return kind.yes.mode.read() || kind.no.mode.read();
    }
    if (is<Coalesce<Use>>(kind)) {
        const left = page.body.expression(kind.left.expression).type;
        if (!nullable(page.program, left)) {
            return storedView(frame, page, kind.left);
        }
        // A later observation of an acquired optional does not borrow the arms that built it.
        if (
            kind.acquire !== null &&
            kind.fallback.mode.owned() &&
            left.same(page.body.expression(use.expression).type)
        ) {
            return false;
        }
    }
    if (is<Call<Use, Invocation>>(kind)) {
        const signature = kind.target.signature;
        if (is<Id<TypeRow>>(signature)) {
            const target: borrow<Target> = kind.target.target;
            if (sourceSignature(target)) {
                const body = directRoutine(page, target);
                return (
                    page.program.types.resultBinding(signature).access.read() &&
                    (body === null || !page.layout.wholeResult(body, expression.type))
                );
            }
            // A built-in operation refers to the stored union itself. It has made no loan of the arms.
            return false;
        }
        const direct: borrow<Target> = kind.target.target;
        return (
            signature.content.read() &&
            !(
                is<Id<InstanceKey>>(direct) &&
                signature.result.same(expression.type) &&
                page.layout.wholeResult(direct, signature.result)
            )
        );
    }
    if (is<Projection<Use>>(kind)) {
        const field = page.fieldView(kind);
        if (field !== null) {
            return field;
        }
        if (is<Element<Use>>(kind.part)) {
            return false;
        }
        if (is<ThroughLoan>(kind.part)) {
            // Reading through a loan keeps the form in which the loan refers to the union.
            return storedView(frame, page, kind.base);
        }
    }
    return use.mode.read();
}

export function wholeArgument(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    supplied: ExpressionId,
    type: TypeId,
): ExpressionId {
    const saved = use.save;
    const actual = frame.tree.expressionAt(supplied);
    const held = saved !== null && is<Variable>(actual) && actual.name.same(frame.name(saved));
    const from = saved !== null && held ? page.body.binding(saved).type : page.body.expression(use.expression).type;
    if (type.same(from)) {
        if (frame.tree.isReference(supplied) || (saved !== null && held && page.body.binding(saved).mode.read())) {
            return supplied;
        }
        if (is<Load>(actual) && actual.safe) {
            return actual.pointer;
        }
        return frame.expression(new Address(supplied, false, true));
    }
    const source = new ArmSource(from, supplied, storedView(frame, page, use), false);
    const value = convertUnion(frame, page, source, type, false);
    return frame.expression(new Address(value, false, true));
}

export function deliverResult(
    frame: mut<Frame>,
    page: Source,
    input: Use,
    value: ExpressionId,
    target: TypeId,
): ExpressionId {
    if (page.optionalResult()) {
        const payload = optionalPayload(page.program, target);
        if (payload !== null && page.body.expression(input.expression).type.same(payload)) {
            const reference = wholeArgument(frame, page, input, value, payload);
            return frame.expression(new Optional(reference));
        }
    }
    return deliverUnion(frame, page, input, value, target);
}

export function deliverUnion(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    value: ExpressionId,
    wanted: TypeId,
): ExpressionId {
    const kind = page.program.types.kind(wanted);
    if (kind.same(kindCallable) && use.mode.owned()) {
        const given = page.body.expression(use.expression).type;
        const changes = page.program.types.kind(given).same(kindCallable) && !given.same(wanted);
        return changes ? supplied(frame, given, wanted, value) : value;
    }
    if (use.mode.mutable()) {
        return value;
    }
    const saved = use.save;
    const actual = frame.tree.expressionAt(value);
    let type = page.body.expression(use.expression).type;
    let loan: boolean;
    if (saved !== null && (frame.guardedSave(saved) || (is<Variable>(actual) && actual.name.same(frame.name(saved))))) {
        const binding = page.body.binding(saved);
        type = binding.type;
        loan = binding.mode.read();
    } else {
        loan = storedView(frame, page, use);
    }
    if (!kind.same(kindUnion)) {
        if (!page.program.types.kind(type).same(kindUnion) || absence(page.program, wanted)) {
            return value;
        }
        const forms = new Forms(page.program, page.layout);
        const arm = selectArm(frame.tree, forms, new ArmSource(type, value, loan, false), wanted);
        if (arm === null) {
            throw new Error("Missing Rust arm at a delivery");
        }
        return arm;
    }
    const read = use.mode.read();
    if (type.same(wanted) && loan === read) {
        return value;
    }
    return convertUnion(frame, page, new ArmSource(type, value, loan, false), wanted, read);
}

function contains(program: Program, union: TypeId, arm: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(union); i += 1) {
        if (arm.same(program.types.member(union, i))) {
            return true;
        }
    }
    return false;
}

// A second, total tag change does not need the intermediate enum.
// Keep the first match's payload operations and its exact domain.
function retag(tree: mut<Tree>, first: Remap, next: Remap): Remap | null {
    if (next.reference) {
        return null;
    }
    let maps = new IdList<Mapping>();
    for (let i: uint32 = 0; i < first.mappings.count; i += 1) {
        const before = tree.mappings.at(tree.mappings.item(first.mappings, i));
        let target: VariantPath | null = null;
        for (let j: uint32 = 0; j < next.mappings.count; j += 1) {
            const after = tree.mappings.at(tree.mappings.item(next.mappings, j));
            if (before.target.path === after.source.path && before.target.optional === after.source.optional) {
                if (!is<SameArm>(after.action)) {
                    return null;
                }
                target = after.target;
                break;
            }
        }
        if (target === null) {
            return null;
        }
        maps.append(tree.mappings.add(new Mapping(before.source, target, before.action)));
    }
    return new Remap(first.value, tree.mappings.run(maps), first.reference, first.partial);
}

function sharedPayload(frame: mut<Frame>, page: Source, source: ArmSource): ExpressionId {
    const lent = page.layout.pointer(source.type, readPassing) && !frame.tree.isReference(source.value);
    let payload = source.value;
    if (lent && is<Cloned>(frame.tree.expressionAt(payload))) {
        const owner = frame.fresh();
        frame.statement(new Hold(owner, payload));
        payload = frame.tree.read(owner);
    }
    const item = frame.tree.expressionAt(payload);
    const changing = (is<Variable>(item) && frame.lentChange(page, item.name)) || (is<Address>(item) && item.mutable);
    if (changing) {
        payload = frame.tree.dereference(payload);
    }
    return lent || changing ? frame.expression(new Address(payload, false, true)) : payload;
}

function packPayload(frame: mut<Frame>, page: Source, source: ArmSource, target: TypeId, read: boolean): ExpressionId {
    const forms = new Forms(page.program, page.layout);
    if (!read) {
        const borrowed =
            frame.tree.isReference(source.value) &&
            page.layout.pointer(source.type, readPassing) &&
            page.program.implicit(source.type) &&
            !is<Cloned>(frame.tree.expressionAt(source.value));
        const place = borrowed ? frame.tree.dereference(source.value) : source.value;
        const value =
            borrowed && !page.layout.bitwise(source.type)
                ? frame.expression(cloneValue(page, source.type, place))
                : place;
        return pack(frame.tree, forms, target, source.type, value);
    }
    const payload = sharedPayload(frame, page, source);
    let value = payload;
    if (page.program.types.kind(source.type).same(kindString)) {
        const address = frame.tree.expressionAt(payload);
        const place = is<Address>(address) ? address.place : null;
        const root = place === null ? null : frame.tree.expressionAt(place);
        value =
            place !== null &&
            is<Variable>(root) &&
            !frame.lentRead(page, root.name) &&
            !frame.lentChange(page, root.name)
                ? frame.expression(new Method(place, "as_str"))
                : frame.expression(new Adapt(payload, new TextSlice()));
    }
    if (optionalPayload(page.program, target) !== null) {
        return frame.expression(new Optional(value));
    }
    let args = new IdList<Expression>();
    args.append(value);
    const path = armPath(frame.tree, forms, target, source.type, true);
    const inputs = frame.tree.expressions.run(args);
    const loan = frame.expression(new Builtin(path, inputs, false));
    return nullable(page.program, target) ? frame.expression(new Optional(loan)) : loan;
}

function absentArm(frame: mut<Frame>, forms: Forms, source: ArmSource): ExpressionId {
    const at = frame.tree.expressionAt(source.value);
    if (is<Optional>(at) && at.value === null) {
        return source.value;
    }
    let absenceValue = new Evaluate(source.value);
    absenceValue.annotation = valueType(frame.tree, forms, source.type);
    frame.statement(absenceValue);
    return frame.expression(new Optional(null));
}

// The input can be a selected owner even when the cast result is read.
// Build the source pattern from its storage and the target from this use.
export function convertUnion(
    frame: mut<Frame>,
    page: Source,
    source: ArmSource,
    target: TypeId,
    read: boolean,
): ExpressionId {
    const forms = new Forms(page.program, page.layout);
    if (absence(page.program, source.type)) {
        return absentArm(frame, forms, source);
    }
    if (page.program.types.open(target)) {
        const joined = joinedArm(frame, page, target, source.type, source.value);
        if (joined !== null) {
            return joined;
        }
        if (tagged(page.program, target)) {
            const image = page.layout.families.groups().type(target);
            if (
                !page.program.types.open(image) &&
                (target.same(source.type) || contains(page.program, target, source.type))
            ) {
                const member = target.same(source.type) ? image : page.armImage(image, target, source.type);
                const actual = new ArmSource(member, source.value, source.loan, source.write);
                return convertUnion(frame, page, actual, image, read);
            }
        }
    }
    if (!page.program.types.kind(source.type).same(kindUnion)) {
        return packPayload(frame, page, source, target, read);
    }
    const copyArm = !read && !source.loan && !page.program.implicit(source.type) && page.program.implicit(target);
    const reference = (read || copyArm) && !source.loan;
    const present = page.program.types.withoutAbsence(target);
    if (source.loan === read && !present.same(target) && present.same(source.type)) {
        // The same enum, now with room for null.
        return frame.expression(new Optional(source.value));
    }
    if (
        source.loan === read &&
        !copyArm &&
        page.program.types.withoutAbsence(source.type).same(target) &&
        !target.same(source.type)
    ) {
        return frame.expression(new Method(source.value, "unwrap"));
    }
    const single = optionalPayload(page.program, target);
    const sameOption = source.type.same(target) && single !== null && !page.layout.boxes.has(single);
    if (sameOption && single !== null && page.layout.bitwise(single) && !page.layout.pointer(single, readPassing)) {
        return source.value;
    }
    let origin = source.value;
    if (reference && is<Cloned | Invoke | Fallible | TailValue | IfValue>(frame.tree.expressionAt(origin))) {
        // The loans of the arms last as long as the copy that they refer to.
        const home = frame.fresh();
        frame.statement(new Hold(home, origin));
        origin = frame.tree.read(home);
    }
    if (sameOption && single !== null && page.layout.pointer(single, readPassing)) {
        const text = page.program.types.kind(single).same(kindString);
        if (read && !source.loan) {
            const place = frame.tree.expressionAt(origin);
            return frame.expression(
                new Method(is<Load>(place) && place.safe ? place.pointer : origin, text ? "as_deref" : "as_ref"),
            );
        }
        if (!read && source.loan && page.program.implicit(single)) {
            if (text) {
                return frame.expression(new Adapt(origin, new OwnTextOption()));
            }
            return frame.expression(new Method(origin, page.layout.bitwise(single) ? "copied" : "cloned"));
        }
    }
    let maps = new IdList<Mapping>();
    let partial = false;
    for (let i: uint32 = 0; i < page.program.types.memberCount(source.type); i += 1) {
        const arm = page.program.types.member(source.type, i);
        if (!contains(page.program, target, arm)) {
            partial = true;
            continue;
        }
        const from = tag(frame.tree, forms, source.type, arm, source.loan);
        const to = tag(frame.tree, forms, target, arm, read);
        let action: ArmAction = new SameArm();
        if (source.loan && !read && page.layout.pointer(arm, readPassing) && page.program.implicit(arm)) {
            action = page.layout.boxes.has(arm)
                ? new ReboxArm()
                : page.layout.bitwise(arm)
                  ? new ReadArm()
                  : new CloneArm();
        } else if (copyArm && !absence(page.program, arm)) {
            action = page.layout.bitwise(arm) && !page.layout.boxes.has(arm) ? new ReadArm() : new CloneArm();
        } else if (reference && !absence(page.program, arm)) {
            if (page.layout.boxes.has(arm)) {
                action = new BorrowBlockArm();
            } else if (!page.layout.pointer(arm, readPassing)) {
                action = new ReadArm();
            }
        }
        if (is<CloneArm>(action) && page.program.types.kind(arm).same(kindString)) {
            action = new OwnTextArm();
        }
        maps.append(frame.tree.mappings.add(new Mapping(from, to, action)));
    }
    const mapping = new Remap(origin, frame.tree.mappings.run(maps), reference, partial);
    const before = frame.tree.expressionAt(origin);
    if (is<Remap>(before) || is<UnionView>(before)) {
        const first = is<UnionView>(before) ? before.arms : before;
        const direct = retag(frame.tree, first, mapping);
        if (direct !== null) {
            return frame.expression(direct);
        }
    }
    return (read && reference ? viewOf(frame, forms, source.type, target, mapping) : null) ?? frame.expression(mapping);
}

// A borrowed union gives its view through one method beside its definition.
// Two different unions share a method only when neither has type parameters.
// A missing absent arm stays a match, because its source is an Option.
function viewOf(frame: mut<Frame>, forms: Forms, source: TypeId, target: TypeId, arms: Remap): ExpressionId | null {
    const program: borrow<Program> = forms.program;
    const given = nullable(program, source);
    const wanted = nullable(program, target);
    if (!tagged(program, source) || !tagged(program, target) || (given && !wanted)) {
        return null;
    }
    const same = program.types.withoutAbsence(source).same(program.types.withoutAbsence(target));
    const families: borrow<Families> = forms.layout.families;
    if (!same && (families.applied(source) || families.applied(target))) {
        return null;
    }
    let maps = new IdList<Mapping>();
    for (let i: uint32 = 0; i < arms.mappings.count; i += 1) {
        const arm = frame.tree.mappings.at(frame.tree.mappings.item(arms.mappings, i));
        if (arm.source.path === "") {
            continue;
        }
        const from = new VariantPath(arm.source.path, false, arm.source.word);
        const to = new VariantPath(arm.target.path, false, arm.target.word);
        maps.append(frame.tree.mappings.add(new Mapping(from, to, arm.action)));
    }
    if (maps.count() === 0) {
        return null;
    }
    const names: borrow<UnionNames> = forms.layout.structs.unions;
    const word = names.name(program, target, false);
    const method = same ? "view" : concat("as_", forms.layout.styleNames ? snakeCase(word) : word);
    const self = frame.expression(new Receiver(false));
    const body = new Remap(self, frame.tree.mappings.run(maps), false, arms.partial);
    const path = names.path(program, source, false);
    const loan = names.path(program, target, true);
    const row = new ViewMethod(path, method, loan, carriesAddress(forms, target), body);
    frame.tree.addView(row);
    const view = frame.expression(new UnionView(path, method, given, arms));
    return wanted && !given ? frame.expression(new Optional(view)) : view;
}

// The result of a call in the type that the caller sees. A generic function can name a wider union than its caller.
export function resultUnion(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    type: TypeId,
    value: ExpressionId,
): ExpressionId {
    const signature = call.target.signature;
    let given: TypeId;
    let read: boolean;
    if (is<Id<TypeRow>>(signature)) {
        if (!sourceSignature(call.target.target)) {
            return value;
        }
        // A declared signature belongs to the callee. Its type variables have
        // already been substituted on the expression in the caller.
        const declared = page.program.types.resultType(signature);
        given = is<Declared>(call.target.target) && page.program.types.open(declared) ? type : declared;
        const access = page.program.types.resultBinding(signature).access;
        if (access.mutable()) {
            return value;
        }
        read = access.read();
    } else {
        if (signature.content.mutable()) {
            return value;
        }
        given = signature.result;
        read = signature.content.read();
    }
    const from = page.program.types.kind(given).same(kindUnion);
    const to = page.program.types.kind(type).same(kindUnion);
    const target = directRoutine(page, call.target.target);
    const whole = read && target !== null && page.layout.wholeResult(target, given);
    let place = whole ? frame.tree.loanPlace(value) : value;
    if (from && read && target !== null && page.layout.optionalReference(target)) {
        const payload = optionalPayload(page.program, given);
        if (payload !== null) {
            if (page.program.types.kind(payload).same(kindString)) {
                place = frame.expression(new Adapt(value, new ViewTextOption()));
            } else if (!page.layout.pointer(payload, readPassing)) {
                place = frame.expression(new Adapt(value, new CopyOption()));
            }
        }
    }
    if (given.same(type) || (!from && !to) || absence(page.program, type)) {
        return place;
    }
    const source = new ArmSource(given, place, read && !whole, false);
    if (to) {
        return convertUnion(frame, page, source, type, read);
    }
    const arm = selectArm(frame.tree, new Forms(page.program, page.layout), source, type);
    if (arm === null) {
        throw new Error("Missing Rust arm of a call result");
    }
    return arm;
}

// A module names the conversions, and the file of the types defines them. Their arms hold only names.
export function shareViews(tree: mut<Tree>, part: Tree): void {
    for (let i: uint32 = 0; i < part.views.count(); i += 1) {
        const row = part.views.row(i);
        let arms = new IdList<Mapping>();
        for (let j: uint32 = 0; j < row.arms.mappings.count; j += 1) {
            arms.append(tree.mappings.add(part.mappings.at(part.mappings.item(row.arms.mappings, j))));
        }
        const self = tree.expressions.add(new Receiver(false));
        const body = new Remap(self, tree.mappings.run(arms), row.arms.reference, row.arms.partial);
        tree.addView(new ViewMethod(row.source, row.name, row.target, row.lifetime, body));
    }
}
