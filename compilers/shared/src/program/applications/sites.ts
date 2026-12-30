import { OperatorBound } from "../../types/formation/bounds.js";
import { MachineTarget, projection, ReplaceValue } from "../../core/operations/machine.js";
import { boundReceiver } from "../../source/facts.js";
import type { Arena } from "../../base/identity/arena.js";
import { ungroup } from "../../names/modules/resolution.js";
import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { Table } from "../../base/identity/table.js";
import type { Units } from "../../base/text/units.js";
import {
    CopyTarget,
    elementUse,
    EvaluationTarget,
    RequirementTarget,
    SlotTarget,
    type Target,
    ValueTarget,
} from "../../core/operations/call.js";
import { type Bound, through } from "../../core/operations/compute.js";
import {
    CallableConstant,
    type Constant,
    type ConstantId,
    ScalarConstant,
    StaticConstant,
    storedType,
} from "../../core/storage/constant.js";
import { type BodyForm, ordinaryForm } from "../../core/bodies/function.js";
import {
    type BodyId,
    type DeliveryId,
    type ExternalId,
    ExternalKey,
    type InstanceId,
    InstanceKey,
} from "../../core/storage/key.js";
import { type Field, laidOut } from "../../core/storage/layout.js";
import { type Origin, roleOmitted, roleReceiver, roleSuspension, roleTransfer } from "../../core/storage/origin.js";
import { issueLINK10 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { Locations, type Sites } from "../../instances/checks.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import { libraryName } from "../../names/declarations/declaration.js";
import { parameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { ClassHeader } from "../../signatures/types/publication.js";
import type { ExternalRules } from "../../source/external.js";
import type { Lines } from "../../source/position.js";
import type { ModuleKey } from "../../source/project.js";
import { Span } from "../../source/span.js";
import { Constructor } from "../../syntax/nodes/declaration.js";
import { ArrayLiteral, Arrow, Binary, Call, Construct, Index, Member } from "../../syntax/nodes/expression.js";
import { suspensionOf } from "../../syntax/nodes/production.js";
import { Assignment, Evaluation, Local, Uninitialized } from "../../syntax/nodes/statement.js";
import type { Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import { GapPart, Part } from "../../syntax/nodes/parts.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import {
    kindAbsence,
    kindString,
    kindTask,
    kindNever,
    kindNominal,
    kindUnion,
    kindSlice,
    hasSeparateElements,
    insideAt,
    produces,
} from "../../types/domains/domains.js";
import { type Input, noArguments, ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import { unknownName } from "../../typing/places/missing.js";
import {
    type Duty,
    dutyFinish,
    dutyRelease,
    type Evidence,
    LoanPosition,
    OriginPromise,
    type Placing,
} from "../../verify/state/evidence.js";
import { Contents } from "../types/contents.js";
import { formOf } from "../types/declarations.js";
import { supplies } from "./targets.js";
import type { Demand } from "./demand.js";
import type { Externals } from "../rows/externals.js";
import { fits, lastingKind, placingOf } from "../types/placement.js";
import { Module, Site } from "../rows/boundary.js";

// A place in a text becomes that of the `code` that made it. The offsets are those outside of the compiler, so what a target
// writes does not depend on the platform.
export function sites(
    syntax: Syntax,
    offsets: List<Units>,
    texts: NodeList,
    modules: mut<Table<ModuleKey, Module>>,
): Table<Node, Site> {
    let rows = new Table<Node, Site>();
    const language = syntax.language();
    const count: uint32 = language === null ? syntax.modules : syntax.modules + 1;
    for (let i: uint32 = 0; i < count; i += 1) {
        const position = i < syntax.modules || language === null ? i : language;
        const file = syntax.file(position);
        const unit = file.parsed.unit();
        const key = unit.key();
        modules.append(new Module(key.instance, key.module, unit.diagnosticPath()));
        const module = new Id<ModuleKey>(i);
        // Nothing asks for a place in the files between.
        for (let n = rows.count(); n < file.start; n += 1) {
            rows.append(new Site(module, 0, 0));
        }
        const units = rowAt(offsets, position);
        const end = file.end();
        for (let n = file.start; n < end; n += 1) {
            const span = syntax.span(new Id<Node>(n));
            rows.append(new Site(module, units.outside(span.start()), units.outside(span.end())));
        }
    }
    for (let i: uint32 = 0; i < texts.count(); i += 1) {
        const place = rows.at(texts.at(i));
        const site = new Site(place.module, place.start, place.end);
        const file = syntax.file(syntax.fileCount() - texts.count() + i);
        for (let n = rows.count(); n < file.end(); n += 1) {
            rows.append(site);
        }
    }
    return move(rows);
}

function outsideLines(syntax: Syntax, offsets: List<Units>, position: uint32): Lines {
    return syntax.file(position).parsed.outsideLines(rowAt(offsets, position));
}

export function lines(syntax: Syntax, offsets: List<Units>): List<Lines> {
    let result = createList<Lines>();
    for (let position: uint32 = 0; position < syntax.modules; position += 1) {
        appendRow(result, outsideLines(syntax, offsets, position));
    }
    const language = syntax.language();
    if (language !== null) {
        appendRow(result, outsideLines(syntax, offsets, language));
    }
    return move(result);
}

// Recover written spans only when a delayed check produces a finding.
export class DimensionSites implements Sites {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly syntax: borrow<Syntax, bindings>;
    // Of the closed program.
    private readonly externals: borrow<Externals, externals>;

    constructor(bindings: Bindings, externals: Externals) {
        this.bindings = bindings;
        this.syntax = bindings.syntax();
        this.externals = externals;
    }

    excludes(target: ExternalId, input: uint32): boolean {
        return this.externals.rules(target).input(input).excludesMinimum();
    }

    refused(target: ExternalId, origin: Origin, reports: mut<Reports>): boolean {
        const reason = this.externals.rules(target).effects.unsupported;
        if (reason === null) {
            return false;
        }
        const declaration = this.externals.at(target).declaration();
        const name = libraryName(
            this.syntax,
            this.bindings.definition(declaration),
            this.bindings.nameNode(declaration),
        );
        reports.report(Finding.unavailable(issueLINK10, this.syntax.span(origin.node), name, reason));
        return true;
    }

    // The call in `unsafe(() => call)`, or the call itself.
    private acknowledged(node: NodeId): NodeId {
        const whole = this.syntax.production(node);
        if (!is<Call>(whole)) {
            return node;
        }
        const called = this.bindings.callTarget(node);
        if (!is<CoreDeclaration>(called) || !called.isUnsafeOperation()) {
            return node;
        }
        const arrow = ungroup(this.syntax, this.syntax.child(node, whole.inputs.first));
        const data = this.syntax.production(arrow);
        if (!is<Arrow>(data)) {
            throw new Error("Expected the arrow of an acknowledgement");
        }
        return ungroup(this.syntax, data.body.of(arrow));
    }

    // The acknowledged call is inside of the expression that has the result.
    input(origin: Origin, target: ExternalId, position: uint32): Locations {
        const node = this.acknowledged(ungroup(this.syntax, origin.node));
        const data = this.syntax.production(node);
        const written = is<Call>(data) ? data.inputs : is<Construct>(data) ? data.inputs : null;
        if (written === null) {
            throw new Error("Expected the call of an external operation");
        }
        // The source has no place for the receiver among the arguments and the parameters.
        const slot = this.externals.rules(target).receiver === null ? position : position - 1;
        const argument = ungroup(this.syntax, this.syntax.child(node, written.first + slot));
        const definition = this.bindings.definition(this.externals.at(target).declaration());
        const list = parameters(this.syntax, definition);
        if (list === null) {
            throw new Error("Missing parameters of an external operation");
        }
        return new Locations(
            this.syntax.span(argument),
            this.syntax.span(this.syntax.child(definition, list.first + slot)),
        );
    }

    // A position in a pattern is its own index.
    index(row: Bound, origin: Origin): Locations {
        const node = origin.node;
        const data = this.syntax.production(node);
        if (is<Part | GapPart>(data)) {
            const source = origin.patternSource;
            if (source === null) {
                throw new Error("Missing pattern source");
            }
            return new Locations(this.syntax.span(node), this.syntax.span(ungroup(this.syntax, source)));
        }
        if (is<Call>(data) && row.comparison.same(through)) {
            const receiver = data.callee.of(node);
            const member = this.syntax.production(receiver);
            if (!is<Member>(member) || data.inputs.count < 2) {
                throw new Error("Missing insertion receiver or index");
            }
            const index = this.syntax.child(node, data.inputs.first);
            const base = this.syntax.span(ungroup(this.syntax, member.receiver.of(receiver)));
            return new Locations(this.syntax.span(ungroup(this.syntax, index)), base);
        }
        if (!is<Index>(data)) {
            throw new Error("Expected an indexed expression");
        }
        const base = this.syntax.span(ungroup(this.syntax, data.receiver.of(node)));
        return new Locations(this.syntax.span(ungroup(this.syntax, data.index.of(node))), base);
    }

    typeArgument(origin: Origin, input: uint32): Locations {
        const call = this.syntax.production(origin.node);
        if (!is<Call>(call) || call.typeArguments === null) {
            throw new Error("Expected written type arguments");
        }
        const argument = this.syntax.child(call.typeArguments.of(origin.node), input);
        return new Locations(this.syntax.span(argument), this.syntax.span(origin.node));
    }

    part(origin: Origin, input: uint32): Locations {
        const call = this.syntax.production(origin.node);
        if (!is<Call>(call)) {
            throw new Error("Expected the call for a part");
        }
        const position = this.syntax.child(origin.node, call.inputs.first + input);
        return new Locations(this.syntax.span(position), this.syntax.span(origin.node));
    }

    operation(origin: Origin): Span {
        return this.syntax.span(origin.node);
    }

    shift(origin: Origin): Locations {
        const statement = this.syntax.production(origin.node);
        const node = is<Evaluation>(statement) ? statement.expression.of(origin.node) : origin.node;
        const operation = this.syntax.production(node);
        if (is<Assignment>(operation)) {
            return new Locations(
                this.syntax.span(operation.value.of(node)),
                this.syntax.span(operation.target.of(node)),
            );
        }
        if (!is<Binary>(operation)) {
            throw new Error("Expected a shift expression");
        }
        return new Locations(this.syntax.span(operation.right.of(node)), this.syntax.span(operation.left.of(node)));
    }

    array(origin: Origin): Span {
        const node = origin.node;
        const data = this.syntax.production(node);
        if (!is<Construct | ArrayLiteral>(data)) {
            throw new Error("Expected an array construction");
        }
        return this.syntax.span(node);
    }

    lacking(origin: Origin): Finding {
        const call = this.syntax.production(origin.node);
        if (!is<Call>(call)) {
            throw new Error("Expected a call of a member");
        }
        const callee = ungroup(this.syntax, call.callee.of(origin.node));
        const member = this.syntax.production(callee);
        if (!is<Member>(member)) {
            throw new Error("Expected the name of a member");
        }
        return unknownName(this.syntax, member.name.of(callee), null);
    }
}

export class BodyEvidence implements Evidence {
    private readonly constants: borrow<Arena<Constant>, constants>;
    private readonly headers: borrow<Headers, headers>;
    private readonly demand: borrow<Demand, demand>;
    // None for a declared function that is used as a value. Only the questions about types are asked for it.
    private readonly self: BodyId | null;
    private readonly finishing: boolean;
    private readonly releasing: boolean;
    private readonly definition: Span | null;

    constructor(constants: Arena<Constant>, demand: Demand, headers: Headers, self: BodyId | null) {
        this.headers = headers;
        this.demand = demand;
        this.self = self;
        this.constants = constants;
        if (is<Id<InstanceKey>>(self)) {
            if (demand.key(self.position).made()) {
                this.finishing = false;
                this.releasing = false;
                this.definition = demand.requested(self.position);
                return;
            }
            const declaration = demand.at(self.position);
            this.finishing = demand.layouts.terminal(declaration);
            this.releasing = demand.layouts.hooked(declaration);
            this.definition = demand.layouts.definition(declaration);
        } else {
            this.finishing = false;
            this.releasing = false;
            this.definition = self === null ? null : demand.span(demand.arrows.node(self));
        }
    }

    private syntax(): borrow<Syntax, this> {
        return this.demand.bindings.syntax();
    }

    // The operand of an explicit transfer, or the assignment of a statement without the semicolon.
    private operand(origin: Origin): NodeId {
        if (!origin.role.same(roleTransfer)) {
            const statement = this.syntax().production(origin.node);
            if (!is<Evaluation>(statement)) {
                return origin.node;
            }
            const written = statement.expression.of(origin.node);
            return is<Assignment>(this.syntax().production(written)) ? written : origin.node;
        }
        // A pattern gives its parts to the names without a call of `move`. A part can be any expression, also another call.
        const call = this.syntax().production(origin.node);
        const target = is<Call>(call) ? this.demand.bindings.callTarget(origin.node) : null;
        if (!is<Call>(call) || !is<CoreDeclaration>(target) || !target.isMoveOperation()) {
            return origin.node;
        }
        return ungroup(this.syntax(), this.syntax().child(origin.node, call.inputs.first));
    }

    // The inputs that the arrow writes, or the whole arrow if there are none.
    private listed(node: NodeId): Span {
        const syntax = this.syntax();
        const data = syntax.production(node);
        const whole = syntax.span(node);
        if (!is<Arrow>(data) || data.parameters.count === 0) {
            return whole;
        }
        const first = syntax.span(syntax.child(node, data.parameters.first));
        const last = syntax.span(syntax.child(node, data.parameters.first + data.parameters.count - 1));
        return new Span(whole.key(), first.start(), last.end());
    }

    span(origin: Origin): Span {
        if (origin.role.same(roleOmitted)) {
            return this.listed(origin.node);
        }
        if (origin.role.same(roleSuspension)) {
            const modifier = suspensionOf(this.syntax().production(origin.node));
            const star = modifier === null ? null : modifier.star;
            if (star === null) {
                throw new Error("Expected the mark of a generator");
            }
            return star;
        }
        const span = this.syntax().span(this.operand(origin));
        return new Span(span.key(), origin.start(span.start(), span.end()), span.end());
    }

    private projection(origin: Origin, depth: uint32 | null): Span {
        let node = this.operand(origin);
        const written = this.syntax().production(node);
        if (is<Assignment>(written)) {
            node = written.target.of(node);
        }
        let names = new IdList<Node>();
        while (true) {
            node = ungroup(this.syntax(), node);
            const part = this.syntax().production(node);
            if (!is<Member>(part) || this.demand.bindings.pointed(node)) {
                break;
            }
            if (depth !== null) {
                names.append(part.name.of(node));
            }
            node = part.receiver.of(node);
        }
        if (depth === null) {
            return node.same(origin.node) ? this.span(origin) : this.syntax().span(node);
        }
        if (depth >= names.count()) {
            return this.span(origin);
        }
        return this.syntax().span(names.at(names.count() - 1 - depth));
    }

    place(origin: Origin): Span {
        const node = this.operand(origin);
        const written = this.syntax().production(node);
        return is<Assignment>(written) ? this.syntax().span(written.target.of(node)) : this.span(origin);
    }

    filled(origin: Origin): Span {
        return origin.role.same(roleTransfer) ? this.syntax().span(origin.node) : this.span(origin);
    }
    root(origin: Origin): Span {
        return this.projection(origin, null);
    }
    member(origin: Origin, depth: uint32): Span {
        return this.projection(origin, depth);
    }

    method(origin: Origin): Span | null {
        return origin.role.same(roleReceiver) ? this.demand.method(origin.node) : null;
    }

    declaration(name: Origin): Span {
        // Local names are the first child in preorder. Parameter origins already cover the parameter.
        if (name.node.position === 0) {
            return this.span(name);
        }
        const previous = new Id<Node>(name.node.position - 1);
        const data = this.syntax().production(previous);
        if (is<Local>(data) && data.name.of(previous).same(name.node)) {
            return this.syntax().span(previous);
        }
        if (is<Uninitialized>(data) && data.name.of(previous).same(name.node)) {
            return this.syntax().span(previous);
        }
        return this.span(name);
    }

    singleUseRoot(): boolean {
        const self = this.self;
        if (self === null) {
            return false;
        }
        return is<Id<InstanceKey>>(self)
            ? this.demand.answers.operand(self) !== null
            : this.headers.types().callableOnce(this.demand.arrows.type(self));
    }

    constantType(id: ConstantId): TypeId {
        return storedType(this.constants.at(id)) ?? this.headers.types().existingPrimitive(kindString);
    }

    truth(constant: ConstantId): boolean | null {
        const self = this.self;
        if (is<Id<InstanceKey>>(self) && this.demand.answers.operand(self) !== null) {
            return null;
        }
        const row = this.constants.at(constant);
        return is<ScalarConstant>(row) ? row.value.booleanValue() : null;
    }

    index(constant: ConstantId): uint32 | null {
        const row = this.constants.at(constant);
        if (is<StaticConstant>(row)) {
            return null;
        }
        if (!is<ScalarConstant>(row)) {
            throw new Error("Non-scalar index");
        }
        return row.value.bits.word3;
    }

    // An open type has one position, because nobody knows more about it.
    loanCount(type: TypeId): uint32 {
        const kind = this.headers.types().kind(type);
        if (this.headers.types().arbitrary(type)) {
            return 1;
        }
        // A number, a text or no value has no part that could be a loan.
        if (!laidOut(kind)) {
            return 0;
        }
        return this.demand.promises.loans.count(type);
    }

    loan(type: TypeId, position: uint32): LoanPosition {
        if (this.headers.types().arbitrary(type)) {
            return new LoanPosition(ownedPassing, false, 0, true);
        }
        return this.demand.promises.loans.at(type).at(position, this.demand.layouts);
    }

    loanField(type: TypeId, position: uint32, depth: uint32): uint32 {
        return this.demand.promises.loans.at(type).field(position, depth);
    }

    openLoans(type: TypeId): boolean {
        const kind = this.headers.types().kind(type);
        return this.headers.types().arbitrary(type) || (laidOut(kind) && this.demand.promises.loans.open(type));
    }

    fits(place: TypeId, seen: TypeId): boolean {
        return fits(this.headers, place, seen);
    }
    placing(outer: TypeId, seen: TypeId | null): Placing {
        return placingOf(this.demand.bindings, this.headers, outer, seen);
    }

    lasting(type: TypeId): boolean {
        const types = this.headers.types();
        if (lastingKind(types.kind(type))) {
            return true;
        }
        if (!types.kind(type).same(kindNominal)) {
            return false;
        }
        const header = this.headers.at(types.nominalOwner(type));
        return is<ClassHeader>(header) && header.reference;
    }

    inputCount(type: TypeId): uint32 {
        return this.headers.types().parameterCount(type);
    }
    input(type: TypeId, position: uint32): Input {
        return this.headers.types().input(type, position);
    }

    // A function that is a value has no receiver.
    parameter(body: BodyId | ExternalId, position: uint32): Span | null {
        const bindings: borrow<Bindings> = this.demand.bindings;
        if (is<Id<InstanceKey>>(body) && this.demand.key(body.position).made()) {
            return this.demand.requested(body.position);
        }
        const node = is<Id<InstanceKey>>(body)
            ? bindings.definition(this.demand.at(body.position))
            : is<Id<ExternalKey>>(body)
              ? bindings.definition(this.demand.externals.at(body).declaration())
              : this.demand.arrows.node(body);
        const form = this.syntax().production(node);
        if (is<Arrow>(form) && position >= form.parameters.count) {
            return null;
        }
        return this.demand.span(bindings.inputNode(node, position));
    }

    named(body: InstanceId): Span {
        if (this.demand.key(body.position).made()) {
            return this.demand.requested(body.position);
        }
        return this.demand.span(this.demand.bindings.nameNode(this.demand.at(body.position)));
    }

    returns(target: Target, callee: TypeId | null): boolean {
        if (is<MachineTarget>(target)) {
            const access = elementUse(target);
            // A miss can return null even if no element can exist.
            if (access === null || !access.use.takes || access.use.misses) {
                return true;
            }
            const element = this.element(access.type);
            return element === null || !this.isNever(element);
        }
        if (is<OperatorBound>(target)) {
            return !this.isNever(target.result);
        }
        if (is<CopyTarget | EvaluationTarget | Id<InstanceKey>>(target)) {
            return true;
        }
        if (is<Id<ExternalKey>>(target)) {
            return this.rules(target).effects.ends ?? true;
        }
        let signature = is<RequirementTarget>(target) ? target.signature : null;
        if (is<SlotTarget>(target) && callee !== null) {
            signature = this.demand.promises.signatureOfSlot(callee, target.position);
        }
        const types = this.headers.types();
        return !this.isNever(types.resultType(signature ?? this.calleeType(target, callee)));
    }

    // A constant is a declared function with its type.
    private calleeType(target: Target | null, callee: TypeId | null): TypeId {
        if (callee !== null) {
            return callee;
        }
        const value = is<ValueTarget>(target) ? target.callee : null;
        const row = is<Id<Constant>>(value) ? this.constants.at(value) : null;
        if (!is<CallableConstant>(row)) {
            throw new Error("Missing type of a function value");
        }
        return row.type;
    }

    private promises(target: Target | null, callee: TypeId | null): borrow<List<OriginPromise>, this> {
        if (is<RequirementTarget>(target)) {
            return this.demand.promises.ofMethod(target.owner, target.signature);
        }
        if (is<Id<InstanceKey>>(target)) {
            return this.demand.promises.of(target);
        }
        if (is<Id<ExternalKey>>(target)) {
            return this.demand.promises.ofExternal(target);
        }
        if (is<SlotTarget>(target) && callee !== null) {
            return this.demand.promises.ofSlot(callee, target.position);
        }
        if (target !== null && !is<ValueTarget>(target)) {
            throw new Error("Unresolved call in a direct body");
        }
        return this.demand.promises.ofType(this.calleeType(target, callee));
    }

    promiseCount(target: Target | null, callee: TypeId | null): uint32 {
        if (is<OperatorBound>(target)) {
            return 0;
        }
        if (is<CopyTarget>(target)) {
            return this.loanCount(target.type);
        }
        if (is<EvaluationTarget>(target)) {
            return 0;
        }
        if (is<MachineTarget>(target)) {
            return projection(target) === null ? 0 : 1;
        }
        return rowCount(this.promises(target, callee));
    }

    promise(target: Target | null, callee: TypeId | null, position: uint32): OriginPromise {
        if (is<CopyTarget>(target)) {
            return new OriginPromise(position, 0, position, readPassing, true);
        }
        if (is<MachineTarget>(target)) {
            const mode = projection(target);
            if (mode === null) {
                throw new Error("Expected an operation that lends");
            }
            return new OriginPromise(0, 0, null, mode, true);
        }
        return rowAt(this.promises(target, callee), position);
    }

    private own(): borrow<List<OriginPromise>, this> {
        const self = this.self;
        if (self === null) {
            throw new Error("No body has these origins");
        }
        if (is<Id<InstanceKey>>(self)) {
            return this.demand.promises.of(self);
        }
        return this.demand.promises.ofType(this.demand.arrows.type(self));
    }

    ownPromiseCount(): uint32 {
        return rowCount(this.own());
    }
    ownPromise(position: uint32): OriginPromise {
        return rowAt(this.own(), position);
    }

    terminal(): boolean {
        return this.finishing;
    }
    hook(): boolean {
        return this.releasing;
    }
    routine(): Span {
        const definition = this.definition;
        if (definition === null) {
            throw new Error("Missing definition site of the routine");
        }
        return definition;
    }

    form(): BodyForm {
        const self = this.self;
        if (self === null) {
            return ordinaryForm;
        }
        return formOf(
            is<Id<InstanceKey>>(self)
                ? this.demand.header(self.position).suspension
                : this.demand.arrows.at(self).suspension,
        );
    }

    isAbsence(type: TypeId): boolean {
        return this.headers.types().kind(type).same(kindAbsence);
    }
    isNever(type: TypeId): boolean {
        return this.headers.types().kind(type).same(kindNever);
    }

    taskResult(type: TypeId): TypeId | null {
        const types = this.headers.types();
        return types.kind(type).same(kindTask) ? types.argument(type, 0) : null;
    }

    private rules(external: ExternalId): borrow<ExternalRules, this> {
        return this.demand.externals.rules(external);
    }

    mayFail(external: ExternalId): boolean {
        return this.rules(external).effects.mayFail;
    }
    executionMayFail(external: ExternalId): boolean {
        return this.rules(external).effects.executionMayFail;
    }
    closeMayFail(external: ExternalId): boolean {
        return this.rules(external).effects.closeMayFail;
    }
    externalName(external: ExternalId): string {
        const declaration = this.demand.externals.at(external).declaration();
        const bindings: borrow<Bindings> = this.demand.bindings;
        return libraryName(this.syntax(), bindings.definition(declaration), bindings.nameNode(declaration));
    }
    independent(external: ExternalId): boolean {
        return this.rules(external).effects.independent;
    }

    supplies(external: ExternalId): boolean {
        return supplies(this.headers, this.demand, external);
    }
    methods(delivery: DeliveryId): IdList<InstanceKey> {
        return this.demand.delivered(this.headers, delivery);
    }

    replaces(target: Target, input: uint32): boolean {
        if (is<MachineTarget>(target)) {
            return input === 0 && is<ReplaceValue>(target.operation);
        }
        if (!is<Id<ExternalKey>>(target)) {
            throw new Error("Unresolved call in a direct body");
        }
        const rule = this.rules(target).input(input);
        return rule.normal.whole() || rule.failure.whole();
    }

    launches(target: Target): boolean {
        if (!is<Id<ExternalKey>>(target)) {
            return false;
        }
        const rules = this.rules(target);
        if (rules.receiver === null || rules.parameterCount() !== 1) {
            return false;
        }
        const bound = rules.parameter(0).bound;
        return bound !== null && bound.same(boundReceiver);
    }

    keeps(target: Target, input: uint32): boolean {
        if (is<MachineTarget>(target)) {
            return false;
        }
        if (!is<Id<ExternalKey>>(target)) {
            throw new Error("Unresolved call in a direct body");
        }
        return this.rules(target).input(input).retained;
    }

    stores(target: Target): boolean {
        if (!is<Id<InstanceKey>>(target)) {
            return false;
        }
        const key = this.demand.key(target.position);
        if (key.made()) {
            return false;
        }
        const owner = key.owner;
        if (owner === null || !this.demand.layouts.shared(this.headers, owner)) {
            return false;
        }
        const bindings: borrow<Bindings> = this.demand.bindings;
        return is<Constructor>(bindings.syntax().production(bindings.definition(key.declaration())));
    }

    supplied(constant: ConstantId): InstanceId | ExternalId | null {
        const row = this.constants.at(constant);
        return is<CallableConstant>(row) ? row.target : null;
    }

    obliged(type: TypeId): Span | null {
        const types = this.headers.types();
        const owing = new Contents(this.headers, this.demand.layouts, type, dutyFinish);
        for (let position: uint32 = 0; position < owing.count(); position += 1) {
            const part = owing.at(position);
            if (!types.kind(part).same(kindNominal)) {
                continue;
            }
            const owner = types.nominalOwner(part);
            if (this.headers.requiresFinish(owner)) {
                return this.demand.span(this.demand.bindings.nameNode(owner));
            }
        }
        return null;
    }

    unreliable(type: TypeId): boolean {
        return this.demand.layouts.failing(type);
    }
    doubtful(type: TypeId): boolean {
        return this.demand.layouts.doubtful(type);
    }
    conceals(type: TypeId): boolean {
        return this.demand.layouts.concealing(type);
    }

    hooks(type: TypeId): IdList<InstanceKey> {
        let methods = new IdList<InstanceKey>();
        if (!this.demand.layouts.releasesValue(type)) {
            return move(methods);
        }
        const inside = new Contents(this.headers, this.demand.layouts, type, dutyRelease);
        for (let position: uint32 = 0; position < inside.count(); position += 1) {
            const part = inside.at(position);
            const hook = this.demand.layouts.hook(this.headers, part);
            if (hook !== null) {
                methods.append(this.demand.required(new InstanceKey(hook, part, noArguments, null)));
            }
        }
        return move(methods);
    }

    errorType(): TypeId {
        return this.demand.errorType();
    }
    delayed(type: TypeId): boolean {
        return produces(this.headers.types().kind(type));
    }
    waitsAtEnd(type: TypeId, closing: boolean): boolean {
        const slots = this.syntax().items.slots;
        return (
            slots !== null &&
            slots.waitsForAsyncEnd &&
            this.form().mayWaitAtEnd(this.headers.types().kind(type), closing)
        );
    }
    excludesSuspension(type: TypeId): boolean {
        const types = this.headers.types();
        const held = new Contents(this.headers, this.demand.layouts, type, null);
        for (let i: uint32 = 0; i < held.count(); i += 1) {
            const item = held.at(i);
            if (types.kind(item).same(kindNominal) && types.bounds.excludesSuspension(types.nominalOwner(item))) {
                return true;
            }
        }
        return false;
    }

    duty(type: TypeId): Duty {
        return this.demand.layouts.duty(this.headers, type);
    }
    inside(type: TypeId): TypeId | null {
        const types = this.headers.types();
        const at = insideAt(types.kind(type));
        return at === null ? null : types.argument(type, at);
    }
    element(type: TypeId): TypeId | null {
        const kind = this.headers.types().kind(type);
        return hasSeparateElements(kind) ? this.inside(type) : null;
    }
    partial(type: TypeId): boolean {
        return this.headers.types().kind(type).same(kindSlice);
    }
    armCount(type: TypeId): uint32 {
        const types = this.headers.types();
        return types.kind(type).same(kindUnion) ? types.alternativeCount(type) : 0;
    }
    arm(type: TypeId, position: uint32): TypeId {
        return this.headers.types().alternative(type, position);
    }
    noSource(type: TypeId, position: uint32): boolean {
        return this.demand.layouts.noSource(this.headers, type, position);
    }
    fieldCount(type: TypeId): uint32 {
        return this.demand.layouts.fieldCount(this.headers, type);
    }
    field(type: TypeId, position: uint32): Field {
        return this.demand.layouts.field(this.headers, type, position);
    }
}
