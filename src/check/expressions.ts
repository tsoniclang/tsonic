import { selectIndex } from "./indexing.js";
import { prepareInputs } from "./static-inputs.js";
import { contextualArrow, formClosure, PendingArrow } from "./closures.js";
import { partition } from "../types/patterns.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { comparison, type NumericOperator, overloadable, shift } from "../model/operators.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import { numericOperator } from "../syntax/events.js";
import type { Syntax } from "../syntax/tree.js";
import { numeric, type Types } from "../types/formation.js";
import { accepts, supportsCopy, join } from "../types/relations.js";
import { absentEdges, Edges, ExpressionChoice, testEdges } from "./refinement.js";
import { applyAlternatives } from "./effects.js";
import { checkAccess, forgetReplacements, needsAccessCheck } from "./access.js";
import { arithmetic, type Candidates, candidatesFor, checkCount, updateOperator } from "./arithmetic.js";
import { Alternatives, type Methods } from "./selection.js";
import { checkCall, checkConstruction, constructionTarget, fixedInput, namedCallee, type NamedCallee } from "./calls.js";
import { declareLocal, type LocalFlow } from "./locals.js";
import { assignProjection, receiver, selectMember } from "./members.js";
import { PendingLiteral, PendingOperands, prepareLiteral, resolveOperands } from "./literals.js";
import type { BodyBuilder } from "./contexts.js";
import { type Action, type ArrayBuild, Branch, ClassQualifier, Coalesce, ConstantRead, type Construction, type ExitKind, EvaluationAction, NamedFunction, ParameterAccess, StaticRead } from "./operations.js";

type Position = "Receiver" | "Write" | "Update" | "Callee" | "Value";

class Visit {
    inactiveRoot: NodeId | null = null;
    alternatives: Alternatives | null = null;
    conditionalExit = false;
    runtime = true;
    readonly node: NodeId;
    readonly construction: Construction | ArrayBuild | null;
    readonly position: Position;
    readonly update: boolean;
    readonly resultPosition: boolean;
    readonly operator: NumericOperator | null;
    readonly expected: TypeId | null;
    private readonly dependent: uint32 | null;
    private candidates: Candidates | null = null;
    readonly checked: boolean;
    protectedOperation = false;
    callee: NamedCallee | null;
    next: uint32;
    literals: PendingOperands | null = null;
    blocked = false;
    private choice: ExpressionChoice | null = null;
    edges: Edges | null = null;
    present: TypeId | null = null;

    constructor(syntax: Syntax, bindings: Bindings, owner: DeclarationId, node: NodeId, resultPosition: boolean,
        expected: TypeId | null, checked: boolean, position: Position,
        headers: Headers, builder: mut<BodyBuilder>, reports: mut<Reports>) {
        this.position = position;
        this.construction = syntax.kind(node) === "Construct"
            ? constructionTarget(syntax, bindings, owner, node, headers, builder, reports) : null;
        const update = updateOperator(syntax.kind(node));
        this.update = update !== null;
        this.operator = update ?? numericOperator(syntax.kind(node));
        this.dependent = null;
        const form = syntax.kind(node);
        if (form === "StrictEqual" || form === "StrictNotEqual"
            || (this.operator !== null && !shift(this.operator) && syntax.childCount(node) === 2)) {
            const left = !this.update && syntax.literalOnly(syntax.child(node, 0));
            const right = syntax.literalOnly(syntax.child(node, 1));
            if (left !== right) this.dependent = left ? 0 : 1;
        }
        this.expected = expected;
        this.checked = checked;
        this.node = node;
        this.resultPosition = resultPosition;
        this.callee = form === "Call" ? namedCallee(syntax, bindings, owner, node, reports) : null;
        this.next = form === "For" ? syntax.loopInitializer(node) === null ? 0 : 1
            : form === "UninitializedLet" || form === "Arrow" ? syntax.childCount(node)
            : form === "Let" || form === "Const" ? syntax.childCount(node) - 1
            : form === "Construct" || this.callee !== null ? 1 : 0;
    }

    operandRegion(child: NodeId): NodeId | null {
        return this.blocked || this.choice?.enabled() === false ? child : this.inactiveRoot;
    }

    destination(): "Write" | "Update" | null {
        return this.position === "Write" || this.position === "Update" ? this.position : null;
    }

    slot(index: uint32): uint32 { return this.dependent === 0 ? 1 - index : index; }

