import { typed, spellable } from "./spelling.js";
import { Limits } from "./loading.js";
import { ownStruct } from "../class.js";
import { formKey, generic } from "../application.js";
import { Cleanup } from "@core/storage/layout";
import { type Operations } from "./operation.js";
import { PairIndex } from "@base/identity/pair-index";
import { Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { kindBoolean, kindChar, kindString } from "@types/domains/domains";
import { relationEqual, relationNotEqual } from "@types/domains/operators";
// Which bodies the program writes. All applications of a generic function share one body with its parameters. An
// application keeps a body of its own, with closed types, only where C# cannot write the shared one.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import {
    Call,
    type ExpressionKind,
    FunctionValue,
    Cast,
    Compare,
    Interpolate,
    Negate,
    Scalar,
} from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { ClosureKey, ExternalKey, InstanceKey, RequirementKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { DispatchSlot, Host, type Invocation, type SelectedBody, type Target } from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Definitions, Representatives } from "@program/targets/definitions";
import { Dependence, instanceTarget, Needs } from "@program/targets/parameters/dependence";
import { routineSubject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { independent } from "@program/targets/arrows";
import { writtenArrows } from "./arrows.js";
import type { AppliedPolicies } from "./applied.js";
import { Asking } from "./asking.js";
import type { OpenCall } from "./contracts.js";
import { Required, Caller } from "./required.js";
import { Written } from "../scopes.js";
import { StoredForms } from "./stored.js";

// What decides whether C# can write a body with its parameters.
class Forms {
    readonly natives: Operations;
    readonly required: Required;
    readonly stored: StoredForms;
    limits: Limits;

    constructor(program: Program, selected: Selection, definitions: Definitions, operations: owned<Operations>) {
        this.natives = move(operations);
        this.required = new Required(program, selected, definitions);
        this.stored = new StoredForms(program, selected, definitions);
        const policies = this.required.applied(program, selected, definitions);
        this.limits = new Limits(program, definitions, new Asking(program, selected, definitions, move(policies)));
    }
}

export class Routines {
    private readonly forms: Forms;
    readonly groups: Representatives;
    private readonly dependence: Dependence;
    // By instance: one if its body has closed types.
    private readonly closed: Uint32Vector;
    // By the first instance of a body: whether all its applications need the executor of the caller, or some of them.
    private readonly callers: Uint32Vector;
    // By arrow: the one that is written for it.
    private readonly arrows: Uint32Vector;
    // By instance: the place of its physical form among those of its function, and zero for the plain one.
    private readonly physical: Uint32Vector;

    constructor(program: Program, selected: Selection, definitions: Definitions, operations: owned<Operations>) {
        let forms = new Forms(program, selected, definitions, move(operations));
        const count = program.instances();
        let closed = zeros(count);
        let ranks = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<InstanceKey>(i);
            if (selected.facts.index.body(i)) {
                ranks.replace(i, rank(program, selected, id));
                if (!shared(program, selected, definitions, forms, id)) {
                    closed.replace(i, 1);
                }
            }
        }
        let groups = grouped(program, definitions, forms.stored, closed, ranks);
        while (separate(program, selected, groups, forms.stored, closed)) {
            groups = grouped(program, definitions, forms.stored, closed, ranks);
        }
        let needs = new Needs(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (closed.at(i) !== 0) {
                needs.close(i);
            }
            if (selected.facts.needsExecutor(i)) {
                needs.hide(i);
            }
        }
        const dependence = new Dependence(program, selected, definitions, move(needs));
        let moved = true;
        if (forms.limits.asking.choose(program, selected, definitions, dependence)) {
            closeMore(program, selected, definitions, forms, closed);
        }
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < count; i += 1) {
                if (closed.at(i) !== 0 || !selected.facts.index.body(i)) {
                    continue;
                }
                const id = new Id<InstanceKey>(i);
                const body = selected.body(i, new Host());
                const caller = new Caller(id, routineSubject(program, selected, id), body);
                if (callsClosed(program, definitions, caller, closed, dependence)) {
                    closed.replace(i, 1);
                    moved = true;
                }
            }
            if (!moved && forms.limits.asking.policies.refuse(closed)) {
                moved = true;
                closeMore(program, selected, definitions, forms, closed);
            }
            if (!moved && closedHooks(program, selected, definitions, closed, forms)) {
                moved = true;
                closeMore(program, selected, definitions, forms, closed);
            }
            if (!moved) {
                groups = grouped(program, definitions, forms.stored, closed, ranks);
                moved = separate(program, selected, groups, forms.stored, closed);
            }
        }
        this.physical = physicalForms(program, selected, forms.stored, closed);
        this.callers = callers(selected, groups, count);
        this.arrows = writtenArrows(program, selected, groups);
        this.forms = move(forms);
        this.groups = move(groups);
        this.dependence = move(dependence);
        this.closed = move(closed);
    }

    // The first application of a native operation that serves all of them.
    operation(target: Id<ExternalKey>): uint32 | null {
        return this.forms.natives.first(target);
    }

    omits(declaration: uint32, position: uint32): boolean {
        return this.forms.limits.omits(declaration, position);
    }

    // The fields of this struct stand in a box, because .NET refuses it together with other structs.
    boxed(type: TypeId): boolean {
        return this.forms.limits.boxed(type);
    }

    // The native form of this type can be written with its parameters.
    spells(program: Program, definitions: Definitions, written: Written): boolean {
        return spellable(program, definitions, this.forms.limits, written);
    }

    // The function of an interface that the type of a value answers, in a body with parameters.
    requirement(program: Program, source: Definitions, id: Id<InstanceKey>, ref: ExpressionRef): RequirementKey | null {
        const key = source.requirement(id, ref);
        if (key === null || this.forms.required.member(program, key) === null) {
            return null;
        }
        return key;
    }

    // Its member in a policy. The chosen functions have the numbers before.
    member(program: Program, key: RequirementKey): uint32 {
        const number = this.forms.required.member(program, key);
        if (number === null) {
            throw new Error("A function of an interface without a member");
        }
        return this.closed.count() + 1 + number;
    }

    // The call that names the parameters of such a member. Null if it has only the own type.
    openCall(member: uint32): borrow<OpenCall | null, this> {
        const count = this.closed.count();
        return member <= count ? null : this.forms.required.open(member - count - 1);
    }

    // The function that stands for such a member. Null for the member of a chosen function.
    sample(member: uint32): Id<InstanceKey> | null {
        const count = this.closed.count();
        return member <= count ? null : this.forms.required.samples[member - count - 1];
    }

    // The classes with one policy for all their applications.
    policies(): borrow<AppliedPolicies, this> {
        return this.forms.limits.asking.policies;
    }

    // The place of such a member among those of the interfaces.
    answering(member: uint32): uint32 {
        return member - this.closed.count() - 1;
    }

    // The function with which this type answers.
    answer(type: TypeId, member: uint32): uint32 | null {
        return this.forms.required.answer(type, member - this.closed.count() - 1);
    }

    hooked(program: Program, definitions: Definitions, type: TypeId): boolean {
        return this.forms.limits.hooks.contains(formKey(program, definitions, type));
    }

    // The number of the body that is written for this one.
    first(number: uint32): uint32 {
        const count = this.closed.count();
        if (number < count) {
            return this.groups.routine(new Id<InstanceKey>(number)).position;
        }
        return number - count < this.arrows.count() ? count + this.arrows.at(number - count) : number;
    }

    // One body serves all applications, so it takes the executor if one of them needs it.
    needsExecutor(selected: Selection, number: uint32): boolean {
        return number < this.callers.count()
            ? this.callers.at(this.first(number)) !== 0
            : selected.facts.needsExecutor(number);
    }

    // Some applications do not need it, and their callers can have none.
    optionalExecutor(number: uint32): boolean {
        return number < this.callers.count() && this.callers.at(this.first(number)) === someNeed;
    }

    open(number: uint32): boolean {
        return number < this.closed.count() && this.closed.at(number) === 0;
    }

    // The first application of a function that has one body for each type, such as hash<K>(key: K). Null for any other.
    chosen(target: Id<InstanceKey>): Id<InstanceKey> | null {
        const first = this.dependence.first(target);
        return this.dependence.chosen(first) ? first : null;
    }

    // What the name of a second physical form adds: Deref gives a ref, DerefLoan gives a Loan that an object can keep.
    suffix(number: uint32): string {
        const place = number < this.physical.count() ? this.physical.at(number) : 0;
        return place === 0 ? "" : place === 1 ? "Loan" : `Loan${place}`;
    }

    // Whether the body is for one application only, although its function or its class has parameters.
    applied(body: SelectedBody): boolean {
        const generic = rowCount(body.definition.actuals) !== 0 || body.definition.owner !== null;
        return generic && body.number < this.closed.count() && this.closed.at(body.number) !== 0;
    }

    // A body for one application of a generic class stands beside its struct.
    separate(body: SelectedBody): boolean {
        return body.definition.owner !== null && this.closed.count() > body.number && this.closed.at(body.number) !== 0;
    }

    body(selected: Selection, number: uint32): borrow<SelectedBody, this | selected> {
        return number < this.closed.count()
            ? this.groups.implementation(selected, this.groups.routine(new Id<InstanceKey>(number)))
            : selected.body(this.first(number), new Host());
    }
}

