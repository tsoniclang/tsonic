import { type borrow, type ImplicitlyCopyable, is, move, Error, type mut, type uint32 } from "../../platform/core.js";
import {
    ArrayType,
    TypeApplication,
    GroupedType,
    IntersectionType,
    Entry,
    UnionType,
    FunctionType,
    TypeSequence,
} from "../../syntax/nodes/type-syntax.js";
import {
    type Primitive,
    primitiveVoidType,
    primitiveBooleanType,
    primitiveStringType,
    primitiveNeverType,
    primitiveNullType,
    openExtent,
    StaticAtom,
} from "../../syntax/tokens/leaves.js";
import {
    routineMethod,
    routineRequirement,
    sequenceEntries,
    sequenceRecord,
} from "../../syntax/tokens/declaration-roles.js";
import { Parameter, Routine } from "../../syntax/nodes/declaration.js";
import { parameters as inputRange } from "../../names/bindings/inputs.js";
import {
    type TypeId,
    type TypeRow,
    type Input,
    mutablePassing,
    ownedPassing,
    readPassing,
    type PassingMode,
    ParameterList,
    type TypeList,
} from "../../types/rows/type-rows.js";
import { Id } from "../../base/identity/id.js";
import {
    issueAST05,
    issueBOUND01,
    issueKIND01,
    issueSIG01,
    issueSIG08,
    issueSUSPEND01,
} from "../../diagnostics/codes.js";
import {
    kindAbsence,
    kindArray,
    kindAsyncSequence,
    kindBoolean,
    kindCallable,
    kindInterface,
    kindList,
    kindNever,
    kindSequence,
    kindSlice,
    kindString,
    kindTask,
    kindUInt32,
    kindVoid,
} from "../../types/domains/domains.js";
import { conventionRoot, LoanPositions, CallableOrigins, resultBinding } from "./origins.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import type { StaticInput } from "../../names/declarations/symbol.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import { suspensionOf } from "../../syntax/nodes/production.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import {
    armPosition,
    inputPosition,
    lentPosition,
    sized,
    ValueRequirements,
} from "../../types/relations/requirements.js";

// A binary slot is static. For a named requirement only the literal
// this: void marker drops the receiver. Both preserve the implementing self.
export function staticRequirement(bindings: Bindings, definition: NodeId): boolean {
    const syntax = bindings.syntax();
    const data = syntax.production(definition);
    if (!is<Routine>(data) || !data.modifiers.role.same(routineRequirement)) {
        return false;
    }
    const method = bindings.ownerOf(data.name.of(definition));
    const group = method === null ? null : bindings.operatorMethod(method);
    if (group !== null) {
        return group.slot.operation !== null;
    }
    const receiver = data.parameters.receiver;
    if (receiver === null) {
        return false;
    }
    const marker = syntax.production(syntax.child(receiver.of(definition), 1));
    return is<Primitive>(marker) && marker.same(primitiveVoidType);
}

export class Annotations {
    private rows: Uint32Vector;
    loans: LoanPositions;
    private conventions: PairIndex;
    private interfaces: PairIndex;

    declareStatic(this: mut<Annotations>, id: DeclarationId): void {
        this.interfaces.insert(id.position, 1, 0);
    }

    requiresStatic(id: DeclarationId): boolean {
        return this.interfaces.lookup(id.position, 1) !== null;
    }

    declareInterface(this: mut<Annotations>, id: DeclarationId, template: TypeId): void {
        this.interfaces.insert(id.position, 0, template.position);
    }

    interfaceType(id: DeclarationId): TypeId | null {
        const index = this.interfaces.lookup(id.position, 0);
        return index === null ? null : new Id<TypeRow>(index);
    }

    constructor(nodes: uint32) {
        this.loans = new LoanPositions();
        this.conventions = new PairIndex();
        this.interfaces = new PairIndex();
        this.rows = new Uint32Vector(0xffff_ffff);
        this.extend(nodes);
    }

    extend(this: mut<Annotations>, nodes: uint32): void {
        this.rows.extend(nodes);
    }

