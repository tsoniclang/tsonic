import {
    ArmValue,
    Call as Invocation,
    Compare,
    Conditional,
    Element,
    Fill,
    Interpolate,
    Negate,
    Prefix,
    Scalar,
    ShortCircuit,
    Start,
    ThroughLoan,
    Wait,
    AppendRange,
    Construct,
    Cast,
    Coalesce,
    type ExpressionKind,
    Field as FieldPart,
    FunctionValue,
    Literal,
    Projection,
    Read,
    SharedField,
    TypeTest,
} from "../../core/bodies/expressions.js";
import type { Child, ExpressionRow, OpenQuotation, OpenScalar, Pause, Structure } from "../../core/bodies/links.js";
import { PatternCheck } from "../../core/bodies/statements.js";
import { Bound, Convert, Test as TypeCheck } from "../../core/operations/compute.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { BindingRef, ExpressionRef, Install, Observe, StatementRef, sameNode } from "../../core/bodies/structure.js";
import { Call, SlotTarget, type Target, ValueTarget } from "../../core/operations/call.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { widthOf } from "../../types/domains/numbers.js";
import { scalarValue } from "../../types/domains/value.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Id } from "../../base/identity/id.js";
import { fits } from "../../base/order/range.js";
import type { Body } from "../../core/bodies/body.js";
import { behind, filled, Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import { observedPresence } from "../../core/bodies/uses.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { Operand, PlaceId } from "../../core/storage/place.js";
import { isTemporary, type Slot } from "../../core/storage/slot.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { Await, Choose } from "../../core/operations/control.js";
import { ArrayFill, type ClosureBuild, InterfaceBuild, Widen } from "../../core/operations/build.js";
import {
    AbsentConstant,
    AggregateConstant,
    CallableConstant,
    type Constant,
    type ConstantId,
    FilledConstant,
    ScalarConstant,
    storedType,
    TextConstant,
} from "../../core/storage/constant.js";
import type { ExternalKey, ClosureKey, InstanceId, InstanceKey, ModuleConstantKey } from "../../core/storage/key.js";
import type { ClassLayout, Field, InterfaceLayout } from "../../core/storage/layout.js";
import type { CallSignature } from "../../core/storage/signature.js";
import type { Types } from "../../types/formation/formation.js";
import { includes } from "../../types/relations/patterns.js";
import { type borrow, is, type mut, type origins, type uint32 } from "../../platform/core.js";
import {
    kindChar,
    kindUInt32,
    kindAbsence,
    kindVoid,
    kindNever,
    kindTask,
    kindArray,
    kindBoolean,
    kindCallable,
    kindList,
    kindString,
    kindUnion,
    numeric,
} from "../../types/domains/domains.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import { activeType } from "../types/type-contents.js";

function mode(access: PassingMode): boolean {
    return access.read() || access.mutable() || access.owned();
}

export function validSignature(program: Program, signature: CallSignature): boolean {
    const inputs = signature.inputs;
    if (!fits(inputs.first, inputs.count, program.rows.pool.count())) {
        return false;
    }
    if (signature.receiver && inputs.count === 0) {
        return false;
    }
    if (signature.result.position >= program.types.count() || !mode(signature.content)) {
        return false;
    }
    if (!program.types.hasBinding(signature.origins)) {
        return false;
    }
    const binding = program.types.binding(signature.origins);
    if (!binding.access.same(signature.content.local())) {
        return false;
    }
    const parameters = signature.receiver ? inputs.count - 1 : inputs.count;
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        const position = binding.at(i).parameter;
        if (position === null ? !signature.receiver : position >= parameters) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        const id = program.at(inputs, i);
        if (id.position >= program.rows.inputs.count()) {
            return false;
        }
        const input = program.input(id);
        if (input.type.position >= program.types.count() || !mode(input.content)) {
            return false;
        }
    }
    return true;
}

// A function value has no separate receiver. Its type includes the full result binding.
export function matchesCallable(program: Program, type: TypeId, signature: CallSignature): boolean {
    const types: borrow<Types> = program.types;
    if (signature.receiver || !types.kind(type).same(kindCallable)) {
        return false;
    }
    if (!types.resultType(type).same(signature.result) || !types.resultBindingId(type).same(signature.origins)) {
        return false;
    }
    if (types.parameterCount(type) !== signature.inputs.count) {
        return false;
    }
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        if (!input.type.same(types.parameterType(type, i)) || !input.content.same(types.parameterAccess(type, i))) {
            return false;
        }
    }
    return true;
}

