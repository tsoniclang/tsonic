import { Id } from "../../base/identity/id.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Types } from "../../types/formation/formation.js";
import type { TemplateTypes, Body } from "../../core/bodies/body.js";
import { BindingRef, ExpressionRef, StatementRef } from "../../core/bodies/structure.js";
import {
    Call,
    type ExpressionKind,
    type SharedField,
    type ArmValue,
    Construct,
    Element,
    Field,
    Initializer,
    Literal,
    Projection,
    Read,
    ThroughLoan,
} from "../../core/bodies/expressions.js";
import { type StatementKind, Declare, Evaluate, ReturnValue, Sequence, Store } from "../../core/bodies/statements.js";
import { ListAction, MachineTarget, Resize } from "../../core/operations/machine.js";
import type { InstanceId, InstanceKey } from "../../core/storage/key.js";
import { is, type borrow, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { kindList, kindNominal, kindVariable } from "../../types/domains/domains.js";
import { sameTypeId, type TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import {
    ConstructorBody,
    Host,
    Ordinary,
    type Target,
    type Binding,
    type Storage,
    type Definition,
    type Expression,
    type Invocation,
    type SelectedBody,
    type Signature,
    type Statement,
} from "./control/bodies.js";
import type { Use, Suspension, ItemDelivery } from "./control/events.js";
import type { Selection } from "./control/select.js";
import { support, events, uses } from "./equivalence.js";
import { location, points } from "./control/cleanup.js";

function bindings(a: Binding, b: Binding): boolean {
    const x: borrow<Storage> = a.storage;
    const y: borrow<Storage> = b.storage;
    const l = x.list;
    const r = y.list;
    if (l === null || r === null) {
        if (l !== null || r !== null) {
            return false;
        }
    } else if (
        l.lengthChange !== r.lengthChange ||
        l.capacity !== r.capacity ||
        l.removal !== r.removal ||
        l.readProjection !== r.readProjection ||
        l.changeProjection !== r.changeProjection ||
        l.readInput !== r.readInput
    ) {
        return false;
    }
    return (
        sameTypeId(a.declared, b.declared) &&
        x.changedAfterCapture === y.changedAfterCapture &&
        x.movesOutOfCapture === y.movesOutOfCapture &&
        a.mode.same(b.mode) &&
        a.mutable === b.mutable &&
        a.scope.position === b.scope.position &&
        a.lendInitial === b.lendInitial &&
        a.supplier === null &&
        b.supplier === null &&
        x.addressRequired === y.addressRequired &&
        x.replacesInput === y.replacesInput &&
        x.storedLoan === y.storedLoan &&
        x.interfaceLoan === y.interfaceLoan &&
        x.sharedCell === y.sharedCell &&
        !x.captured &&
        !y.captured &&
        x.conditional === y.conditional &&
        x.partial === y.partial &&
        !x.suspended &&
        !y.suspended &&
        x.escapes === y.escapes &&
        x.directCallOnly === y.directCallOnly &&
        x.readOnlyInput === y.readOnlyInput &&
        x.requiresBacking === y.requiresBacking &&
        support(x.support, y.support)
    );
}

function signature(a: Signature, b: Signature): boolean {
    const x = a.result;
    const y = b.result;
    if (
        a.fails !== b.fails ||
        !x.mode.same(y.mode) ||
        !x.origins.same(y.origins) ||
        x.storedLoan !== y.storedLoan ||
        x.interfaceLoan !== y.interfaceLoan ||
        rowCount(a.captures) !== 0 ||
        rowCount(b.captures) !== 0 ||
        rowCount(a.implicit) !== 0 ||
        rowCount(b.implicit) !== 0 ||
        rowCount(a.homes) !== rowCount(b.homes) ||
        rowCount(a.parameters) !== rowCount(b.parameters)
    ) {
        return false;
    }
    const l = a.receiver;
    const r = b.receiver;
    if (l === null ? r !== null : r === null || l.position !== r.position) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.parameters); i += 1) {
        if (rowAt(a.parameters, i).position !== rowAt(b.parameters, i).position) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(a.homes); i += 1) {
        const one = rowAt(a.homes, i);
        const two = rowAt(b.homes, i);
        if (one.input.position !== two.input.position || one.home.position !== two.home.position) {
            return false;
        }
    }
    return true;
}

