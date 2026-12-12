import type { Diagnostic, Result, UnitRequest } from "../diag/contract.js";
import type { DefId, NodeId, NodeRef, Origin, TyId } from "../ids/contract.js";
import type { BindingScope, BindingVector, SignatureRequest, TypeBinding, TypePublicationStop } from "../ir-types/contract.js";
import { resourceLimitDiagnostic } from "../diag/index.js";
import type { HirNode } from "../ir-hir/contract.js";
import { checkedReferenceClass, nativeConstructorArgumentsOf } from "../ir-hir/index.js";
import type { AppliedClassBase, NominalSelection, BoundMethodCallee, CandidateArgument, CheckedConstruction, ConstructionTarget, InheritedConstructorStep, NominalViewAnswer } from "../ir-infer/contract.js";
import { admitTypePublicationStep, internTypeGraph, prepareClassBindings, readSignature, readType, refuseTypeConstruction, rigidBindings, substituteSignature, viewTypes, visitNominalInstanceDeclarations } from "../ir-types/index.js";
import type { ClassSelectionDeps, ClassSelectionSolveAnswer, CompleteNominalSelection, GroupSolution, InferDeps, InferPaused, InferStep, ReadClassSelection, SolveRequest } from "./contract.js";
import { issueClassSelectionSolve } from "./solve-pause.js";
import { collectOriginalFact } from "./constraints.js";
import { callerDefect, notInferredYet } from "./frontier.js";

const PORT = "ConstructionTarget";
const noInheritedConstructors: readonly InheritedConstructorStep[] = [];
type Refusal = Extract<Result<never>, { readonly kind: "refused" }>;
type Step<State> = InferStep<GroupSolution, SolveRequest, InferPaused<State>>;

interface ClassSelectionWork<Next> {
  readonly admit: (work?: number, records?: number) => TypePublicationStop | null;
  readonly stopped: (failure: TypePublicationStop) => Next;
  readonly pause: ReadClassSelection<Next>;
  readonly refuseForm: (definition: DefId) => Next;
  readonly walk: (instance: TyId, root: { readonly owner: DefId; readonly node: NodeId | null },
    caller: BindingVector, observe: (edge: AppliedClassBase, bindings: BindingVector) => TypePublicationStop | null,
    visit: (instance: TyId, definition: DefId, item: Extract<HirNode, { readonly kind: "ClassDeclaration" | "ClassExpression" }>, bindings: BindingVector, base: () => Next) => Next,
    missingBase: () => Next) => Next;
  readonly unavailable: (answer: Extract<ClassSelectionSolveAnswer, { readonly kind: "heritageOf" | "classInterfaceOf" }>["value"]) => Next;
}