export function validClosure(program: Program, owner: InstanceId, body: Body, op: ClosureBuild): boolean {
    if (op.body.position >= program.closures()) {
        return false;
    }
    const closure = program.closure(op.body);
    const inner: borrow<Body> = closure.code.body;
    if (!closure.type.same(body.slot(op.result).type)) {
        return false;
    }
    if (!closure.owner.same(owner) || !matchesCallable(program, body.slot(op.result).type, closure.signature)) {
        return false;
    }
    if (op.captures.count !== inner.captures.count) {
        return false;
    }
    for (let i: uint32 = 0; i < op.captures.count; i += 1) {
        const capture = body.capture(body.at(op.captures, i));
        if (!program.validOrigin(capture.use) || capture.source.position >= body.placeCount()) {
            return false;
        }
        const supplied = body.slot(capture.value);
        const target = inner.slot(inner.at(inner.captures, i));
        if (!supplied.type.same(target.type) || !supplied.content.same(target.content)) {
            return false;
        }
    }
    return true;
}

function constantType(program: Program, id: ConstantId, type: TypeId): boolean {
    if (id.position >= program.values() || type.position >= program.types.count()) {
        return false;
    }
    const actual = storedType(program.value(id));
    return type.same(actual);
}

function closedType(program: Program, type: TypeId): boolean {
    return type.position < program.types.count() && !program.types.open(type) && !program.types.patterned(type);
}

function functionValue(program: Program, type: TypeId, value: FunctionValue<Child>): boolean {
    const key = value.functionId;
    if (is<Id<ClosureKey>>(key)) {
        if (key.position >= program.closures()) {
            return false;
        }
        const closure = program.closure(key);
        return (
            closure.type.same(type) &&
            closure.code.body.captures.count === rowCount(value.captures) &&
            validSignature(program, closure.signature) &&
            matchesCallable(program, type, closure.signature)
        );
    }
    if (rowCount(value.captures) !== 0) {
        return false;
    }
    if (is<Id<InstanceKey>>(key)) {
        if (key.position >= program.instances()) {
            return false;
        }
        const signature = program.instance(key).signature;
        return validSignature(program, signature) && matchesCallable(program, type, signature);
    }
    return key.position < program.externals() && matchesCallable(program, type, program.external(key).signature);
}

function projected(
    program: Program,
    tree: Structure,
    type: TypeId,
    projection: Projection<Child>,
    widened: uint32,
): boolean {
    const base = rowAt(tree.expressions, projection.base.expression.position).type;
    if (!closedType(program, base)) {
        return false;
    }
    if (is<ThroughLoan>(projection.part)) {
        return base.same(type) || base.position + 1 === widened;
    }
    if (is<Element<Child>>(projection.part)) {
        const kind = program.types.kind(base);
        if (kind.same(kindString)) {
            return program.types.kind(type).same(kindChar);
        }
        if (kind.same(kindArray) || kind.same(kindList)) {
            const item = program.types.argument(base, 0);
            return item.same(type) || item.position + 1 === widened;
        }
    }
    if (is<FieldPart>(projection.part)) {
        const fields = program.fieldsOf(base);
        const pos = projection.part.position;
        if (fields === null || pos >= fields.count) {
            return false;
        }
        const stored = program.field(program.at(fields, pos)).type;
        return stored.same(type) || stored.position + 1 === widened;
    }
    if (is<ArmValue>(projection.part)) {
        return type.same(projection.part.type);
    }
    if (is<SharedField>(projection.part)) {
        if (!type.same(projection.part.type) || rowCount(projection.part.members) === 0) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(projection.part.members); i += 1) {
            const member = rowAt(projection.part.members, i);
            if (!closedType(program, member.type)) {
                return false;
            }
            const fields = program.fieldsOf(member.type);
            const field = member.field;
            if (field !== null && (fields === null || field >= fields.count)) {
                return false;
            }
        }
    }
    return true;
}

function exactCount(program: Program, id: ConstantId, expected: uint32): boolean {
    if (id.position >= program.values()) {
        return false;
    }
    const value = program.value(id);
    return is<ScalarConstant>(value) && value.value.kind.same(kindUInt32) && value.value.bits.word3 === expected;
}