    assign(this: mut<Annotations>, node: NodeId, type: TypeId): void {
        if (this.rows.at(node.position) !== 0) {
            throw new Error("Duplicate annotation decision");
        }
        this.rows.replace(node.position, type.position + 1);
    }

    refine(this: mut<Annotations>, node: NodeId, prior: TypeId, reduced: TypeId): void {
        if (this.rows.at(node.position) !== prior.position + 1) {
            throw new Error("Reduction did not start from the written annotation");
        }
        this.rows.replace(node.position, reduced.position + 1);
    }

    private binderDomain(types: Types, binder: NodeId): TypeId | null {
        const formal = this.get(binder);
        return formal === null ? null : types.staticDomain(formal);
    }

    inputDomain(types: mut<Types>, input: StaticInput): TypeId | null {
        return input.binder === null ? types.primitive(kindUInt32) : this.binderDomain(types, input.binder);
    }

    forget(this: mut<Annotations>, start: uint32, end: uint32): void {
        for (let position = start; position < end; position += 1) {
            this.rows.replace(position, 0);
        }
    }

    authorize(this: mut<Annotations>, bindings: Bindings, parameter: NodeId): void {
        const syntax = bindings.syntax();
        const application = inputRoot(syntax, parameter);
        if (!is<TypeApplication>(syntax.production(application))) {
            return;
        }
        const head = syntax.child(application, 0);
        const binding = bindings.coreType(head);
        if (binding === null) {
            return;
        }
        const mode = modeOf(binding);
        if (
            mode === null ||
            (mode === quotedMode && !bindings.quoted(parameter) && !bindings.quotedConstant(parameter))
        ) {
            return;
        }
        this.conventions.insert(application.position, mode, parameter.position);
    }

    // Whether this direct annotation admits the mode.
    permits(application: NodeId, target: CoreDeclaration): boolean {
        const mode = modeOf(target);
        return mode !== null && this.conventions.lookup(application.position, mode) !== null;
    }

    access(syntax: Syntax, parameter: NodeId): PassingMode {
        const application = inputRoot(syntax, parameter);
        const mutable = this.conventions.lookup(application.position, mutableMode);
        if (mutable !== null && mutable === parameter.position) {
            return mutablePassing;
        }
        const consumed = this.conventions.lookup(application.position, ownedMode);
        if (consumed !== null && consumed === parameter.position) {
            return ownedPassing;
        }
        return readPassing;
    }

    receiver(bindings: Bindings, definition: NodeId): PassingMode | null {
        const syntax = bindings.syntax();
        const data = syntax.production(definition);
        if (!is<Routine>(data)) {
            return null;
        }
        const role = data.modifiers.role;
        return role.same(routineMethod) || (role.same(routineRequirement) && !staticRequirement(bindings, definition))
            ? this.receiverAccess(syntax, definition)
            : null;
    }

    receiverAccess(syntax: Syntax, definition: NodeId): PassingMode {
        const data = syntax.production(definition);
        if (
            !is<Routine>(data) ||
            (!data.modifiers.role.same(routineMethod) && !data.modifiers.role.same(routineRequirement))
        ) {
            throw new Error("Not an instance method");
        }
        const receiver = data.parameters.receiver;
        return receiver === null ? readPassing : this.access(syntax, receiver.of(definition));
    }

    get(node: NodeId): TypeId | null {
        const row = this.rows.at(node.position);
        return row === 0 ? null : new Id<TypeRow>(row - 1);
    }
}

const mutableMode: uint32 = 0;
const ownedMode: uint32 = 1;
const quotedMode: uint32 = 2;

function modeOf(target: CoreDeclaration): uint32 | null {
    if (target.isMutableAccess()) {
        return mutableMode;
    }
    if (target.isOwnedAccess()) {
        return ownedMode;
    }
    return target.isQuotedAccess() ? quotedMode : null;
}

function inputRoot(syntax: Syntax, parameter: NodeId): NodeId {
    return conventionRoot(syntax, syntax.child(parameter, 1));
}