    childType(this: mut<Visit>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        reports: mut<Reports>): TypeId | null {
        const kind = syntax.kind(this.node);
        if (kind === "Index" && this.next === 1) return headers.types().primitive("UInt32");
        if (kind === "Coalesce") return this.expected ?? this.present;
        if (kind === "Return" || kind === "Let" || kind === "Const" || kind === "GroupedExpression" || (kind === "Conditional" && this.next !== 0)
            || this.callee?.kind === "OverflowScope" || this.callee?.kind === "ComptimeOperation") return this.expected;
        if (this.dependent !== null && this.next === 1) {
            const types = headers.types();
            if (this.operator !== null && overloadable(this.operator)) {
                this.candidates = candidatesFor(syntax, bindings, types, builder, this.node, this.operator, reports);
                if (reports.stopped()) return null;
            }
            if (this.candidates === null) {
                const peer = builder.action(syntax.child(this.node, 1 - this.dependent));
                return peer !== null && numeric(types.kind(peer.type)) !== null ? peer.type : null;
            }
            if (this.candidates.count() !== 1) return null;
            const only = this.candidates.at(0);
            if (!builder.preparation.requireHeader(syntax, headers.inputs.pending(only), this.node, reports)) return null;
            if (!headers.resolved(only) || syntax.typeParameterCount(bindings.definition(only)) !== 0) return null;
            return types.parameterType(headers.callableType(only), this.dependent);
        }
        if (this.operator !== null && overloadable(this.operator) && !syntax.literalOnly(this.node)) return null;
        if ((kind === "Assign" || this.update) && this.next === 1) {
            if (this.operator !== null && shift(this.operator)) return headers.types().primitive("UInt32");
            return builder.action(syntax.child(this.node, 0))?.type ?? null;
        }
        if (this.construction !== null) {
            if (this.construction.kind !== "Construct") return headers.types().argument(this.construction.type, 0);
            const initializer = this.construction.initializer;
            if (initializer !== null) return headers.types().parameterType(initializer.signature, this.next - 1);
        }
        if (kind === "Call") return fixedInput(syntax, headers, builder, this.node, this.callee, this.next, reports);
        if (this.operator === null || comparison(this.operator)) return null;
        if (shift(this.operator) && this.next === 1) return headers.types().primitive("UInt32");
        return this.expected;
    }

    family(syntax: Syntax, bindings: Bindings, types: Types, builder: BodyBuilder, reports: mut<Reports>): Candidates | null {
        if (this.dependent !== null) return this.candidates;
        if (this.operator === null || !overloadable(this.operator)) return null;
        return candidatesFor(syntax, bindings, types, builder, this.node, this.operator, reports);
    }

    defer(this: mut<Visit>, operand: PendingLiteral | PendingArrow): void {
        if (this.literals === null) this.literals = new PendingOperands();
        this.literals.add(this.slot(this.next - 1), operand);
    }

    beforeArm(this: mut<Visit>, syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: mut<Types>,
        locals: mut<LocalFlow>, reports: mut<Reports>): void {
        if (this.next === 2 && this.choice?.kind === "Conditional") {
            this.choice.alternate(locals.writes, types, reports);
            return;
        }
        const kind = syntax.kind(this.node);
        if (this.next !== 1 || (kind !== "Conditional" && kind !== "Coalesce" && kind !== "LogicalAnd" && kind !== "LogicalOr")) return;
        const test = syntax.child(this.node, 0);
        const site = syntax.span(this.node);
        let decision: Edges | null;
        if (kind === "Coalesce") {
            const subject = builder.action(test);
            const cases = subject === null ? null : partition(types, subject.type, types.primitive("Absence"), reports, site);
            if (reports.stopped()) return;
            this.present = cases?.remaining ?? null;
            decision = absentEdges(syntax, builder, owner, types, test, cases, locals.writes);
        } else {
            decision = testEdges(syntax, builder, owner, types, test, this.edges, locals, reports);
            if (reports.stopped()) return;
        }
        if (this.blocked) decision = new Edges("Neither", null);
        this.edges = null;
        this.choice = new ExpressionChoice(kind, this.node, site, decision, locals.writes, types, reports);
    }

    finishArms(this: mut<Visit>, syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: mut<Types>,
        locals: mut<LocalFlow>, reports: mut<Reports>): boolean {
        if (this.choice === null) return true;
        if (!this.choice.finish(syntax, builder, owner, locals, types, this.node, this.edges, reports)) return false;
        this.blocked = this.blocked || !this.choice.continues();
        this.edges = this.choice.result;
        return true;
    }