function presence(program: Program, present: boolean, test: ConstantId): boolean {
    if (test.position >= program.values()) {
        return false;
    }
    const value = program.value(test);
    if (
        !is<ScalarConstant>(value) ||
        !closedType(program, value.type) ||
        !program.types.kind(value.type).same(kindBoolean) ||
        !value.value.kind.same(kindBoolean) ||
        !value.value.bits.fits(1)
    ) {
        return false;
    }
    return (value.value.bits.word3 === 1) === present;
}

// A literal decision belongs to one coalescence. Both a direct boolean
// and the test of a stored literal must agree with its active arm.
class LiteralDecisions {
    private readonly program: borrow<Program, program>;
    private readonly code: borrow<Verified, code>;
    private readonly makers: origins<Fillers, code>;

    constructor(program: Program, code: Verified) {
        this.program = program;
        this.code = code;
        this.makers = new Fillers(code.body);
    }

    matches(parent: ExpressionRef, owner: ExpressionRef, phase: uint32, test: Operand): boolean {
        const tree = this.code.body.structure();
        const row = rowAt(tree.expressions, parent.position);
        const left = rowAt(tree.expressions, owner.position);
        if (
            !is<Coalesce<Child>>(row.kind) ||
            !is<Literal>(left.kind) ||
            row.kind.left.take.phase !== phase ||
            !closedType(this.program, left.type) ||
            !constantType(this.program, left.kind.constant, left.type)
        ) {
            return false;
        }
        const active = activeType(this.program, left.type, left.kind.constant);
        if (active === null) {
            return false;
        }
        if (is<Id<Constant>>(test)) {
            return presence(this.program, !this.program.types.kind(active).same(kindAbsence), test);
        }
        return this.stored(parent, row.kind.left, left.kind.constant, active, test);
    }

    private stored(parent: ExpressionRef, left: Child, literal: ConstantId, active: TypeId, test: PlaceId): boolean {
        const body: borrow<Body> = this.code.body;
        const result = wholeSlot(body, test);
        if (result === null) {
            return false;
        }
        const question = observedPresence(this.code, this.makers, parent, result);
        if (question === null || question.predicate !== null) {
            return false;
        }
        const direct = wholeSlot(body, question.place);
        const slot = direct ?? behind(body, question.place);
        if (
            slot === null ||
            !isTemporary(body.slot(slot)) ||
            (direct === null && body.place(question.place).steps.count !== 1)
        ) {
            return false;
        }
        const source = this.makers.source(slot);
        if (source === null || !this.code.reached(source)) {
            return false;
        }
        const tree = body.structure();
        const at = tree.link(source).point;
        const input = rowAt(tree.expressions, left.expression.position);
        if (
            !sameNode(at.node, left.expression) ||
            at.phase >= left.take.phase ||
            !is<Install | Observe>(rowAt(input.site.phases, at.phase))
        ) {
            return false;
        }
        const write = body.row(source).operation;
        if (!is<Write>(write) || !is<Id<Constant>>(write.value) || !write.value.same(literal)) {
            return false;
        }
        let matched = false;
        for (let i: uint32 = 0; i < question.arms.count; i += 1) {
            if (body.at(question.arms, i).same(active)) {
                matched = true;
            }
        }
        const answer = question.result.same(result) ? matched : !matched;
        return answer === !this.program.types.kind(active).same(kindAbsence);
    }
}

// Union members are canonical. Absence affects the fallback, not the payload.
function samePayload(types: Types, left: TypeId, right: TypeId): boolean {
    const inputs = types.memberCount(left);
    const outputs = types.memberCount(right);
    let i: uint32 = 0;
    let j: uint32 = 0;
    while (i < inputs || j < outputs) {
        if (i < inputs && types.kind(types.member(left, i)).same(kindAbsence)) {
            i += 1;
        } else if (j < outputs && types.kind(types.member(right, j)).same(kindAbsence)) {
            j += 1;
        } else if (i < inputs && j < outputs && types.member(left, i).same(types.member(right, j))) {
            i += 1;
            j += 1;
        } else {
            return false;
        }
    }
    return true;
}