function classSelection<Next>(deps: ClassSelectionDeps, occurrence: NodeRef, origin: Origin, unit: UnitRequest,
  read: ReadClassSelection<Next>, refused: (failure: Refusal) => Next, choose: (work: ClassSelectionWork<Next>) => Next): Next {
  const admit = (work = 1, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const stopped = (failure: TypePublicationStop): Next => refused(refuseTypeConstruction(deps.typeWork, failure, origin, unit));
  const pause: ReadClassSelection<Next> = (request, resume) => {
    const paid = admit(1, 4);
    if (paid !== null) return stopped(paid);
    return read(request, resume);
  };
  const refuseForm = (definition: DefId): Next => pause({ kind: "form-cut", definition, at: occurrence },
    () => callerDefect(PORT, "a refused declaration cannot resume construction"));

  const start = admit(1, 2);
  if (start !== null) return stopped(start);
  const unavailable: ClassSelectionWork<Next>["unavailable"] = answer => {
    if (answer.kind !== "unavailable") return callerDefect(PORT, "an available heritage answer cannot become an unavailable cause");
    const diagnostics = new Set<Diagnostic>();
    collectOriginalFact(deps, answer.fact, diagnostics);
    const [first, ...rest] = diagnostics;
    if (first !== undefined) return refused({ kind: "refused", diagnostics: [first, ...rest] });
    return notInferredYet(PORT, "an unavailable original class heritage operand", origin);
  };
  const walk: ClassSelectionWork<Next>["walk"] = (instance, root, caller, observe, visit, missingBase) => {
    const visited = new Set<DefId>();
    const bindingsOf = prepareClassBindings(caller, deps.bindingScopeOf, admit, message => callerDefect(PORT, message));

    function advance(instance: TyId, entry: { readonly owner: DefId; readonly node: NodeId | null } | null): Next {
      const row = admit();
      if (row !== null) return stopped(row);
      const type = readType(deps.types, instance);
      if (type.kind !== "declared" || type.facet !== "instance" || type.extent !== null
        || entry !== null && type.definition !== entry.owner)
        return callerDefect(PORT, "a class selection must follow its actual nominal instance");
      const definition = type.definition;
      const identity = admit(1 + definition.length, 1);
      if (identity !== null) return stopped(identity);
      if (visited.has(definition)) return callerDefect(PORT, "applied class heritage repeats an actual class");
      visited.add(definition);
      if (deps.structuralCuts.declaration(definition)) return refuseForm(definition);
      const item = deps.itemOf(definition);
      if ((item.kind !== "ClassDeclaration" && item.kind !== "ClassExpression") || item.tsonic.definition !== definition
        || entry?.node != null && item.id !== entry.node)
        return callerDefect(PORT, "applied class heritage requires its actual Checked class");
      const bindings = bindingsOf(instance, definition, type.arguments);
      if ("kind" in bindings) return stopped(bindings);
      return visit(instance, definition, item, bindings, () => {
        const request = { instance, declaration: definition, bindings };
        return pause({ kind: "heritageOf", request }, answer => {
          const read = admit();
          if (read !== null) return stopped(read);
          if (answer.kind !== "heritageOf" || answer.request !== request || answer.value.instance !== instance
            || answer.value.declaration.owner !== definition || answer.value.declaration.node !== item.id)
            return callerDefect(PORT, "class selection requires its actual applied heritage answer");
          const heritage = answer.value;
          if (heritage.kind === "base") {
            const retained = observe(heritage, bindings);
            if (retained !== null) return stopped(retained);
            return advance(heritage.base, null);
          }
          return heritage.kind === "unavailable" ? unavailable(heritage) : missingBase();
        });
      });
    }
    return advance(instance, root);
  };
  return choose({ admit, stopped, pause, refuseForm, walk, unavailable });
}

function groupClassSelection<State>(deps: InferDeps<State>, occurrence: NodeRef, origin: Origin, unit: UnitRequest,
  earned: () => readonly Diagnostic[], choose: (work: ClassSelectionWork<Step<State>>) => Step<State>): Step<State> {
  return classSelection(deps, occurrence, origin, unit, (request, resume) => {
    const paused = issueClassSelectionSolve(deps, occurrence, request, { resume });
    return { kind: "paused", requests: paused.requests, paused, earned: earned() };
  }, failure => {
    const [first, ...rest] = earned();
    return { kind: "done", value: first === undefined ? failure : { kind: "refused", diagnostics: [first, ...rest, ...failure.diagnostics] } };
  }, choose);
}

function missingDeclaringClass(): never {
  return callerDefect(PORT, "the selected declaring class was not reached by its checked heritage");
}

export function selectCompositeMethod<State>(deps: InferDeps<State>, method: BoundMethodCallee, receiver: TyId,
  at: NodeRef, origin: Origin, unit: UnitRequest, earned: () => readonly Diagnostic[],
  finish: (selection: BoundMethodCallee | Refusal) => Step<State>): Step<State> {
  return groupClassSelection(deps, at, origin, unit, earned, ({ admit, stopped, refuseForm }) => {
    const start = admit(3 + method.declaration.length);
    if (start !== null) return stopped(start);
    if (deps.structuralCuts.declaration(method.declaration)) return refuseForm(method.declaration);
    const declaration = deps.itemOf(method.declaration);
    if ((declaration.kind !== "MethodSignature" && declaration.kind !== "MethodDeclaration")
      || declaration.tsonic.definition !== method.declaration || declaration.tsonic.parent === null)
      return callerDefect(PORT, "a selected method requires its actual declaring owner");
    const owner = declaration.tsonic.parent;
    const lookup = admit(2 + owner.length);
    if (lookup !== null) return stopped(lookup);
    if (deps.structuralCuts.declaration(owner)) return refuseForm(owner);
    const projected = deps.declaringMemberInstance(receiver, owner, origin, unit);
    if (projected.kind === "refused") return finish(projected);
    const applied = projected.value;
    if (typeof applied !== "number") return refuseForm(applied.marker);
    const retain = admit(3, 1);
    if (retain !== null) return stopped(retain);
    const bindings = method.bindings;
    const self = bindings.selfBindings.at(-1);
    if (self?.kind !== "bound" || self.owner !== owner)
      return callerDefect(PORT, "a selected instance method must retain its declaring receiver binding");
    if (method.offer.kind !== "available") return callerDefect(PORT, "a selected method requires its admitted call offer");
    const offer = method.offer.value;
    let scope = bindings;
    if (self.type !== applied) {
      const term = readType(deps.types, applied);
      if (term.kind !== "declared" || term.definition !== owner || term.facet !== "instance")
        return callerDefect(PORT, "an applied method needs its declaring instance's actual native arguments");
      const lexical = prepareClassBindings(bindings, deps.bindingScopeOf, admit, message => callerDefect(PORT, message))(applied, owner, term.arguments);
      if ("kind" in lexical) return stopped(lexical);
      const retained = admit(2, 1);
      if (retained !== null) return stopped(retained);
      scope = { ...lexical, methodBindings: bindings.methodBindings };
    }
    const original = readSignature(deps.types, offer.advertised.signature);
    if (original.kind !== "call" || original.declaration !== method.declaration)
      return callerDefect(PORT, "a selected method designator needs its own declared signature");
    let valueSignature = offer.advertisedSignature;
    if (scope !== bindings || original.typeParameters.length !== 0) {
      const roots = admit(1, 1);
      if (roots !== null) return stopped(roots);
      const result = substituteSignature(deps.types, [original.id], scope, deps.typeExpansion, "lexical", deps.typeWork);
      if (result.kind === "resource-limit") {
        if (result.dimension === "work" || result.dimension === "created-records") return stopped(result);
        return finish({ kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "infer", limit: `type expansion ${result.dimension}`,
          maximum: result.maximum, site: { kind: "source", origin }, unit: { request: unit, position: { kind: "result" } } })] });
      }
      const signature = result.value[0];
      if (signature === undefined) return callerDefect(PORT, "a receiver-bound method needs its actual lexical signature");
      valueSignature = signature;
    }
    const table = viewTypes(deps.types);
    const result = internTypeGraph({ types: deps.types, work: deps.typeWork }, { typeBase: table.terms.length,
      signatureBase: table.signatures.length, terms: [{ kind: "callable", calls: [valueSignature], constructs: [] }], signatures: [] });
    if (result.kind !== "complete") return stopped(result);
    const designatorRead = result.value.types[0];
    if (designatorRead === undefined) return callerDefect(PORT, "a selected method requires its admitted callable type");
    return finish({ ...method, designatorRead, bindings: scope });
  });
}