    completeChild(this: mut<Visit>, syntax: Syntax, edges: Edges | null, blocked: boolean): void {
        if (edges !== null) {
            const kind = syntax.kind(this.node);
            if (kind === "GroupedExpression" || kind === "LogicalNot" || kind === "If" || kind === "For" || kind === "While" || kind === "LogicalOr"
                || kind === "LogicalAnd" || (kind === "Conditional" && this.next === 1)) this.edges = edges;
        }
        if (!blocked) return;
        if (this.choice === null) this.blocked = true;
        else this.choice.stop();
    }
}

function name(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers,
    builder: BodyBuilder, visit: Visit, locals: LocalFlow, reports: mut<Reports>): Action | null {
    const types = headers.types();
    const node = visit.node;
    const target = bindings.expressionValue(syntax, owner, node);
    if (target === null) return bindings.missingValue(node, reports);
    if (target === "Absence") return new EvaluationAction("Absence", types.primitive("Absence"));
    if (target.kind === "Local") {
        return locals.access(syntax, types, builder, node, target.declaration,
            visit.destination(), visit.position === "Receiver", visit.resultPosition, reports);
    }
    if (target.kind === "StaticParameter") {
        const variable = headers.typeAt(target.binder);
        if (variable === null) return null;
        const domain = types.staticDomain(variable);
        if (domain === null) return null;
        if (!builder.preparation.trial() && visit.destination() !== null) {
            reports.report(Finding.local("LOCAL02", syntax.span(node), syntax.span(syntax.child(target.binder, 0))));
            return null;
        }
        return new StaticRead(domain, variable);
    }
    if (target.kind === "Constant") {
        if (!builder.preparation.requireHeader(syntax, headers.inputs.pending(target.owner), node, reports)) return null;
        if (!headers.resolved(target.owner)) {
            if (syntax.localType(bindings.definition(target.owner)) === null && builder.preparation.current()?.kind !== "Initializer") {
                builder.preparation.needType(syntax, target.owner, node, reports);
            }
            return null;
        }
        const origin = bindings.nameNode(target.owner);
        const type = headers.declaredType(target.owner);
        if (!builder.preparation.trial() && visit.destination() !== null) {
            reports.report(Finding.local("LOCAL02", syntax.span(node), syntax.span(origin)));
            return null;
        }
        if (!builder.preparation.trial() && visit.resultPosition && !supportsCopy(types, type, "ImplicitlyCopyable", reports, syntax.span(node))) {
            if (!reports.stopped()) reports.report(Finding.mismatch("BODY04", syntax.span(node),
                syntax.span(origin), "ImplicitlyCopyable", types.kind(type)));
            return null;
        }
        return new ConstantRead(type, target.owner, bindings.definition(target.owner));
    }
    if (target.kind === "Constructor" && visit.position === "Receiver") {
        return new ClassQualifier(types.primitive("Void"), target.owner);
    }
    if (target.kind !== "Parameter" && target.kind !== "Family") {
        reports.report(Finding.unselected(syntax.span(node), target.kind === "Constructor"
            ? syntax.span(bindings.nameNode(target.owner)) : null));
        return null;
    }
    if (target.kind === "Family") {
        const first = target.at(0);
        if (target.count() !== 1 || syntax.typeParameterCount(bindings.definition(first)) !== 0) {
            reports.report(Finding.unselected(syntax.span(node), syntax.span(bindings.nameNode(first))));
            return null;
        }
        if (!builder.preparation.requireHeader(syntax, headers.inputs.pending(first), node, reports)) return null;
        if (!headers.resolved(first)) return null;
        return new NamedFunction("FunctionValue", headers.callableType(first), first, 0, null);
    }
    const position = target.slot;
    if (locals.arrow !== null && !builder.preparation.trial()) {
        reports.report(Finding.access("ARROW02", syntax.span(node), syntax.span(syntax.parameter(bindings.definition(owner), position))));
        return null;
    }
    const signature = headers.callableType(owner);
    const storage = types.parameterType(signature, position);
    const binding = syntax.parameter(bindings.definition(owner), position);
    const writes = locals.writes;
    const mode = types.parameterAccess(signature, position);
    if (!builder.preparation.trial() && mode === "OwnedArgument" && visit.destination() !== "Write") {
        if (!writes.readableLocal(binding, true)) {
            reports.report(Finding.local("LOCAL01", syntax.span(node), syntax.span(binding)));
            return null;
        }
        if (visit.position !== "Receiver" && writes.live() && writes.holes.first() !== null
            && !writes.holes.available(writes.places().root(binding, storage), false, syntax.span(node), reports)) return null;
    }
    const type = visit.destination() === "Write" ? storage : writes.rootView(binding, storage);
    if (visit.destination() !== null) {
        if (!builder.preparation.trial() && mode === "ReadArgument") {
            reports.report(Finding.access("ACCESS01", syntax.span(node), syntax.span(binding)));
            return null;
        }
        return new ParameterAccess("ParameterPlace", type, position, storage);
    }
    if (!visit.resultPosition) return new ParameterAccess("ParameterRead", type, position, storage);
    if (!builder.preparation.trial() && !supportsCopy(types, type, "ImplicitlyCopyable", reports, syntax.span(node))) {
        if (!reports.stopped()) {
            const parameter = syntax.parameter(bindings.definition(owner), position);
            reports.report(Finding.mismatch("BODY04", syntax.span(node), syntax.span(parameter),
                "ImplicitlyCopyable", types.kind(type)));
        }
        return null;
    }
    return new ParameterAccess("ParameterCopy", type, position, storage);
}