export class CallableSite implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly owner: DeclarationId | null;

    constructor(node: NodeId, owner: DeclarationId | null) {
        this.node = node;
        this.owner = owner;
    }
}

const wholeArray =
    "The type of an input with ... is Slice<T>, T[] or T[N], or owned<T[]> or owned<T[N]> to take the values.";

// Whether the input for the remaining arguments has a type that a call can make of them.
export function checkRest(syntax: Syntax, definition: NodeId, types: Types, input: Input, reports: mut<Reports>): void {
    const kind = types.kind(input.type);
    const access = input.access;
    if (
        !access.mutable() &&
        (kind.same(kindList) || kind.same(kindArray) || (kind.same(kindSlice) && !access.owned()))
    ) {
        return;
    }
    const list = inputRange(syntax, definition);
    if (list === null) {
        throw new Error("Expected a function");
    }
    const parameter = syntax.child(definition, list.first + list.count - 1);
    reports.report(Finding.hinted(issueSIG01, syntax.span(syntax.child(parameter, 1)), null, wholeArray));
}

// The inputs of a function or of a function type, without the `ast` parameters. Null after a finding.
export function parameterList(bindings: Bindings, node: NodeId, annotations: Annotations): ParameterList | null {
    const syntax = bindings.syntax();
    const inputs = inputRange(syntax, node);
    if (inputs === null) {
        throw new Error("Expected callable");
    }
    let items = new ParameterList();
    for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
        const parameter = syntax.child(node, inputs.first + slot);
        const type = annotations.get(parameter);
        if (type === null) {
            return null;
        }
        if (!bindings.quoted(parameter)) {
            items.append(type, annotations.access(syntax, parameter));
        }
    }
    return move(items);
}

export function callable(
    bindings: Bindings,
    site: CallableSite,
    types: mut<Types>,
    annotations: Annotations,
    reports: mut<Reports>,
): TypeId | null {
    const syntax = bindings.syntax();
    const node = site.node;
    const owner = site.owner;
    const data = syntax.production(node);
    const output = is<Routine>(data) ? data.written().of(node) : is<FunctionType>(data) ? data.result.of(node) : null;
    const result = output === null ? types.primitive(kindVoid) : annotations.get(output);
    if (result === null) {
        return null;
    }
    const items = parameterList(bindings, node, annotations);
    if (items === null) {
        return null;
    }
    const receiver = annotations.receiver(bindings, node);
    const origins = new CallableOrigins(node, owner, receiver, items, result);
    const binding = resultBinding(bindings, types, annotations.loans, origins, reports);
    if (binding === null) {
        return null;
    }
    if (
        output !== null &&
        types.binding(binding).access.value() &&
        !sized(types, result, reports, syntax.span(output))
    ) {
        return null;
    }
    const type = types.callable(items, result, binding);
    const modifier = suspensionOf(data);
    if (modifier === null || output === null) {
        return type;
    }
    if (!gives(types, type, modifier)) {
        return refused(syntax, output, modifier, wantedResult(modifier), reports);
    }
    if (modifier.yields() && is<Routine>(data)) {
        const wrong = lentInput(bindings, node, data, annotations);
        if (wrong !== null) {
            return refused(syntax, wrong, modifier, lateInput, reports);
        }
    }
    return type;
}

// Whether the function gives what the marks before it ask for.
export function gives(types: Types, type: TypeId, modifier: FunctionModifier): boolean {
    const kind = types.kind(types.resultType(type));
    const expected = !modifier.yields() ? kindTask : modifier.waits() ? kindAsyncSequence : kindSequence;
    return kind.same(expected) && types.resultBindingId(type).same(types.ownedBinding());
}

const quotedPattern = "The code of an arrow has no parts. Give the parameter one name.";
const lateInput = "A generator runs after its call, so it cannot borrow an input. Write owned<T> for it.";

// What the marks before a function ask for.
export function wantedResult(modifier: FunctionModifier): string {
    if (!modifier.yields()) {
        return "An async function gives a Task<T>, and the T is a value of its own and no borrow.";
    }
    return modifier.waits()
        ? "An async function with * gives an AsyncSequence<T>."
        : "A function with * gives a Sequence<T>.";
}