export function reachedMethodScope<State>(deps: InferDeps<State>, method: BoundMethodCallee, receiver: TyId, caller: BindingVector,
  admit: (work: number, records: number) => TypePublicationStop | null):
  { readonly kind: "checked" | "composite" } | { readonly kind: "native"; readonly bindings: BindingVector } | { readonly kind: "resource-stop"; readonly stop: TypePublicationStop } {
  const reached = admit(2 + method.declaration.length, 0);
  if (reached !== null) return { kind: "resource-stop", stop: reached };
  const actual = readType(deps.types, receiver);
  if (actual.kind === "intersection" && method.designatorRead === null && method.bindings.selfBindings.length !== 0) return { kind: "composite" };
  if (actual.kind === "array" && !deps.structuralCuts.declaration(method.declaration)) {
    const read = admit(6, 0);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const declaration = deps.itemOf(method.declaration);
    const checked = method.bindings;
    const element = checked.classBindings[0];
    const self = checked.selfBindings[0];
    if (declaration.kind !== "MethodSignature" || declaration.tsonic.definition !== method.declaration ||
      self?.kind !== "bound" || self.owner !== declaration.tsonic.parent || self.type !== receiver ||
      checked.selfBindings.length !== 1 || checked.classBindings.length !== 1 || element?.kind !== "bound")
      return { kind: "checked" };
    const qualify = admit(4 + self.owner.length + element.parameter.length, 0);
    if (qualify !== null) return { kind: "resource-stop", stop: qualify };
    const scope = deps.bindingScopeOf(method.declaration);
    if (scope.classParameters.length !== 1 || scope.classParameters[0] !== element.parameter ||
      scope.selfOwners.length !== 1 || scope.selfOwners[0] !== self.owner)
      return callerDefect(PORT, "a native array method must retain its selected fragment and element binder");
    if (element.type === actual.element) return { kind: "checked" };
    const retain = admit(3 + scope.methodParameters.length, 4 + scope.methodParameters.length);
    if (retain !== null) return { kind: "resource-stop", stop: retain };
    return { kind: "native", bindings: { ...checked, classBindings: [{ kind: "bound", parameter: element.parameter, type: actual.element }],
      methodBindings: scope.methodParameters.map((parameter): TypeBinding => ({ kind: "rigid", parameter })) } };
  }
  if (actual.kind !== "declared" || actual.facet !== "instance" || actual.extent !== null || deps.structuralCuts.declaration(method.declaration))
    return { kind: "checked" };
  const declaration = deps.itemOf(method.declaration);
  if (declaration.kind !== "MethodDeclaration" || declaration.tsonic.definition !== method.declaration
    || declaration.tsonic.parent !== actual.definition) return { kind: "checked" };
  const opened = admit(1 + actual.definition.length, 0);
  if (opened !== null) return { kind: "resource-stop", stop: opened };
  const scope = deps.bindingScopeOf(method.declaration);
  const self = method.bindings.selfBindings.at(-1);
  if (self?.kind === "bound" && self.owner === actual.definition && self.type === receiver) return { kind: "checked" };
  const lexical = prepareClassBindings(caller, deps.bindingScopeOf, (work = 1, records = 0) => admit(work, records), message => callerDefect(PORT, message))(
    receiver, actual.definition, actual.arguments);
  if ("kind" in lexical) return { kind: "resource-stop", stop: lexical };
  const reserved = admit(2 + scope.methodParameters.length, 2 + scope.methodParameters.length);
  if (reserved !== null) return { kind: "resource-stop", stop: reserved };
  const bindings: BindingVector = { ...lexical, methodBindings: scope.methodParameters.map((parameter): TypeBinding => ({ kind: "rigid", parameter })) };
  return { kind: "native", bindings };
}