function condition(syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId, reports: mut<Reports>): boolean {
    const operand = builder.action(node);
    if (operand === null) return false;
    const kind = types.kind(operand.type);
    if (kind === "Boolean" || kind === "Never") return true;
    reports.report(Finding.mismatch("BODY03", syntax.span(node), null, "Boolean", kind));
    return false;
}

function logical(syntax: Syntax, builder: BodyBuilder, types: mut<Types>, node: NodeId, reports: mut<Reports>): Action | null {
    const kind = syntax.kind(node);
    const left = condition(syntax, builder, types, syntax.child(node, 0), reports);
    if (reports.stopped()) return null;
    if (kind === "LogicalNot") return left ? new EvaluationAction("Not", types.primitive("Boolean")) : null;
    const right = condition(syntax, builder, types, syntax.child(node, 1), reports);
    if (!left || !right) return null;
    return new EvaluationAction(kind === "LogicalAnd" ? "AndThen" : "OrElse", types.primitive("Boolean"));
}

function equality(syntax: Syntax, bindings: Bindings, builder: BodyBuilder, types: mut<Types>, node: NodeId, reports: mut<Reports>): Action | null {
    const first = syntax.child(node, 0);
    const second = syntax.child(node, 1);
    const left = builder.action(first);
    const right = builder.action(second);
    if (left === null || right === null) return null;
    const kind = types.kind(left.type);
    const other = types.kind(right.type);
    if (kind === "Void" || other === "Void") {
        reports.report(Finding.mismatch("BODY03", syntax.span(kind === "Void" ? first : second), null, "Scalar", "Void"));
        return null;
    }
    if (kind !== "Absence" && other !== "Absence" && kind !== "Never" && other !== "Never") {
        const identity = kind === "Nominal" && bindings.referenceRole(types.nominalOwner(left.type)) !== null;
        if (!identity && kind !== "String" && kind !== "Boolean" && numeric(kind) === null) {
            reports.report(Finding.mismatch("BODY03", syntax.span(first), null, "Scalar", kind));
            return null;
        }
        if (left.type.index() !== right.type.index()) {
            reports.report(Finding.mismatch("BODY03", syntax.span(second), syntax.span(first), kind, other));
            return null;
        }
    }
    const operation = syntax.kind(node) === "StrictEqual" ? "Equal" : "NotEqual";
    return new EvaluationAction(operation, types.primitive("Boolean"));
}

function coalesce(syntax: Syntax, builder: BodyBuilder, types: mut<Types>, visit: Visit,
    reports: mut<Reports>): Coalesce | null {
    const node = visit.node;
    const first = syntax.child(node, 0);
    const second = syntax.child(node, 1);
    const left = builder.action(first);
    const right = builder.action(second);
    if (left === null || right === null) return null;
    const kind = types.kind(left.type);
    const other = types.kind(right.type);
    if (kind === "Void" || other === "Void") {
        reports.report(Finding.mismatch("BODY03", syntax.span(kind === "Void" ? first : second), null, "Value", "Void"));
        return null;
    }
    const present = visit.present ?? left.type;
    const result = kind === "Never" ? left.type : join(types, present, right.type, visit.expected, reports, syntax.span(node));
    if (result === null) {
        if (!reports.stopped()) reports.report(Finding.mismatch("BODY03", syntax.span(second), syntax.span(first),
            types.kind(present), other));
        return null;
    }
    return new Coalesce(result, present);
}