function refused(
    syntax: Syntax,
    site: NodeId,
    modifier: FunctionModifier,
    advice: string,
    reports: mut<Reports>,
): null {
    reports.report(Finding.hinted(issueSUSPEND01, syntax.span(site), modifier.star ?? modifier.word, advice));
    return null;
}

// The body of a generator runs after the call. So nothing that it uses can be lent.
function lentInput(bindings: Bindings, node: NodeId, data: Routine, annotations: Annotations): NodeId | null {
    const syntax = bindings.syntax();
    const receiver = data.parameters.receiver;
    if (data.modifiers.role.same(routineMethod) && !annotations.receiverAccess(syntax, node).owned()) {
        return receiver === null ? data.name.of(node) : receiver.of(node);
    }
    const inputs = data.parameters.inputs;
    for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
        const input = syntax.child(node, inputs.first + slot);
        if (!bindings.quoted(input) && !annotations.access(syntax, input).owned()) {
            return input;
        }
    }
    return null;
}

export class TypeReader {
    private readonly bindings: borrow<Bindings, bindings>;
    private annotations: mut<Annotations, annotations>;
    private items: mut<TypeList, items>;
    private requirements: mut<ValueRequirements, requirements>;

    constructor(
        bindings: Bindings,
        annotations: mut<Annotations>,
        items: mut<TypeList>,
        requirements: mut<ValueRequirements>,
    ) {
        this.bindings = bindings;
        this.annotations = annotations;
        this.items = items;
        this.requirements = requirements;
    }

    private qualified(node: NodeId, types: mut<Types>, reports: mut<Reports>): TypeId | null {
        const syntax = this.bindings.syntax();
        const base = this.annotations.get(syntax.child(node, 0));
        if (base === null) {
            return null;
        }
        const kind = types.kind(base);
        if (!kind.same(kindInterface) && !kind.same(kindCallable)) {
            reports.report(
                Finding.hinted(
                    issueBOUND01,
                    syntax.span(node),
                    null,
                    "Qualify an interface or function. Put parentheses around the function, as in (() => void) & Send.",
                ),
            );
            return null;
        }
        let sends = false;
        let shares = false;
        for (let i: uint32 = 1; i < syntax.childCount(node); i += 1) {
            const part = syntax.child(node, i);
            const role = this.bindings.coreType(part);
            const capability = role === null ? null : role.threadRequirement();
            if (capability === null) {
                reports.report(Finding.plain(issueBOUND01, syntax.span(part), null));
                return null;
            }
            if (capability.send) {
                sends = true;
            } else {
                shares = true;
            }
        }
        return types.qualify(base, sends, shares, false);
    }

    private union(this: mut<TypeReader>, node: NodeId, types: mut<Types>, reports: mut<Reports>): TypeId | null {
        const syntax = this.bindings.syntax();
        const annotations: borrow<Annotations> = this.annotations;
        let items: mut<TypeList> = this.items;
        let requirements: mut<ValueRequirements> = this.requirements;
        items.clear();
        for (let arm: uint32 = 0; arm < syntax.childCount(node); arm += 1) {
            const member = syntax.child(node, arm);
            const type = annotations.get(member);
            if (type === null) {
                continue;
            }
            if (requirements.value(types, type, armPosition, reports, syntax.span(member))) {
                items.append(type);
            }
            if (reports.stopped()) {
                return null;
            }
        }
        if (items.count() !== syntax.childCount(node)) {
            return null;
        }
        return items.count() === 1 ? items.at(0) : types.union(items, reports, syntax.span(node));
    }