export function selectAppliedClass<State>(deps: InferDeps<State>, occurrence: NodeRef, origin: Origin, unit: UnitRequest,
  instance: TyId, owner: DefId, declaringClass: DefId, caller: BindingVector, earned: () => readonly Diagnostic[],
  complete: (instance: TyId, bindings: BindingVector) => Step<State>): Step<State> {
  return groupClassSelection(deps, occurrence, origin, unit, earned, work =>
    work.walk(instance, { owner, node: null }, caller, () => null,
      (instance, definition, _node, bindings, base) => definition === declaringClass ? complete(instance, bindings) : base(),
      missingDeclaringClass));
}

export const completeNominalSelection: CompleteNominalSelection = (deps, origin, unit, caller, read, finish, selection) => {
  if (selection.kind !== "nominal-reference-view") return finish(selection);
  const { occurrence, source, destination } = selection.request;
  const complete = (answer: NominalViewAnswer) =>
    completeNominalSelection(deps, origin, unit, caller, read, finish, selection.resume(answer));
  return classSelection(deps, occurrence, origin, unit, read, finish, ({ admit, stopped, pause, refuseForm, walk, unavailable }) => {
    if (selection.request.kind === "argument") {
      const { argument, authored, signature, parameter } = selection.request;
      const qualify = admit(9 + occurrence.body.length + argument.body.length);
      if (qualify !== null) return stopped(qualify);
      const invocation = deps.checkedNodeOf({ kind: "body", value: occurrence });
      const application = invocation?.kind === "CallExpression" || invocation?.kind === "NewExpression" ? invocation.tsonic.application : null;
      const operand = application?.kind === "available" ? application.value.arguments[authored] : undefined;
      const formal = readSignature(deps.types, signature).parameters[parameter];
      if (occurrence.body !== argument.body || operand?.kind !== "value" || operand.expression !== argument.node
        || formal?.passing !== "by-value")
        return callerDefect(PORT, "a nominal argument must retain its authored occurrence and actual receiving formal");
      if (formal.type !== destination) {
        const read = admit(2);
        if (read !== null) return stopped(read);
        const type = readType(deps.types, formal.type);
        const payload = type.kind === "optional" ? readType(deps.types, type.value) : type;
        if (payload.kind !== "union") return callerDefect(PORT, "a nominal case must belong to its receiving choice");
        const cost = admit(payload.members.length);
        if (cost !== null) return stopped(cost);
        if (!payload.members.includes(destination)) return callerDefect(PORT, "a nominal case must belong to its receiving choice");
      }
    }
    const from = readType(deps.types, source);
    const to = readType(deps.types, destination);
    let sourceItem: Extract<HirNode, { readonly kind: "ClassDeclaration" | "ClassExpression" }> | null = null;
    if (from.kind !== "shape") {
      if (from.kind !== "declared" || from.facet !== "instance" || from.extent !== null)
        return callerDefect(PORT, "a nominal reference view requires its actual source instance");
      const owner = from.definition;
      const definitions = admit(owner.length + 1);
      if (definitions !== null) return stopped(definitions);
      if (deps.structuralCuts.declaration(owner)) return refuseForm(owner);
      const item = deps.itemOf(owner);
      if (item.kind !== "ClassDeclaration" && item.kind !== "ClassExpression") return complete("unavailable");
      sourceItem = item;
    }
    let classTarget = false;
    const target = visitNominalInstanceDeclarations<TypePublicationStop | { readonly kind: "form-cut"; readonly definition: DefId }>(to, admit, definition => {
      if (deps.structuralCuts.declaration(definition)) {
        const retained = admit(0, 1);
        return retained ?? { kind: "form-cut", definition };
      }
      const fragment = deps.itemOf(definition);
      if (fragment.kind === "ClassDeclaration" || fragment.kind === "ClassExpression") {
        if (to.kind !== "declared") return false;
        classTarget = true;
      } else if (fragment.kind !== "InterfaceDeclaration") return false;
      const actual = fragment.tsonic.definition;
      return admit(actual.length) ?? (actual === definition);
    });
    if (typeof target !== "boolean") return target.kind === "form-cut" ? refuseForm(target.definition) : stopped(target);
    if (!target) return complete("unavailable");
    if (sourceItem === null || from.kind === "shape") return complete(classTarget ? "incompatible" : "unavailable");
    const environment = caller();
    let bindings: BindingVector;
    if ("classBindings" in environment) bindings = environment;
    else {
      const count = environment.classParameters.length + environment.methodParameters.length + environment.capturedParameters.length + environment.selfOwners.length;
      const paid = admit(count, 5 + count);
      if (paid !== null) return stopped(paid);
      bindings = rigidBindings(environment);
    }
    const admitRepresentation = (work: number, records: number) => admit(work, records) === null;
    return walk(source, { owner: from.definition, node: sourceItem.id }, bindings, () => null, (instance, declaration, item, bindings, base) => {
      const inspect = admit();
      if (inspect !== null) return stopped(inspect);
      if (!checkedReferenceClass(item, admitRepresentation)) {
        const cut = admit(0);
        return cut === null ? complete("unavailable") : stopped(cut);
      }
      if (classTarget) return instance === destination ? complete(selection.request) : base();
      const prepared = admit(1 + declaration.length, 2);
      if (prepared !== null) return stopped(prepared);
      const request = { instance, declaration, bindings, destination };
      return pause({ kind: "classInterfaceOf", request }, answer => {
        const read = admit();
        if (read !== null) return stopped(read);
        if (answer.kind !== "classInterfaceOf" || answer.request !== request || answer.value.instance !== instance
          || answer.value.declaration.owner !== declaration || answer.value.declaration.node !== item.id)
          return callerDefect(PORT, "an interface selection requires its own applied class answer");
        if (answer.value.kind === "unavailable") return unavailable(answer.value);
        if (answer.value.kind === "not-declared") return base();
        if (answer.value.destination !== destination)
          return callerDefect(PORT, "an interface selection retains its actual applied destination");
        return complete(selection.request);
      });
    }, () => complete("incompatible"));
  });
};