function statement(a: Statement, b: Statement, first: TypeId, second: TypeId): boolean {
    if (a.reachable !== b.reachable || a.counted !== null || b.counted !== null) {
        return false;
    }
    const x: borrow<StatementKind<Use, Suspension, ItemDelivery>> = a.kind;
    const y: borrow<StatementKind<Use, Suspension, ItemDelivery>> = b.kind;
    // The constructor's implicit return belongs to its enclosing sequence.
    if (!events(a.events, b.events, first, second)) {
        return false;
    }
    if (is<Sequence>(x) && is<Sequence>(y)) {
        if (x.scope.position !== y.scope.position || rowCount(x.children) !== rowCount(y.children)) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(x.children); i += 1) {
            if (rowAt(x.children, i).position !== rowAt(y.children, i).position) {
                return false;
            }
        }
        return points(x.enter, y.enter) && points(x.fallthrough, y.fallthrough);
    }
    if (is<ReturnValue<Use>>(x) && is<ReturnValue<Use>>(y)) {
        return uses(x.value, y.value) && points(x.install, y.install) && points(x.leave, y.leave);
    }
    if (is<Store<Use>>(x) && is<Store<Use>>(y)) {
        return (
            x.condition === null &&
            y.condition === null &&
            x.previous === null &&
            y.previous === null &&
            uses(x.place, y.place) &&
            uses(x.value, y.value) &&
            points(x.install, y.install) &&
            points(x.replace, y.replace)
        );
    }
    if (is<Declare<Use>>(x) && is<Declare<Use>>(y)) {
        return (
            x.binding.position === y.binding.position && uses(x.initial, y.initial) && points(x.complete, y.complete)
        );
    }
    return is<Evaluate<Use>>(x) && is<Evaluate<Use>>(y) && uses(x.value, y.value);
}

function projection(a: Projection<Use>, b: Projection<Use>): boolean {
    if (!points(a.acquire, b.acquire) || !uses(a.base, b.base)) {
        return false;
    }
    const x: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = a.part;
    const y: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = b.part;
    if (is<Field>(x)) {
        return is<Field>(y) && x.position === y.position;
    }
    if (is<Element<Use>>(x)) {
        return is<Element<Use>>(y) && uses(x.selector, y.selector) && points(x.bounds, y.bounds);
    }
    return is<ThroughLoan>(x) && is<ThroughLoan>(y);
}

function construct(a: Construct<Use>, b: Construct<Use>): boolean {
    if (
        a.receiver.position !== b.receiver.position ||
        !points(a.complete, b.complete) ||
        rowCount(a.parts) !== rowCount(b.parts)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.parts); i += 1) {
        const x = rowAt(a.parts, i);
        const y = rowAt(b.parts, i);
        if (
            !is<Initializer<Use>>(x) ||
            !is<Initializer<Use>>(y) ||
            x.position !== y.position ||
            !points(x.install, y.install) ||
            !uses(x.value, y.value)
        ) {
            return false;
        }
    }
    return true;
}

function call(a: Call<Use, Invocation>, b: Call<Use, Invocation>): boolean {
    if (
        !points(a.handoff, b.handoff) ||
        !points(a.invoke, b.invoke) ||
        !points(a.bounds, b.bounds) ||
        a.callee !== null ||
        b.callee !== null ||
        !uses(a.receiver, b.receiver) ||
        rowCount(a.inputs) !== rowCount(b.inputs)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.inputs); i += 1) {
        if (!uses(rowAt(a.inputs, i), rowAt(b.inputs, i))) {
            return false;
        }
    }
    const x: borrow<Invocation> = a.target;
    const y: borrow<Invocation> = b.target;
    if (
        !is<Host>(x.domain) ||
        !is<Host>(y.domain) ||
        x.device !== null ||
        y.device !== null ||
        x.scopedWorker !== null ||
        y.scopedWorker !== null ||
        x.retainsTask ||
        y.retainsTask ||
        x.fails !== y.fails ||
        x.requiresExecutor !== y.requiresExecutor ||
        x.acknowledged !== y.acknowledged ||
        rowCount(x.suppliers) !== rowCount(y.suppliers)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(x.suppliers); i += 1) {
        const one = rowAt(x.suppliers, i);
        const two = rowAt(y.suppliers, i);
        if (one === null || two === null || rowCount(one) !== 0 || rowCount(two) !== 0) {
            return false;
        }
    }
    return true;
}

export class Comparison {
    private readonly program: borrow<Program, program>;
    private readonly selected: borrow<Selection, selected>;
    private readonly layouts: borrow<Uint32Vector, layouts>;
    private readonly routines: borrow<Uint32Vector, routines>;