function conditional(syntax: Syntax, builder: BodyBuilder, types: mut<Types>, node: NodeId, expected: TypeId | null,
    reports: mut<Reports>): Action | null {
    const valid = condition(syntax, builder, types, syntax.child(node, 0), reports);
    if (reports.stopped()) return null;
    const first = syntax.child(node, 1);
    const second = syntax.child(node, 2);
    const left = builder.action(first);
    const right = builder.action(second);
    if (left === null || right === null) return null;
    const type = join(types, left.type, right.type, expected, reports, syntax.span(node));
    if (type === null) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY03", syntax.span(second), syntax.span(first),
                types.kind(left.type), types.kind(right.type)));
        }
        return null;
    }
    return valid ? new EvaluationAction("Conditional", type) : null;
}

export function checkResult(syntax: Syntax, builder: BodyBuilder, types: Types, annotation: NodeId, node: NodeId,
    expected: TypeId, reports: mut<Reports>): boolean {
    const statement = syntax.kind(node) === "Return";
    const bare = statement && syntax.childCount(node) === 0;
    const value = statement && !bare ? syntax.child(node, 0) : node;
    const actual = bare ? types.primitive("Void") : builder.action(value)?.type ?? null;
    if (actual === null) return false;
    if (!accepts(types, expected, actual, reports, syntax.span(value))) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY02", syntax.span(value), syntax.span(annotation),
                types.kind(expected), types.kind(actual)));
        }
        return false;
    }
    return true;
}