export function completeGroupSelection<State, Value>(deps: InferDeps<State>, occurrence: NodeRef, origin: Origin, unit: UnitRequest,
  caller: () => BindingVector | BindingScope, earned: () => readonly Diagnostic[], selection: NominalSelection<Value>,
  finish: (value: Result<Value>) => Step<State>): Step<State> {
  return completeNominalSelection<Value, Step<State>>(deps, origin, unit, caller, (request, resume) => {
    const paused = issueClassSelectionSolve(deps, occurrence, request, { resume });
    return { kind: "paused", requests: paused.requests, paused, earned: earned() };
  }, finish, selection);
}

export function selectConstructionTarget<State>(deps: InferDeps<State>, occurrence: NodeRef, origin: Origin, unit: UnitRequest,
  checked: CheckedConstruction, caller: BindingVector, operands: readonly CandidateArgument[], earned: () => readonly Diagnostic[],
  complete: (target: ConstructionTarget) => Step<State>): Step<State> {
  return groupClassSelection(deps, occurrence, origin, unit, earned, ({ admit, stopped, pause, refuseForm, walk }) => {
    const { selection } = checked;
    const original = selection.originalOwner;
    if (deps.structuralCuts.declaration(original.owner)) return refuseForm(original.owner);
    const constructor = deps.checkedNodeOf({ kind: "item", value: original });
    if (constructor === null || constructor.id !== original.node)
      return callerDefect(PORT, "the native original must retain its actual Checked owner");
    const written = constructor.kind === "Constructor" ? constructor : null;
    let declaringClass: DefId;
    if (written !== null) {
      const parent = written.tsonic.parent;
      if (written.tsonic.definition !== original.owner || parent === null)
        return callerDefect(PORT, "the written constructor requires its actual declaring class");
      declaringClass = parent;
    } else if (constructor.kind === "ClassDeclaration" || constructor.kind === "ClassExpression") {
      if (constructor.tsonic.definition !== original.owner)
        return callerDefect(PORT, "an implicit constructor requires its actual class anchor");
      declaringClass = original.owner;
    } else return callerDefect(PORT, "a class construction requires a written constructor or its implicit class anchor");
    const provider = written?.tsonic.core.provider;
    const native = provider?.kind === "available" && provider.value === original.owner;
    if (native && (checked.action.kind !== "allocation" || declaringClass !== selection.targetClass.owner))
      return notInferredYet(PORT, "a bodyless native constructor without its own allocation", origin);
    let receiver = selection.instance;
    if (checked.action.kind === "allocation" && written !== null && declaringClass === selection.targetClass.owner && operands.length !== 0) {
      const admitted = admit(2, 0);
      if (admitted !== null) return stopped(admitted);
      const syntax = deps.checkedNodeOf({ kind: "body", value: occurrence });
      const application = syntax?.kind === "NewExpression" && syntax.tsonic.application.kind === "available" ? syntax.tsonic.application.value : null;
      if (syntax?.kind === "NewExpression" && syntax.typeArguments === null && application?.kind === "construct"
        && application.selection === selection && application.candidates.kind === "available") {
        const member = admit(3 + occurrence.body.length, 0);
        if (member !== null) return stopped(member);
        const list = deps.hirBody(occurrence.body).candidateLists[application.candidates.value];
        const candidate = list?.candidates.length === 1 ? list.candidates[0] : undefined;
        if (candidate !== undefined && candidate.contributions.length !== 0) {
          const table = viewTypes(deps.types);
          const refined = nativeConstructorArgumentsOf({ at: occurrence, syntax, candidate, terms: table.terms,
            original: readSignature(deps.types, selection.originalSignature), applied: readSignature(deps.types, checked.appliedSignature),
            operandType: (position, node) => {
              const operand = operands[position];
              return operand?.kind === "value" && operand.occurrence.body === node.body && operand.occurrence.node === node.node
                ? operand.value.type : null;
            } }, (work, records) => admit(work, records));
          if (refined.kind === "resource-stop") return stopped(refined.stop);
          if (refined.kind === "refined") {
            const work = admit(3, 4);
            if (work !== null) return stopped(work);
            const original = table.terms[selection.instance];
            if (original?.kind !== "declared") return callerDefect(PORT, "a refined constructor must retain its original declared instance");
            const published = internTypeGraph({ types: deps.types, work: deps.typeWork }, { typeBase: table.terms.length,
              signatureBase: table.signatures.length, terms: [{ ...original, arguments: refined.arguments }], signatures: [] });
            if (published.kind !== "complete") return stopped(published);
            const actual = published.value.types[0];
            if (actual === undefined) return callerDefect(PORT, "a refined constructor must retain its completed native instance");
            receiver = actual;
          }
        }
      }
    }
    let inherited: InheritedConstructorStep[] | null = null;
    return walk(receiver, selection.targetClass, caller, (heritage, bindings) => {
      const retained = admit(1, inherited === null ? 2 : 1);
      if (retained !== null) return retained;
      (inherited ??= []).push({ heritage, bindings });
      return null;
    }, (instance, definition, _node, bindings, base) => {
      if (definition !== declaringClass) return base();
      if (written === null) {
        const retained = admit(1, 1);
        return retained === null ? complete({ kind: "implicit", instance, receiver, owner: original, bindings,
          inherited: inherited ?? noInheritedConstructors }) : stopped(retained);
      }
      const counters = { advertised: 0, "api-signature": 0, "api-body": 0 };
      for (let position = 0; position < written.tsonic.signatures.length; position += 1) {
        const endpointRead = admit();
        if (endpointRead !== null) return stopped(endpointRead);
        const endpoint = written.tsonic.signatures[position];
        if (endpoint === undefined) return callerDefect(PORT, "the checked constructor endpoint inventory cannot have a hole");
        const ordinal = counters[endpoint.role]++;
        if (endpoint.signature !== selection.originalSignature) continue;
        if (endpoint.declaration !== original.owner)
          return callerDefect(PORT, "an original constructor endpoint belongs to its actual declaration");
        if (native && (endpoint.role !== "api-signature" || endpoint.body !== null))
          return callerDefect(PORT, "a native constructor must retain its actual bodyless declared endpoint");
        const prepared = admit(1 + original.owner.length, 3);
        if (prepared !== null) return stopped(prepared);
        const request: SignatureRequest = { definition: endpoint.declaration, endpoint: endpoint.role, ordinal,
          bindings: { kind: "instantiated", bindings } };
        return pause({ kind: "construction-signature", request }, answer => {
          const read = admit();
          if (read !== null) return stopped(read);
          if (answer.kind !== "construction-signature" || answer.request !== request
            || answer.value.kind !== "construct" || answer.value.declaration !== endpoint.declaration
            || answer.value.result !== instance || answer.value.typeParameters.length !== 0
            || readSignature(deps.types, answer.value.id) !== answer.value)
            return callerDefect(PORT, "the original constructor requires its actual completed lexical signature");
          const retained = admit(1, 1);
          return retained === null ? complete({ kind: native ? "native" : "declared", instance, receiver, owner: original, bindings, inherited: inherited ?? noInheritedConstructors,
            endpoint, request, signature: answer.value }) : stopped(retained);
        });
      }
      return callerDefect(PORT, "the original constructor signature has no actual checked endpoint");
    }, missingDeclaringClass);
  });
}