// The closed operation already checks each signature against its result slot.
// Indirect and slot calls can also have a known return type without a direct body.
function invocationType(program: Program, body: Body, call: Call, type: TypeId): boolean {
    const target = call.target;
    if (is<ValueTarget>(target)) {
        const callee = target.callee;
        const fn = is<Id<Slot>>(callee) ? body.slot(callee).type : storedType(program.value(callee));
        return program.types.kind(fn).same(kindCallable) && program.types.resultType(fn).same(type);
    }
    if (is<SlotTarget>(target)) {
        if (call.inputs.count === 0) {
            return false;
        }
        const receiver = body.taken(body.at(call.inputs, 0));
        const owner = is<Id<Slot>>(receiver) ? body.slot(receiver).type : storedType(program.value(receiver));
        const layout = program.interfaceLayout(owner);
        if (layout === null || target.position >= layout.requirements.count) {
            return false;
        }
        return program.requirement(program.at(layout.requirements, target.position)).signature.result.same(type);
    }
    if (is<Id<InstanceKey>>(target)) {
        return program.instance(target).signature.result.same(type);
    }
    if (is<Id<ExternalKey>>(target)) {
        return program.external(target).signature.result.same(type);
    }
    return true;
}

// Check only a producer at this occurrence's result point. Other linked operations
// can compute an index, acquire an operand, test a condition or deliver to a parent.
// A selected application can return a narrower value than the expression.
// Its second phase widens that very temporary to the original destination.
function projectedResult(program: Program, body: Body, position: uint32, call: Call, type: TypeId): boolean {
    const result = call.result;
    if (result === null || position + 1 >= body.operationCount()) {
        return false;
    }
    const source = body.slot(result);
    const next = new Id<OperationRow>(position + 1);
    const convert = body.row(next).operation;
    if (!is<Widen>(convert) || !isTemporary(source) || !invocationType(program, body, call, source.type)) {
        return false;
    }
    const input = convert.value;
    if (
        !is<Id<Slot>>(input) ||
        !input.same(result) ||
        !convert.from.same(source.type) ||
        !convert.to.same(type) ||
        !body.slot(convert.result).type.same(type)
    ) {
        return false;
    }
    const tree = body.structure();
    const first = tree.link(new Id<OperationRow>(position)).point;
    const second = tree.link(next);
    const a = first.node;
    const b = second.point.node;
    return (
        is<ExpressionRef>(a) &&
        is<ExpressionRef>(b) &&
        a.position === b.position &&
        first.phase + 1 === second.point.phase &&
        second.position === 0
    );
}

function produced(program: Program, body: Body, row: ExpressionRow, phase: uint32, position: uint32): boolean {
    const op = body.row(new Id<OperationRow>(position)).operation;
    const type = row.type;
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
    if (is<Invocation<Child, Target>>(kind)) {
        if (kind.invoke.phase !== phase) {
            return true;
        }
        if (is<Call>(op) && !invocationType(program, body, op, type)) {
            return projectedResult(program, body, position, op, type);
        }
    } else if (is<Scalar<Child>>(kind)) {
        if (kind.compute.phase !== phase) {
            return true;
        }
    } else if (is<Cast<Child>>(kind)) {
        // The operand can move at the conversion point before the conversion itself.
        if (kind.value.take.phase !== phase || !is<Convert | Widen | InterfaceBuild>(op)) {
            return true;
        }
    } else if (is<Conditional<Child> | ShortCircuit<Child> | Coalesce<Child>>(kind)) {
        const installs = is<Conditional<Child>>(kind)
            ? kind.installs
            : is<ShortCircuit<Child>>(kind)
              ? kind.installs
              : kind.installs;
        const yes = installs.yes;
        const no = installs.no;
        if ((yes === null || yes.phase !== phase) && (no === null || no.phase !== phase)) {
            return true;
        }
    } else if (is<Wait<Child, Pause>>(kind)) {
        if (kind.waiting.suspend.phase !== phase || !is<Await>(op)) {
            return true;
        }
    } else if (!is<Fill>(kind) || !is<ArrayFill>(op)) {
        return true;
    }
    const result = filled(body, op);
    if (result !== null) {
        return body.slot(result).type.same(type);
    }
    const domain = program.types.kind(type);
    return domain.same(kindVoid) || domain.same(kindNever);
}

// A test can fold away on the last alternative. A borrow records its view
// directly, while a transfer records it in the result slot of the same read.
function readView(body: Body, index: uint32, view: TypeId, place: PlaceId, views: mut<Uint32Vector>): void {
    const tree = body.structure();
    const child = rowAt(tree.expressions, index);
    if (!is<Read>(child.kind) || !child.type.same(view)) {
        return;
    }
    const root = child.kind.root;
    const source = body.place(place).root;
    if (is<BindingRef>(root) && is<Id<Slot>>(source) && rowAt(tree.bindings, root.position).slot.same(source)) {
        views.replace(index, body.slot(source).type.position + 1);
    }
}