function decide(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId, builder: mut<BodyBuilder>,
    visit: Visit, locals: mut<LocalFlow>, reports: mut<Reports>): Action | Methods | null {
    const node = visit.node;
    const types = headers.types();
    if (visit.operator !== null) {
        const family = visit.family(syntax, bindings, types, builder, reports);
        if (reports.stopped()) return null;
        return arithmetic(syntax, builder, headers, node, visit.operator, visit.literals,
            visit.expected, visit.checked, visit.update, family, reports);
    }
    switch (syntax.kind(node)) {
        case "While":
        case "For":
        case "If": {
            const test = syntax.kind(node) === "If" ? syntax.child(node, 0) : syntax.loopTest(node);
            const result = types.primitive("Void");
            if (test === null) return new Branch(result, "Then", null);
            if (!condition(syntax, builder, types, test, reports)) return null;
            if (visit.blocked) return new Branch(result, "Neither", null);
            const edges = testEdges(syntax, builder, bindings.definition(owner), types, test, visit.edges, locals, reports);
            if (reports.stopped()) return null;
            return new Branch(result, edges?.outcome ?? "Either", edges?.refinement ?? null);
        }
        case "TrueLiteral": return new EvaluationAction("True", types.primitive("Boolean"));
        case "FalseLiteral": return new EvaluationAction("False", types.primitive("Boolean"));
        case "StringLiteral": return new EvaluationAction("String", types.primitive("String"));
        case "NullLiteral": return new EvaluationAction("Absence", types.primitive("Absence"));
        case "Construct": return checkConstruction(syntax, bindings, types, node, builder, visit.construction, visit.literals, reports);
        case "Arrow": return formClosure(syntax, headers, builder, bindings.definition(owner), node, visit.expected, reports);
        case "This":
            if (locals.arrow !== null && !builder.preparation.trial()) {
                const definition = bindings.definition(owner);
                if (syntax.kind(definition) === "Method" || syntax.kind(definition) === "Constructor") {
                    const origin = syntax.receiver(definition) ?? bindings.nameNode(owner);
                    reports.report(Finding.access("ARROW02", syntax.span(node), syntax.span(origin)));
                    return null;
                }
            }
            return receiver(syntax, bindings, owner, headers, node, visit.position === "Receiver",
                visit.resultPosition, locals.writes, builder.preparation.trial(), reports);
        case "Index": return selectIndex(syntax, bindings, owner, headers, node, builder, locals,
            visit.destination(), visit.resultPosition, reports);
        case "Member": return selectMember(syntax, bindings, owner, headers, node, builder, locals.writes,
            visit.destination(), visit.position === "Callee", visit.position === "Receiver", visit.resultPosition, reports);
        case "Let":
        case "Const":
        case "UninitializedLet": return declareLocal(syntax, headers, builder, node, reports);
        case "Assign": {
            const place = builder.action(syntax.ungroup(syntax.child(node, 0)));
            if (place?.kind === "ParameterPlace") {
                const right = syntax.child(node, 1);
                const source = builder.action(right);
                if (source === null) return null;
                if (!accepts(types, place.type, source.type, reports, syntax.span(right))) {
                    const formal = syntax.parameter(bindings.definition(owner), place.parameter);
                    if (!reports.stopped()) reports.report(Finding.mismatch("BODY02", syntax.span(right),
                        syntax.span(formal), types.kind(place.type), types.kind(source.type)));
                    return null;
                }
                const binding = syntax.parameter(bindings.definition(owner), place.parameter);
                const writes = locals.writes;
                if (writes.live() && writes.holes.first() !== null
                    && types.parameterAccess(headers.callableType(owner), place.parameter) === "OwnedArgument"
                    && !writes.holes.available(writes.places().root(binding, place.storage), false, syntax.span(node), reports)) return null;
                const state = writes.installLocal(binding, true);
                const action = state === "Empty" ? "InitializeParameter" : state === "Partial" ? "ConditionalParameterWrite" : "ReplaceParameter";
                if (!writes.invalidateBinding(binding, place.storage, syntax.span(node), reports)) return null;
                return new ParameterAccess(action, types.primitive("Void"), place.parameter, place.storage);
            }
            return place?.kind === "LocalPlace" ? locals.assign(syntax, types, builder, node, place, reports)
                : assignProjection(syntax, bindings, headers, node, builder, locals.writes, reports);
        }
        case "ValueName": return name(syntax, bindings, owner, headers, builder, visit, locals, reports);
        case "GroupedExpression": {
            if (visit.callee?.kind === "Methods") return visit.callee;
            const child = builder.action(syntax.child(node, 0));
            return child === null ? null : new EvaluationAction("Group", child.type);
        }
        case "LogicalNot":
        case "LogicalAnd":
        case "LogicalOr": return logical(syntax, builder, types, node, reports);
        case "StrictEqual":
        case "StrictNotEqual": return equality(syntax, bindings, builder, types, node, reports);
        case "Coalesce": return coalesce(syntax, builder, types, visit, reports);
        case "Conditional":
            return conditional(syntax, builder, types, node, visit.expected, reports);
        case "Call":
            if ((visit.callee?.kind === "Family" || visit.callee?.kind === "Methods") && visit.callee.count() > 1
                && locals.writes.live() && locals.writes.choices()?.open(node)) visit.alternatives = new Alternatives();
            return checkCall(syntax, bindings, headers, owner, builder, node, visit.callee, visit.literals,
                visit.expected, visit.checked, visit.protectedOperation, visit.alternatives, locals, reports);
        case "ForUpdate":
        case "ExpressionStatement":
            return builder.action(syntax.child(node, 0)) === null ? null : new EvaluationAction("Discard", types.primitive("Void"));
        case "Return": {
            const arrow = locals.arrow;
            const destination = arrow?.result ?? headers.resultType(owner);
            const annotation = arrow !== null ? syntax.arrowResult(arrow.site) ?? arrow.site
                : syntax.kind(bindings.definition(owner)) === "Constructor" ? bindings.nameNode(owner) : headers.annotation(owner);
            return checkResult(syntax, builder, types, annotation, node, destination, reports)
                ? new EvaluationAction("Return", destination) : null;
        }
        default: throw new Error("Unexpected body operation");
    }
}