const someNeed: uint32 = 2;

function callers(selected: Selection, groups: Representatives, count: uint32): Uint32Vector {
    let needs = zeros(count);
    let without = zeros(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const first = groups.routine(new Id<InstanceKey>(i)).position;
        if (selected.facts.needsExecutor(i)) {
            needs.replace(first, 1);
        } else {
            without.replace(first, 1);
        }
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (needs.at(i) !== 0 && without.at(i) !== 0) {
            needs.replace(i, someNeed);
        }
    }
    return move(needs);
}

function physicalForms(program: Program, selected: Selection, stored: StoredForms, closed: Uint32Vector): Uint32Vector {
    let places = zeros(closed.count());
    let known = new PairIndex();
    let counts = new Map<uint32, uint32>();
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let i: uint32 = 0; i < closed.count(); i += 1) {
            const form = stored.at(i);
            const declaration = written(program, selected, i, closed);
            if (declaration === null || (form === 0) !== (pass === 0)) {
                continue;
            }
            const next = counts.get(declaration) ?? 0;
            const prior = known.insert(declaration, form, next);
            if (prior === null) {
                counts.set(declaration, next + 1);
            }
            places.replace(i, prior ?? next);
        }
    }
    return move(places);
}

function grouped(
    program: Program,
    definitions: Definitions,
    stored: StoredForms,
    closed: Uint32Vector,
    ranks: Uint32Vector,
): Representatives {
    let keys = zeros(closed.count());
    for (let i: uint32 = 0; i < closed.count(); i += 1) {
        if (closed.at(i) !== 0) {
            keys.replace(i, i + 1);
        } else if (stored.at(i) !== 0) {
            keys.replace(i, closed.count() + stored.at(i));
        }
    }
    const types = program.types.count();
    return definitions.refine(zeros(types), keys, zeros(types), ranks);
}