function fixedOperands(program: Program, code: Verified, views: mut<Uint32Vector>): boolean {
    const body: borrow<Body> = code.body;
    const tree = body.structure();
    let tests = zeros(rowCount(tree.expressions));
    let fixed = false;
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = rowAt(tree.expressions, i);
        if (!closedType(program, row.type)) {
            return false;
        }
        if (is<Coalesce<Child>>(row.kind)) {
            const left = row.kind.left;
            const subject = rowAt(tree.expressions, left.expression.position).type;
            if (!closedType(program, subject)) {
                return false;
            }
            if (program.types.kind(row.type).same(kindVoid)) {
                if (row.kind.acquire !== null || row.kind.installs.yes !== null || row.kind.installs.no !== null) {
                    return false;
                }
            } else if (
                !program.types.kind(subject).same(kindAbsence) &&
                !samePayload(program.types, subject, row.type)
            ) {
                return false;
            }
            const test = left.decision;
            if (test !== null && is<Literal>(rowAt(tree.expressions, left.expression.position).kind)) {
                tests.replace(left.expression.position, i + 1);
                fixed = true;
            }
        }
    }
    const decisions = fixed ? new LiteralDecisions(program, code) : null;
    for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = body.row(id).operation;
        const at = tree.link(id).point;
        const owner = at.node;
        if (is<ExpressionRef>(owner)) {
            const row = rowAt(tree.expressions, owner.position);
            if (!produced(program, body, row, at.phase, i)) {
                return false;
            }
            if (is<TypeCheck>(op) && is<TypeTest<Child>>(row.kind)) {
                readView(body, row.kind.value.expression.position, op.view, op.place, views);
            } else if (is<Borrow>(op) && is<Read>(row.kind)) {
                readView(body, owner.position, op.view, op.place, views);
            } else if (is<Copy>(op) && is<Read>(row.kind)) {
                readView(body, owner.position, body.slot(op.result).type, op.place, views);
            } else if (is<Move>(op) && is<Read>(row.kind)) {
                readView(body, owner.position, body.slot(op.result).type, op.place, views);
            }
        }
        if (is<Choose>(op) && is<ExpressionRef>(owner) && tests.at(owner.position) !== 0) {
            const parent = new ExpressionRef(tree.owner, tests.at(owner.position) - 1);
            if (decisions === null || !decisions.matches(parent, owner, at.phase, op.test)) {
                return false;
            }
        } else if (is<Widen>(op) && is<ExpressionRef>(owner)) {
            // The closed conversion is checked independently in matchesConversion.
            // Only the widening at the projection can explain its field type.
            const row = rowAt(tree.expressions, owner.position);
            if (is<Coalesce<Child>>(row.kind)) {
                if (
                    !closedType(program, op.from) ||
                    !closedType(program, op.to) ||
                    !samePayload(program.types, op.from, op.to)
                ) {
                    return false;
                }
            } else if (is<Cast<Child>>(row.kind) && row.kind.value.take.phase === at.phase) {
                const input = rowAt(tree.expressions, row.kind.value.expression.position);
                if (!op.from.same(input.type) || !op.to.same(row.type)) {
                    return false;
                }
            } else if (is<Projection<Child>>(row.kind) && op.to.same(row.type)) {
                if (views.at(owner.position) !== 0) {
                    return false;
                }
                views.replace(owner.position, op.from.position + 1);
            }
        } else if (is<Bound>(op) && is<StatementRef>(owner)) {
            const row = rowAt(tree.statements, owner.position);
            if (is<PatternCheck<Child>>(row.kind)) {
                const index = op.index;
                if (!is<Id<Constant>>(index) || !exactCount(program, index, row.kind.index)) {
                    return false;
                }
            }
        } else if (is<Call>(op) && is<ExpressionRef>(owner)) {
            const row = rowAt(tree.expressions, owner.position);
            if (is<Construct<Child>>(row.kind)) {
                for (let j: uint32 = 0; j < rowCount(row.kind.parts); j += 1) {
                    const part = rowAt(row.kind.parts, j);
                    if (is<AppendRange<Child>>(part) && part.install.phase === at.phase) {
                        if (op.inputs.count !== 3) {
                            return false;
                        }
                        const room = body.taken(body.at(op.inputs, 1));
                        if (!is<Id<Constant>>(room) || !exactCount(program, room, part.remaining)) {
                            return false;
                        }
                    }
                }
            }
        }
    }
    return true;
}