    private array(
        this: mut<TypeReader>,
        node: NodeId,
        data: ArrayType,
        types: mut<Types>,
        reports: mut<Reports>,
    ): TypeId | null {
        const syntax = this.bindings.syntax();
        const annotations: borrow<Annotations> = this.annotations;
        const element = data.element.of(node);
        let type = annotations.get(element);
        if (type === null || !this.requirements.value(types, type, inputPosition, reports, syntax.span(element))) {
            return null;
        }
        for (let slot = data.extents.count; slot > 0; slot -= 1) {
            const size = syntax.child(node, data.extents.first + slot - 1);
            const form = syntax.production(size);
            const open = is<StaticAtom>(form) && form.same(openExtent);
            const extent = open ? null : annotations.get(size);
            if (!open && extent === null) {
                return null;
            }
            this.items.clear();
            this.items.append(type);
            if (extent !== null) {
                this.items.append(extent);
            }
            type = types.library(open ? kindList : kindArray, this.items);
        }
        return type;
    }

    private record(this: mut<TypeReader>, node: NodeId, types: mut<Types>, reports: mut<Reports>): TypeId | null {
        const syntax = this.bindings.syntax();
        const annotations: borrow<Annotations> = this.annotations;
        const names = types.layouts.sites.at(node);
        if (names === null) {
            return null;
        }
        this.items.clear();
        for (let position: uint32 = 0; position < names.count; position += 1) {
            const field = syntax.child(syntax.child(node, types.layouts.sites.written(node, position)), 1);
            const type = annotations.get(field);
            if (type === null) {
                return null;
            }
            if (annotations.loans.access(field).mutable() || types.kind(type).same(kindSlice)) {
                reports.report(Finding.plain(issueSIG08, syntax.span(field), null));
                return null;
            }
            if (!this.requirements.value(types, type, inputPosition, reports, syntax.span(field))) {
                return null;
            }
            this.items.append(type);
        }
        return types.recordOf(names, this.items);
    }

    resolve(this: mut<TypeReader>, node: NodeId, types: mut<Types>, reports: mut<Reports>): TypeId | null {
        const syntax = this.bindings.syntax();
        const kind = syntax.production(node);
        if (is<Primitive>(kind)) {
            if (kind.same(primitiveVoidType)) {
                return types.primitive(kindVoid);
            }
            if (kind.same(primitiveBooleanType)) {
                return types.primitive(kindBoolean);
            }
            if (kind.same(primitiveStringType)) {
                return types.primitive(kindString);
            }
            if (kind.same(primitiveNeverType)) {
                return types.primitive(kindNever);
            }
            if (kind.same(primitiveNullType)) {
                return types.primitive(kindAbsence);
            }
        }
        if (is<GroupedType>(kind)) {
            return this.annotations.get(kind.inner.of(node));
        }
        if (is<Parameter>(kind) && kind.annotation !== null) {
            const annotation = kind.annotation.of(node);
            const name = kind.name.of(node);
            if (this.bindings.quoted(node) && hasParts(syntax, name)) {
                reports.report(Finding.hinted(issueAST05, syntax.span(name), null, quotedPattern));
                return null;
            }
            const type = this.annotations.get(annotation);
            if (type === null) {
                return null;
            }
            const position = this.annotations.access(syntax, node).owned() ? inputPosition : lentPosition;
            if (!this.requirements.value(types, type, position, reports, syntax.span(annotation))) {
                return null;
            }
            this.annotations.assign(name, type);
            return type;
        }
        if (is<FunctionType>(kind)) {
            return callable(this.bindings, new CallableSite(node, null), types, this.annotations, reports);
        }
        if (is<IntersectionType>(kind)) {
            return this.qualified(node, types, reports);
        }
        if (is<UnionType>(kind)) {
            return this.union(node, types, reports);
        }
        if (is<ArrayType>(kind)) {
            return this.array(node, kind, types, reports);
        }
        if (is<TypeSequence>(kind) && kind.role.same(sequenceRecord)) {
            return this.record(node, types, reports);
        }
        // A declaration of the program can have the name `typefn`, and it takes no entries.
        if (is<Entry>(kind)) {
            return null;
        }
        if (is<TypeSequence>(kind) && kind.role.same(sequenceEntries)) {
            reports.report(Finding.plain(issueKIND01, syntax.span(node), null));
            return null;
        }
        throw new Error("Unexpected type syntax");
    }
}