// Declarations that are new among those whose cleanup has closed bodies.
function closedHooks(
    program: Program,
    selected: Selection,
    definitions: Definitions,
    closed: mut<Uint32Vector>,
    forms: mut<Forms>,
): boolean {
    let changed = false;
    let firsts = new PairIndex();
    let several = new Set<uint32>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.open(type) || !ownStruct(program, type) || !generic(program, definitions, type)) {
            continue;
        }
        const cleanup = program.cleanup(type);
        const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
        if (hook === null) {
            continue;
        }
        const number = selected.facts.bodies.instance(hook);
        if (number >= closed.count() || !selected.facts.index.body(number)) {
            continue;
        }
        const key = formKey(program, definitions, type);
        // The one End of a struct calls one body. Two physical forms need the type parameter for the end too.
        const form = forms.stored.at(number);
        const first = firsts.insert(key, 0, form);
        if (first !== null && first !== form) {
            several.insert(key);
        }
        if (closed.at(number) !== 0 && forms.limits.hooks.insert(key)) {
            changed = true;
        }
    }
    for (let i: uint32 = 0; i < program.types.count() && several.len() !== 0; i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.open(type) || !ownStruct(program, type) || !generic(program, definitions, type)) {
            continue;
        }
        const cleanup = program.cleanup(type);
        const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
        if (hook === null || !several.contains(formKey(program, definitions, type))) {
            continue;
        }
        const number = selected.facts.bodies.instance(hook);
        if (number < closed.count() && closed.at(number) === 0 && selected.facts.index.body(number)) {
            closed.replace(number, 1);
            changed = true;
        }
    }
    return changed;
}