// An interrupted outer operand keeps its written type. Its last input may
// itself have stopped before completion. Only the final result can prove this.
function interrupted(program: Program, tree: Structure, start: uint32, known: mut<Uint32Vector>): boolean {
    let cursor = start;
    while (cursor < known.count()) {
        const state = known.at(cursor);
        if (state === 2) {
            break;
        }
        if (state === 1) {
            return false;
        }
        const row = rowAt(tree.expressions, cursor);
        if (!is<Prefix<Child>>(row.kind)) {
            if (!program.types.kind(row.type).same(kindNever)) {
                return false;
            }
            break;
        }
        known.replace(cursor, 1);
        cursor = row.kind.result.expression.position;
    }
    if (cursor >= known.count()) {
        return false;
    }
    cursor = start;
    while (known.at(cursor) === 1) {
        known.replace(cursor, 2);
        const row = rowAt(tree.expressions, cursor);
        if (!is<Prefix<Child>>(row.kind)) {
            return false;
        }
        cursor = row.kind.result.expression.position;
    }
    return true;
}

export function validOccurrences(program: Program, code: Verified): boolean {
    const body: borrow<Body> = code.body;
    const tree = body.structure();
    let views = zeros(rowCount(tree.expressions));
    let stopped = zeros(rowCount(tree.expressions));
    if (!fixedOperands(program, code, views)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        if (!program.validOrigin(rowAt(tree.statements, i).site.origin)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = rowAt(tree.expressions, i);
        const type = row.type;
        if (!program.validOrigin(row.site.origin)) {
            return false;
        }
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
        if (is<Literal>(kind)) {
            if (!constantType(program, kind.constant, type)) {
                return false;
            }
        } else if (is<Read>(kind)) {
            const root = kind.root;
            if (is<BindingRef>(root)) {
                const local = rowAt(tree.bindings, root.position);
                const stored = body.slot(local.slot).type;
                if (
                    !stored.same(type) &&
                    (views.at(i) !== stored.position + 1 || !includes(program.types, stored, type))
                ) {
                    return false;
                }
            } else if (root.position >= program.constants() || !program.constant(root).type.same(type)) {
                return false;
            }
        } else if (is<Construct<Child>>(kind)) {
            if (!body.slot(rowAt(tree.bindings, kind.receiver.position).slot).type.same(type)) {
                return false;
            }
        } else if (is<Negate<Child> | Compare<Child> | ShortCircuit<Child>>(kind)) {
            const domain = program.types.kind(type);
            const statement =
                domain.same(kindVoid) &&
                is<ShortCircuit<Child>>(kind) &&
                kind.installs.yes === null &&
                kind.installs.no === null;
            if (!statement && !domain.same(kindBoolean)) {
                return false;
            }
        } else if (is<Interpolate<Child>>(kind)) {
            if (!program.types.kind(type).same(kindString)) {
                return false;
            }
        } else if (is<Start<Child>>(kind)) {
            if (!program.types.kind(type).same(kindVoid)) {
                return false;
            }
        } else if (is<Wait<Child, Pause>>(kind)) {
            const task = rowAt(tree.expressions, kind.task.expression.position).type;
            if (
                !closedType(program, task) ||
                !program.types.kind(task).same(kindTask) ||
                !program.types.argument(task, 0).same(type)
            ) {
                return false;
            }
        } else if (is<Prefix<Child>>(kind)) {
            const result = rowAt(tree.expressions, kind.result.expression.position);
            if (!result.type.same(type) && !interrupted(program, tree, kind.result.expression.position, stopped)) {
                return false;
            }
        } else if (is<FunctionValue<Child>>(kind)) {
            if (!functionValue(program, type, kind)) {
                return false;
            }
        } else if (is<TypeTest<Child>>(kind)) {
            if (!program.types.kind(type).same(kindBoolean)) {
                return false;
            }
            for (let j: uint32 = 0; j < rowCount(kind.types); j += 1) {
                if (!closedType(program, rowAt(kind.types, j))) {
                    return false;
                }
            }
        } else if (is<Cast<Child>>(kind)) {
            const delivery = kind.delivery;
            if (delivery !== null) {
                if (delivery.position >= program.rows.deliveries.count()) {
                    return false;
                }
                const rule = program.delivery(delivery);
                const base = rowAt(tree.expressions, kind.value.expression.position).type;
                if (!rule.seen.same(type) || !rule.concrete.same(base)) {
                    return false;
                }
            }
        } else if (is<Projection<Child>>(kind) && !projected(program, tree, type, kind, views.at(i))) {
            return false;
        }
    }
    return true;
}

function validAggregate(program: Program, value: AggregateConstant, id: ConstantId): boolean {
    const type = value.type;
    if (program.types.kind(type).same(kindArray)) {
        return true;
    } // Dense and sparse arrays share the zero check.
    if (program.types.kind(type).same(kindUnion)) {
        return activeType(program, type, id) !== null;
    }
    if (program.types.kind(type).same(kindList)) {
        const element = program.types.argument(type, 0);
        for (let i: uint32 = 0; i < value.components.count; i += 1) {
            if (!constantType(program, program.at(value.components, i), element)) {
                return false;
            }
        }
        return true;
    }
    const fields = program.fieldsOf(type);
    if (fields === null || fields.count !== value.components.count) {
        return false;
    }
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        if (!constantType(program, program.at(value.components, i), field.type)) {
            return false;
        }
    }
    return true;
}