export function checkStatement(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId,
    builder: mut<BodyBuilder>, root: NodeId, locals: mut<LocalFlow>,
    reports: mut<Reports>, requests: mut<List<NodeId>> | null = null): ExitKind | null {
    const pending = new List<Visit>();
    const definition = bindings.definition(owner);
    const trial = builder.preparation.trial();
    if (trial) locals.beginTest();
    let checkPlaces = false;
    let inactive: PairIndex | null = null;
    const form = syntax.kind(root);
    const initializer = requests !== null;
    const annotation = initializer ? syntax.localType(definition) : form === "Let" || form === "Const" ? syntax.localType(root) : null;
    if (!prepareInputs(syntax, bindings, headers, builder, locals, root, reports)) return null;
    const expressionBody = locals.arrow !== null && syntax.arrowBody(locals.arrow.site).index() === root.index();
    const destination = form === "Return" || expressionBody ? locals.arrow?.result ?? headers.resultType(owner)
        : annotation === null ? null : headers.typeAt(annotation);
    const statement = new Visit(syntax, bindings, owner, root, initializer || expressionBody, destination, false, "Value", headers, builder, reports);
    if (!locals.writes.live()) statement.inactiveRoot = root;
    pending.append(statement);
    while (pending.count() !== 0) {
        const visit = pending.at(pending.count() - 1);
        const node = visit.node;
        const kind = syntax.kind(node);
        if (kind === "Call" && visit.next === 1) {
            visit.next = syntax.firstArgument(node);
            const list = locals.writes.hasTransfers() ? syntax.typeArguments(node) : null;
            if (list !== null) {
                const count = syntax.childCount(list);
                if (!reports.admitWork("flow", count, syntax.span(list))) return null;
                for (let slot: uint32 = 0; slot < count; slot += 1) {
                    const term = syntax.child(list, slot);
                    const source = builder.inputSource(term);
                    if (source?.kind === "Local" && syntax.kind(source.declaration) === "Const") {
                        locals.writes.observeInput(term, source.declaration);
                    }
                }
            }
        }
        const end = kind === "For" ? (syntax.loopInitializer(node) === null ? 0 : 1) + (syntax.loopTest(node) === null ? 0 : 1)
            : kind === "Member" || kind === "If" || kind === "While" ? 1 : syntax.childCount(node);
        if (visit.next < end) {
            if (visit.next === 1 || visit.next === 2) {
                visit.beforeArm(syntax, builder, definition, headers.types(), locals, reports);
                if (reports.stopped() || builder.preparation.pending()) return null;
            }
            const child = syntax.child(node, visit.slot(visit.next));
            const position = kind === "Member" ? "Receiver"
                : kind === "Assign" && visit.next === 0 ? "Write"
                : visit.update && visit.next === 0 ? "Update"
                : kind === "GroupedExpression" ? visit.position
                : kind === "Call" && visit.next === 0 ? "Callee" : "Value";
            const result = visit.construction?.kind === "FixedArrayElements"
                || kind === "Return" || kind === "Let" || kind === "Const" || (kind === "Assign" && visit.next === 1) || (visit.resultPosition
                && (kind === "Coalesce" || kind === "GroupedExpression" || (kind === "Conditional" && visit.next !== 0)));
            const expected = visit.childType(syntax, bindings, headers, builder, reports);
            if (reports.stopped() || builder.preparation.pending()) return null;
            visit.next += 1;
            if (expected === null && !initializer && (visit.callee?.kind === "Family" || visit.callee?.kind === "Methods")) {
                const site = contextualArrow(syntax, child);
                if (site !== null) {
                    if (!prepareInputs(syntax, bindings, headers, builder, locals, site, reports)) return null;
                    visit.defer(new PendingArrow(site, headers));
                    continue;
                }
            }
            if (visit.blocked) locals.writes.enter(false);
            if (!prepareInputs(syntax, bindings, headers, builder, locals, child, reports)) return null;
            const operand = new Visit(syntax, bindings, owner, child, result, expected,
                visit.checked || visit.callee?.kind === "OverflowScope", position, headers, builder, reports);
            operand.inactiveRoot = visit.operandRegion(child);
            operand.runtime = visit.runtime && !visit.blocked && visit.callee?.kind !== "ComptimeOperation";
            pending.append(operand);
            if (reports.stopped()) return null;
            continue;
        }
        pending.pop();
        if (!visit.finishArms(syntax, builder, definition, headers.types(), locals, reports) || builder.preparation.pending()) return null;
        if (kind === "IntegerLiteral" || kind === "FloatLiteral") {
            const literal = prepareLiteral(syntax, node, kind, reports);
            if (reports.stopped()) return null;
            if (literal === null) {
                if (pending.count() === 0) return null;
                continue;
            }
            if (pending.count() === 0) return literal.commit(syntax, builder, headers.types(), node, destination, reports) ? "Normal" : null;
            pending.at(pending.count() - 1).defer(literal);
            continue;
        }
        if (visit.literals !== null && kind !== "Call" && kind !== "Construct") {
            const first = visit.literals.at(0);
            if (first !== null && (kind === "GroupedExpression" || (first.sign === null && (kind === "UnaryMinus" || kind === "UnaryPlus")))) {
                const value = kind === "GroupedExpression" ? first : new PendingLiteral(first.value, kind === "UnaryMinus" ? "Minus" : "Plus");
                if (pending.count() === 0) return value.commit(syntax, builder, headers.types(), node, destination, reports) ? "Normal" : null;
                pending.at(pending.count() - 1).defer(value);
                continue;
            }
            if (visit.operator === null) {
                const expected = kind === "Assign" ? builder.action(syntax.child(node, 0))?.type ?? null : visit.expected ?? visit.present;
                resolveOperands(syntax, builder, headers.types(), node, visit.literals, expected, visit.operator, reports);
                if (reports.stopped()) return null;
            }
        }
        if (trial && kind === "Assign") {
            const target = builder.action(syntax.ungroup(syntax.child(node, 0)));
            if (target !== null && target.kind !== "LocalPlace" && target.kind !== "ParameterPlace" && target.kind !== "FieldPlace") {
                const right = syntax.child(node, 1);
                const value = builder.action(right);
                if (value === null || !accepts(headers.types(), target.type, value.type, reports, syntax.span(right))) return null;
                return visit.blocked ? "NoReturn" : "Normal";
            }
        }
        const decision = decide(syntax, bindings, headers, owner, builder, visit, locals, reports);
        let action = decision?.kind === "Methods" ? null : decision;
        if (action?.kind === "Comptime" && checkPlaces
            && !checkAccess(syntax, bindings, headers, owner, builder, locals.writes, syntax.argument(node, 0), inactive, reports)) action = null;
        if (!initializer && (action?.kind === "Arithmetic" || action?.kind === "Compound") && shift(action.operator)) {
            if (!checkCount(syntax, builder, headers.types(), locals.constants(), node, action, reports)) action = null;
        }
        if (reports.stopped() || builder.preparation.pending()) return null;
        if (action !== null) {
            builder.decide(node, action);
            if (!trial && visit.inactiveRoot !== null && locals.writes.locate(syntax, definition, action) !== null) {
                if (inactive === null) inactive = new PairIndex();
                inactive.insert(node.index(), 0, visit.inactiveRoot.index());
            }
            if (!trial && !builder.failures.observe(syntax, node, action,
                visit.runtime && !visit.blocked && locals.writes.live(), locals.writes.holes.first(), reports)) return null;
            if (!trial && action.kind === "Comptime") {
                if (requests !== null) requests.append(node);
                else if (!syntax.isTemplate(owner.index()) && !locals.constants().request(syntax, builder, headers.types(), node, reports)) return null;
            }
            locals.writes.observe(syntax, definition, node, action, reports);
            if (reports.stopped()) return null;
            const alternatives = visit.alternatives?.viable ?? null;
            const method = visit.callee?.kind === "Methods" ? visit.callee : null;
            const effect = alternatives === null ? "Known" : applyAlternatives(syntax, builder, definition, locals.writes,
                node, action, method, alternatives, headers.types(), reports);
            if (effect === null) return null;
            if (effect === "PendingExit") visit.conditionalExit = true;
            if (needsAccessCheck(headers, action)) {
                checkPlaces = !trial;
                if (effect === "Known" && !forgetReplacements(syntax, headers, builder, definition, locals.writes, node, action, reports)) return null;
            }
        }
        const produces = visit.position !== "Write" && kind !== "UninitializedLet";
        const producedType = action === null ? null : action.kind === "OperatorUpdate"
            ? headers.types().resultType(action.signature) : action.type;
        const blocked = visit.blocked || (!visit.conditionalExit && produces && producedType !== null && headers.types().kind(producedType) === "Never");
        if (pending.count() === 0) {
            if (action === null) return null;
            if (checkPlaces && !checkAccess(syntax, bindings, headers, owner, builder, locals.writes, root, inactive, reports)) return null;
            if (blocked) return "NoReturn";
            return kind === "Return" ? "Return" : "Normal";
        }
        const parent = pending.at(pending.count() - 1);
        if (decision?.kind === "Methods") parent.callee = decision;
        if (visit.callee?.kind !== "OverflowScope" && (visit.protectedOperation
            || ((action?.kind === "Arithmetic" || action?.kind === "Convert") && action.policy === "Checked"))) {
            parent.protectedOperation = true;
        }
        if (visit.conditionalExit && syntax.kind(parent.node) === "GroupedExpression") parent.conditionalExit = true;
        parent.completeChild(syntax, visit.edges, blocked);
    }
    throw new Error("Missing statement");
}