// A caller with a parameter cannot name one of several bodies, so the applications of such a function are closed. Its
// physical forms are no choice of the caller, because a caller has the forms of the functions that it calls.
function separate(
    program: Program,
    selected: Selection,
    groups: Representatives,
    stored: StoredForms,
    closed: mut<Uint32Vector>,
): boolean {
    let firsts = new PairIndex();
    let several = new PairIndex();
    for (let i: uint32 = 0; i < closed.count(); i += 1) {
        const declaration = written(program, selected, i, closed);
        if (declaration !== null) {
            const group = groups.routine(new Id<InstanceKey>(i)).position;
            const first = firsts.insert(declaration, stored.at(i), group);
            if (first !== null && first !== group) {
                several.insert(declaration, stored.at(i), 1);
            }
        }
    }
    let changed = false;
    for (let i: uint32 = 0; i < closed.count(); i += 1) {
        const declaration = written(program, selected, i, closed);
        if (declaration !== null && several.lookup(declaration, stored.at(i)) !== null) {
            closed.replace(i, 1);
            changed = true;
        }
    }
    return changed;
}

// The declaration of a body with parameters.
function written(program: Program, selected: Selection, number: uint32, closed: Uint32Vector): uint32 | null {
    if (!selected.facts.index.body(number) || closed.at(number) !== 0) {
        return null;
    }
    const id = new Id<InstanceKey>(number);
    return routineSubject(program, selected, id).count === 0 ? null : program.instance(id).origin.node.position;
}

// A limit is new, so bodies that could be written with their parameters before may need closed types.
function closeMore(
    program: Program,
    selected: Selection,
    definitions: Definitions,
    forms: Forms,
    closed: mut<Uint32Vector>,
): void {
    for (let i: uint32 = 0; i < closed.count(); i += 1) {
        const open = closed.at(i) === 0 && selected.facts.index.body(i);
        if (open && !shared(program, selected, definitions, forms, new Id<InstanceKey>(i))) {
            closed.replace(i, 1);
        }
    }
}

// The body with the most exits and ends comes first. It has every step that one of the others needs.
function rank(program: Program, selected: Selection, id: Id<InstanceKey>): uint32 {
    const subject = routineSubject(program, selected, id);
    let missing: uint32 = 0;
    for (let i: uint32 = 0; i < subject.count; i += 1) {
        if (!selected.facts.hasDuty(subject.actual(program, i))) {
            missing += 1;
        }
    }
    return selected.body(id.position, new Host()).signature.fails ? missing * 2 : missing * 2 + 1;
}

function shared(
    program: Program,
    selected: Selection,
    source: Definitions,
    forms: Forms,
    id: Id<InstanceKey>,
): boolean {
    const limits: borrow<Limits> = forms.limits;
    const subject = routineSubject(program, selected, id);
    if (subject.count === 0) {
        return true;
    }
    for (let i: uint32 = 0; i < subject.count; i += 1) {
        if (!typed(program, subject.actual(program, i))) {
            return false;
        }
    }
    const body = selected.body(id.position, new Host());
    const caller = new Caller(id, subject, body);
    if (!spellable(program, source, limits, new Written(source.result(id), body.signature.result.type, 0))) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        if (!spellable(program, source, limits, new Written(row.declared, row.type, 0))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        if (!row.reachable) {
            continue;
        }
        if (
            !spellable(program, source, limits, new Written(source.expression(id, ref), row.type, 0)) ||
            !answered(program, source, forms.required, id, ref) ||
            computes(program, source, caller, ref) ||
            !callable(program, source, caller, ref, forms.natives) ||
            composes(program, source, limits, caller, ref)
        ) {
            return false;
        }
    }
    return true;
}

// Whether the body gives Wrap<K> to a parameter whose policy has more than copy and end.
function composes(program: Program, source: Definitions, limits: Limits, caller: Caller, ref: ExpressionRef): boolean {
    const target = instanceTarget(caller.body.expression(ref).kind);
    const key = target === null ? null : source.call(caller.id, ref);
    return target !== null && key !== null && limits.asking.call(program, target, key);
}

// A function of an interface is a member of the policies, or the body stays closed.
function answered(
    program: Program,
    source: Definitions,
    required: Required,
    id: Id<InstanceKey>,
    ref: ExpressionRef,
): boolean {
    const key = source.requirement(id, ref);
    return key === null || required.member(program, key) !== null;
}