export function validConstant(program: Program, value: Constant, id: ConstantId): boolean {
    const type = storedType(value);
    if (type.position >= program.types.count()) {
        return false;
    }
    const kind = program.types.kind(program.types.representation(type));
    if (is<TextConstant>(value)) {
        return kind.same(kindString);
    }
    if (is<ScalarConstant>(value)) {
        const domain = numeric(kind);
        const width: uint32 = domain === null ? (kind.same(kindBoolean) ? 1 : 32) : widthOf(domain);
        if (!value.value.bits.fits(width)) {
            return false;
        }
        if (kind.same(kindChar)) {
            const bits = value.value.bits;
            return value.value.kind.same(kindChar) && scalarValue(bits.word3);
        }
        return (kind.same(kindBoolean) || numeric(kind) !== null) && kind.same(value.value.kind);
    }
    if (is<AbsentConstant>(value)) {
        return kind.same(kindAbsence);
    }
    if (is<AggregateConstant>(value)) {
        return validAggregate(program, value, id);
    }
    if (is<FilledConstant>(value)) {
        return kind.same(kindArray);
    }
    if (!is<CallableConstant>(value)) {
        return false;
    }
    const key = value.target;
    if (is<Id<InstanceKey>>(key)) {
        return key.position < program.instances() && matchesCallable(program, type, program.instance(key).signature);
    }
    return key.position < program.externals() && matchesCallable(program, type, program.external(key).signature);
}

export function validDeclarations(program: Program): boolean {
    if (!program.rows.indexed()) {
        return false;
    }
    for (let i: uint32 = 0; i < program.constants(); i += 1) {
        const row = program.constant(new Id<ModuleConstantKey>(i));
        if (!program.validOrigin(row.origin) || row.module.position >= program.modules()) {
            return false;
        }
        if (!constantType(program, row.value, row.type)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < program.rows.fields.count(); i += 1) {
        const field = program.field(new Id<Field>(i));
        if (field.type.position >= program.types.count() || !mode(field.content)) {
            return false;
        }
        if (field.origin !== null && !program.validOrigin(field.origin)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < program.rows.classes.count(); i += 1) {
        const row = program.rows.classes.at(new Id<ClassLayout>(i));
        if (!program.validOrigin(row.origin) || row.type.position >= program.types.count()) {
            return false;
        }
        if (row.form.category !== null) {
            const end = program.rows.cleanup(row.type);
            if (end !== null && end.hook !== null) {
                return false;
            }
        }
    }
    for (let i: uint32 = 0; i < program.rows.interfaces.count(); i += 1) {
        const row = program.rows.interfaces.at(new Id<InterfaceLayout>(i));
        if (!program.validOrigin(row.origin) || row.type.position >= program.types.count()) {
            return false;
        }
        for (let slot: uint32 = 0; slot < row.requirements.count; slot += 1) {
            const id = program.at(row.requirements, slot);
            if (id.position >= program.rows.requirements.count()) {
                return false;
            }
            const signature = program.requirement(id).signature;
            if (!signature.receiver || !validSignature(program, signature)) {
                return false;
            }
            if (!program.input(program.at(signature.inputs, 0)).type.same(row.type)) {
                return false;
            }
        }
    }
    return true;
}