    constructor(program: Program, selected: Selection, layouts: Uint32Vector, routines: Uint32Vector) {
        this.program = program;
        this.selected = selected;
        this.layouts = layouts;
        this.routines = routines;
    }

    private parameter(a: TypeId, b: TypeId): boolean {
        return !this.selected.facts.hasDuty(a) && !this.selected.facts.hasDuty(b);
    }

    // The source type owns the role of each argument. A closed id alone cannot
    // distinguish a fixed type from a parameter instantiated with that type.
    private type(source: TypeId | null, a: TypeId, b: TypeId): boolean {
        if (a.same(b)) {
            return true;
        }
        if (source === null) {
            return false;
        }
        const types: borrow<Types> = this.program.types;
        const kind = types.kind(source);
        if (kind.same(kindVariable)) {
            return this.parameter(a, b);
        }
        if (!kind.same(types.kind(a)) || !kind.same(types.kind(b))) {
            return false;
        }
        if (kind.same(kindNominal)) {
            if (
                this.layouts.at(a.position) !== this.layouts.at(b.position) ||
                !types.nominalOwner(source).same(types.nominalOwner(a))
            ) {
                return false;
            }
        } else if (!kind.same(kindList)) {
            return false;
        }
        const count = types.argumentCount(source);
        if (types.argumentCount(a) !== count || types.argumentCount(b) !== count) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (!this.type(types.argument(source, i), types.argument(a, i), types.argument(b, i))) {
                return false;
            }
        }
        return true;
    }

    layout(first: TypeId, second: TypeId): boolean {
        const a = this.program.classLayout(first);
        const b = this.program.classLayout(second);
        if (
            a === null ||
            b === null ||
            a.fields.count !== b.fields.count ||
            a.form.reference !== b.form.reference ||
            a.form.compares !== b.form.compares ||
            a.form.external !== null ||
            b.form.external !== null ||
            a.form.category !== null ||
            b.form.category !== null ||
            a.form.device ||
            b.form.device ||
            a.form.runtime !== null ||
            b.form.runtime !== null ||
            a.requiresFinish ||
            b.requiresFinish ||
            this.selected.facts.hasDuty(first) ||
            this.selected.facts.hasDuty(second)
        ) {
            return false;
        }
        const types: borrow<Types> = this.program.types;
        if (types.argumentCount(first) !== types.argumentCount(second)) {
            return false;
        }
        for (let i: uint32 = 0; i < types.argumentCount(first); i += 1) {
            if (!this.parameter(types.argument(first, i), types.argument(second, i))) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < a.fields.count; i += 1) {
            const l = this.program.at(a.fields, i);
            const r = this.program.at(b.fields, i);
            const x = this.program.field(l);
            const y = this.program.field(r);
            const open = x.declared;
            const other = y.declared;
            if (
                open === null ||
                other === null ||
                !open.same(other) ||
                !x.step.same(y.step) ||
                !x.content.same(y.content) ||
                x.frozen !== y.frozen ||
                x.restricted !== y.restricted ||
                this.selected.independentField(l) !== this.selected.independentField(r) ||
                !this.type(open, x.type, y.type)
            ) {
                return false;
            }
        }
        return true;
    }

    private invocation(open: InstanceKey | null, a: Invocation, b: Invocation): boolean {
        const x: borrow<Target> = a.target;
        const y: borrow<Target> = b.target;
        if (is<MachineTarget>(x) && is<MachineTarget>(y)) {
            const left = x.operation;
            const right = y.operation;
            if (!is<ListAction>(left) || !is<ListAction>(right)) {
                return false;
            }
            const action = left.action;
            return !is<Resize>(action) && action.same(right.action);
        }
        if (
            !is<Id<InstanceKey>>(x) ||
            !is<Id<InstanceKey>>(y) ||
            this.routines.at(x.position) !== this.routines.at(y.position)
        ) {
            return false;
        }
        if (open === null) {
            return false;
        }
        const l = this.program.instance(x).application;
        const r = this.program.instance(y).application;
        const owner = open.owner;
        const one = l.owner;
        const two = r.owner;
        if (
            owner === null ? one !== null || two !== null : one === null || two === null || !this.type(owner, one, two)
        ) {
            return false;
        }
        if (open.actuals.count !== l.actuals.count || open.actuals.count !== r.actuals.count) {
            return false;
        }
        for (let i: uint32 = 0; i < open.actuals.count; i += 1) {
            if (
                !this.type(
                    this.program.types.argument(open.actuals, i),
                    this.program.at(l.actuals, i),
                    this.program.at(r.actuals, i),
                )
            ) {
                return false;
            }
        }
        return true;
    }

    private expression(open: TemplateTypes, i: uint32, a: Expression, b: Expression): boolean {
        if (
            a.reachable !== b.reachable ||
            a.narrowing !== null ||
            b.narrowing !== null ||
            a.kernel !== null ||
            b.kernel !== null ||
            a.deviceLayout !== null ||
            b.deviceLayout !== null ||
            !this.type(open.expressions.at(i), a.type, b.type) ||
            !location(a.place, b.place) ||
            !events(a.events, b.events, null, null)
        ) {
            return false;
        }
        const x: borrow<ExpressionKind<Use, Invocation, Suspension>> = a.kind;
        const y: borrow<ExpressionKind<Use, Invocation, Suspension>> = b.kind;
        if (is<Read>(x) && is<Read>(y)) {
            const l = x.root;
            const r = y.root;
            if (!points(x.acquire, y.acquire)) {
                return false;
            }
            return is<BindingRef>(l) ? is<BindingRef>(r) && l.position === r.position : !is<BindingRef>(r) && l.same(r);
        }
        if (is<Projection<Use>>(x) && is<Projection<Use>>(y)) {
            return projection(x, y);
        }
        if (is<Call<Use, Invocation>>(x) && is<Call<Use, Invocation>>(y)) {
            return call(x, y) && this.invocation(rowAt(open.calls, i), x.target, y.target);
        }
        if (is<Construct<Use>>(x) && is<Construct<Use>>(y)) {
            return construct(x, y);
        }
        return is<Literal>(x) && is<Literal>(y) && x.constant.same(y.constant) && points(x.install, y.install);
    }

    private header(a: SelectedBody, b: SelectedBody): boolean {
        const l: borrow<Definition> = a.definition;
        const r: borrow<Definition> = b.definition;
        const x = l.owner;
        const y = r.owner;
        if (x === null ? y !== null : y === null || this.layouts.at(x.position) !== this.layouts.at(y.position)) {
            return false;
        }
        if (rowCount(l.actuals) !== rowCount(r.actuals)) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(l.actuals); i += 1) {
            if (!this.parameter(rowAt(l.actuals, i), rowAt(r.actuals, i))) {
                return false;
            }
        }
        const u = a.form;
        const v = b.form;
        return (
            ((is<Ordinary>(u) && is<Ordinary>(v)) ||
                (is<ConstructorBody>(u) && is<ConstructorBody>(v) && u.receiver.position === v.receiver.position)) &&
            !a.canSuspend &&
            !b.canSuspend &&
            a.sameCleanup(b) &&
            signature(a.signature, b.signature)
        );
    }

    routine(first: InstanceId, second: InstanceId): boolean {
        const code: borrow<Body> = this.program.instance(first).code.body;
        const other: borrow<Body> = this.program.instance(second).code.body;
        const open: borrow<TemplateTypes | null> = code.rows.template;
        const original: borrow<TemplateTypes | null> = other.rows.template;
        if (open === null || original === null || open.owner.serial !== original.owner.serial) {
            return false;
        }
        const a = this.selected.body(first.position, new Host());
        const b = this.selected.body(second.position, new Host());
        if (!this.header(a, b) || !this.type(open.result, a.signature.result.type, b.signature.result.type)) {
            return false;
        }
        if (code.inputs.count !== other.inputs.count) {
            return false;
        }
        for (let i: uint32 = 0; i < code.inputs.count; i += 1) {
            if (this.selected.independentInput(a.number, i) !== this.selected.independentInput(b.number, i)) {
                return false;
            }
        }
        const tree = code.structure();
        const next = other.structure();
        const count = rowCount(tree.bindings);
        if (
            rowCount(next.bindings) !== count ||
            rowCount(a.bindings) !== rowCount(b.bindings) ||
            rowCount(tree.statements) !== rowCount(next.statements) ||
            rowCount(tree.expressions) !== rowCount(next.expressions)
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(a.bindings); i += 1) {
            const x = rowAt(a.bindings, i);
            const y = rowAt(b.bindings, i);
            if (!bindings(x, y) || !this.type(x.declared, x.type, y.type)) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const x = a.statement(new StatementRef(a.owner, i));
            const y = b.statement(new StatementRef(b.owner, i));
            if (!statement(x, y, a.signature.result.type, b.signature.result.type)) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const x = a.expression(new ExpressionRef(a.owner, i));
            const y = b.expression(new ExpressionRef(b.owner, i));
            if (!this.expression(open, i, x, y)) {
                return false;
            }
        }
        return true;
    }
}