// A policy has one member for the equality of its type. Every other operation on a parameter needs the closed type.
function computes(program: Program, source: Definitions, caller: Caller, ref: ExpressionRef): boolean {
    const id = caller.id;
    const body: borrow<SelectedBody> = caller.body;
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
    if (is<Compare<Use>>(kind)) {
        const left = bare(program, source, id, kind.left.expression);
        const right = bare(program, source, id, kind.right.expression);
        if (!left && !right) {
            return false;
        }
        const equality = kind.relation.same(relationEqual) || kind.relation.same(relationNotEqual);
        return !left || !right || !equality || !plainEquality(program, body.expression(kind.left.expression).type);
    }
    if (is<Scalar<Use>>(kind)) {
        const right: borrow<Use | null> = kind.right;
        return (
            bare(program, source, id, kind.left.expression) ||
            (right !== null && bare(program, source, id, right.expression))
        );
    }
    if (is<Negate<Use>>(kind)) {
        return bare(program, source, id, kind.value.expression);
    }
    if (is<Cast<Use>>(kind)) {
        // I(code - 48) needs the closed type too.
        return (
            kind.numeric !== null &&
            (bare(program, source, id, kind.value.expression) || bare(program, source, id, ref))
        );
    }
    if (is<Interpolate<Use>>(kind)) {
        for (let i: uint32 = 0; i < rowCount(kind.parts); i += 1) {
            if (bare(program, source, id, rowAt(kind.parts, i).expression)) {
                return true;
            }
        }
    }
    return false;
}

// A value whose type is a parameter itself.
function bare(program: Program, source: Definitions, id: Id<InstanceKey>, ref: ExpressionRef): boolean {
    const declared = source.expression(id, ref);
    return declared !== null && is<Variable>(program.types.at(declared).shape);
}

// Numbers, characters, texts and truth values are equal by `==`.
function plainEquality(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return kind.numeric() || kind.same(kindBoolean) || kind.same(kindChar) || kind.same(kindString);
}

// A native function and an interface have one closed bridge for each signature. A nested function is written once for
// each application of the outer one. A function value is called through its class, which the parameters name.
function callable(
    program: Program,
    source: Definitions,
    caller: Caller,
    ref: ExpressionRef,
    operations: Operations,
): boolean {
    const id = caller.id;
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = caller.body.expression(ref).kind;
    if (is<FunctionValue<Use>>(kind)) {
        const arrow = kind.functionId;
        return is<Id<ClosureKey>>(arrow) && !dependent(program, source, id, ref) && independent(program, arrow);
    }
    if (!is<Call<Use, Invocation>>(kind)) {
        return true;
    }
    const target: borrow<Target> = kind.target.target;
    if (!is<Id<ExternalKey> | Id<ClosureKey> | DispatchSlot>(target)) {
        return true;
    }
    if (is<Id<ExternalKey>>(target) && operations.first(target) !== null) {
        return true;
    }
    if (dependent(program, source, id, ref)) {
        return false;
    }
    const callee: borrow<Use | null> = kind.callee;
    const receiver: borrow<Use | null> = kind.receiver;
    if (callee !== null && dependent(program, source, id, callee.expression)) {
        return false;
    }
    if (receiver !== null && dependent(program, source, id, receiver.expression)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(kind.inputs); i += 1) {
        if (dependent(program, source, id, rowAt(kind.inputs, i).expression)) {
            return false;
        }
    }
    return true;
}

function dependent(program: Program, source: Definitions, id: Id<InstanceKey>, ref: ExpressionRef): boolean {
    const declared = source.expression(id, ref);
    return declared !== null && program.types.open(declared);
}

function callsClosed(
    program: Program,
    source: Definitions,
    caller: Caller,
    closed: Uint32Vector,
    dependence: Dependence,
): boolean {
    const id = caller.id;
    const subject = caller.subject;
    if (subject.count === 0) {
        return false;
    }
    const body: borrow<SelectedBody> = caller.body;
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        const target = row.reachable ? instanceTarget(row.kind) : null;
        if (target === null || closed.at(target.position) === 0 || source.requirement(id, ref) !== null) {
            continue;
        }
        const key = source.call(id, ref);
        if (key === null) {
            return true;
        }
        if (
            dependence.chosen(dependence.first(target)) &&
            subject.position(program, program.types.argument(key.actuals, 0)) !== null
        ) {
            continue;
        }
        const owner = key.owner;
        if (owner !== null && program.types.open(owner)) {
            return true;
        }
        for (let j: uint32 = 0; j < key.actuals.count; j += 1) {
            if (program.types.open(program.types.argument(key.actuals, j))) {
                return true;
            }
        }
    }
    return false;
}
