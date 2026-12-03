import type { Diagnostic, Result, UnitRequest } from "../diag/contract.js";
import type { DefId, NodeId, NodeRef, Origin, TyId } from "../ids/contract.js";
import type { BindingVector, SelfBinding, SignatureRequest, TypeBinding, TypePublicationStop } from "../ir-types/contract.js";
import type { AppliedClassBase, CheckedConstruction, ConstructionTarget, InheritedConstructorStep } from "../ir-infer/contract.js";
import { admitTypePublicationStep, readSignature, readType, refuseTypeConstruction } from "../ir-types/index.js";
import type { ClassSelectionSolveContinuation, GroupSolution, InferDeps, InferPaused, InferStep, SolveRequest } from "./contract.js";
import type { ClassSelectionSolveRequest } from "./solve-pause.js";
import { issueClassSelectionSolve } from "./solve-pause.js";
import { collectOriginalFact } from "./constraints.js";
import { callerDefect, notInferredYet } from "./frontier.js";

const PORT = "ConstructionTarget";
const noInheritedConstructors: readonly InheritedConstructorStep[] = [];
type Refusal = Extract<Result<never>, { readonly kind: "refused" }>;
type Step<State> = InferStep<GroupSolution, SolveRequest, InferPaused<State>>;

interface ClassSelectionWork<State> {
  readonly admit: (work?: number, records?: number) => TypePublicationStop | null;
  readonly stopped: (failure: TypePublicationStop) => Step<State>;
  readonly pause: (request: ClassSelectionSolveRequest, resume: ClassSelectionSolveContinuation<State>["resume"]) => Step<State>;
  readonly refuseForm: (definition: DefId) => Step<State>;
  readonly walk: (instance: TyId, root: { readonly owner: DefId; readonly node: NodeId | null }, declaringClass: DefId,
    caller: BindingVector, observe: (edge: AppliedClassBase, bindings: BindingVector) => TypePublicationStop | null,
    complete: (instance: TyId, bindings: BindingVector) => Step<State>) => Step<State>;
}

function classSelection<State>(deps: InferDeps<State>, occurrence: NodeRef, origin: Origin, unit: UnitRequest,
  earned: () => readonly Diagnostic[], choose: (work: ClassSelectionWork<State>) => Step<State>): Step<State> {
  const admit = (work = 1, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const refused = (failure: Refusal): Step<State> => {
    const [first, ...rest] = earned();
    return { kind: "done", value: first === undefined ? failure : { kind: "refused", diagnostics: [first, ...rest, ...failure.diagnostics] } };
  };
  const stopped = (failure: TypePublicationStop): Step<State> => refused(refuseTypeConstruction(deps.typeWork, failure, origin, unit));
  const pause = (request: ClassSelectionSolveRequest, resume: ClassSelectionSolveContinuation<State>["resume"]): Step<State> => {
    const paid = admit(1, 4);
    if (paid !== null) return stopped(paid);
    const paused = issueClassSelectionSolve(deps, occurrence, request, { resume });
    return { kind: "paused", requests: paused.requests, paused, earned: earned() };
  };
  const refuseForm = (definition: DefId): Step<State> => pause({ kind: "form-cut", definition, at: occurrence },
    () => callerDefect(PORT, "a refused declaration cannot resume construction"));

  const start = admit(1, 2);
  if (start !== null) return stopped(start);
  const walk: ClassSelectionWork<State>["walk"] = (instance, root, declaringClass, caller, observe, complete) => {
    const visited = new Set<DefId>();
    let captured: Map<DefId, TypeBinding> | null = null;
    let enclosingSelf: Map<DefId, SelfBinding> | null = null;

    const bindingsOf = (instance: TyId, definition: DefId, arguments_: readonly TyId[]): BindingVector | TypePublicationStop => {
      const setup = admit(1, 6);
      if (setup !== null) return setup;
      const scope = deps.bindingScopeOf(definition);
      if (scope.methodParameters.length !== 0 || scope.selfOwners.at(-1) !== definition || scope.classParameters.length !== arguments_.length)
        return callerDefect(PORT, "a class instance requires its actual Checked class scope");
      const classBindings: TypeBinding[] = [];
      for (let position = 0; position < arguments_.length; position += 1) {
        const row = admit(2, 1);
        if (row !== null) return row;
        const parameter = scope.classParameters[position];
        const type = arguments_[position];
        if (parameter === undefined || type === undefined) return callerDefect(PORT, "a class instance requires every ordered type argument");
        const key = admit(parameter.length);
        if (key !== null) return key;
        classBindings.push({ kind: "bound", parameter, type });
      }
      const capturedBindings: TypeBinding[] = [];
      if (scope.capturedParameters.length !== 0 && captured === null) {
        const map = admit(1, 1);
        if (map !== null) return map;
        captured = new Map();
        for (const family of [caller.classBindings, caller.methodBindings, caller.capturedBindings])
          for (let position = 0; position < family.length; position += 1) {
            const row = admit();
            if (row !== null) return row;
            const binding = family[position];
            if (binding === undefined) return callerDefect(PORT, "a caller scope has no missing bindings");
            const key = admit(binding.parameter.length, 1);
            if (key !== null) return key;
            if (captured.has(binding.parameter)) return callerDefect(PORT, "a lexical parameter has one actual caller binding");
            captured.set(binding.parameter, binding);
          }
      }
      for (let position = 0; position < scope.capturedParameters.length; position += 1) {
        const row = admit(1, 1);
        if (row !== null) return row;
        const parameter = scope.capturedParameters[position];
        if (parameter === undefined) return callerDefect(PORT, "a captured class binder requires its scope position");
        const key = admit(parameter.length);
        if (key !== null) return key;
        const binding = captured?.get(parameter);
        if (binding === undefined) return callerDefect(PORT, "a captured class binder requires its actual caller binding");
        capturedBindings.push(binding);
      }
      const selfBindings: SelfBinding[] = [];
      if (scope.selfOwners.length > 1 && enclosingSelf === null) {
        const map = admit(1, 1);
        if (map !== null) return map;
        enclosingSelf = new Map();
        for (let position = 0; position < caller.selfBindings.length; position += 1) {
          const row = admit();
          if (row !== null) return row;
          const binding = caller.selfBindings[position];
          if (binding === undefined) return callerDefect(PORT, "an enclosing Self scope has no missing bindings");
          const key = admit(binding.owner.length, 1);
          if (key !== null) return key;
          if (enclosingSelf.has(binding.owner)) return callerDefect(PORT, "a lexical Self has one actual caller binding");
          enclosingSelf.set(binding.owner, binding);
        }
      }
      for (let position = 0; position < scope.selfOwners.length - 1; position += 1) {
        const row = admit(1, 1);
        if (row !== null) return row;
        const owner = scope.selfOwners[position];
        if (owner === undefined) return callerDefect(PORT, "an enclosing Self requires its actual scope position");
        const key = admit(owner.length);
        if (key !== null) return key;
        const binding = enclosingSelf?.get(owner);
        if (binding === undefined) return callerDefect(PORT, "an enclosing Self requires its actual caller binding");
        selfBindings.push(binding);
      }
      const self = admit(1 + definition.length, 2);
      if (self !== null) return self;
      selfBindings.push({ kind: "bound", owner: definition, type: instance });
      return { classBindings, methodBindings: [], capturedBindings, selfBindings };
    };

    function advance(instance: TyId, entry: { readonly owner: DefId; readonly node: NodeId | null } | null): Step<State> {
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
      if (definition !== declaringClass) {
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
          if (heritage.kind === "unavailable") {
            const diagnostics = new Set<Diagnostic>();
            collectOriginalFact(deps, heritage.fact, diagnostics);
            const [first, ...rest] = diagnostics;
            if (first !== undefined) return refused({ kind: "refused", diagnostics: [first, ...rest] });
            return notInferredYet(PORT, "an unavailable original class base", origin);
          }
          return callerDefect(PORT, "the selected declaring class was not reached by its checked heritage");
        });
      }
      return complete(instance, bindings);
    }
    return advance(instance, root);
  };
  return choose({ admit, stopped, pause, refuseForm, walk });
}

export function selectAppliedClass<State>(deps: InferDeps<State>, occurrence: NodeRef, origin: Origin, unit: UnitRequest,
  instance: TyId, owner: DefId, declaringClass: DefId, caller: BindingVector, earned: () => readonly Diagnostic[],
  complete: (instance: TyId, bindings: BindingVector) => Step<State>): Step<State> {
  return classSelection(deps, occurrence, origin, unit, earned, work =>
    work.walk(instance, { owner, node: null }, declaringClass, caller, () => null, complete));
}

export function selectConstructionTarget<State>(deps: InferDeps<State>, occurrence: NodeRef, origin: Origin, unit: UnitRequest,
  checked: CheckedConstruction, caller: BindingVector, earned: () => readonly Diagnostic[],
  complete: (target: ConstructionTarget) => Step<State>): Step<State> {
  return classSelection(deps, occurrence, origin, unit, earned, ({ admit, stopped, pause, refuseForm, walk }) => {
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
    let inherited: InheritedConstructorStep[] | null = null;
    return walk(selection.instance, selection.targetClass, declaringClass, caller, (heritage, bindings) => {
      const retained = admit(1, inherited === null ? 2 : 1);
      if (retained !== null) return retained;
      (inherited ??= []).push({ heritage, bindings });
      return null;
    }, (instance, bindings) => {
      if (written === null) {
        const retained = admit(1, 1);
        return retained === null ? complete({ kind: "implicit", instance, owner: original, bindings,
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
          return retained === null ? complete({ kind: "declared", instance, owner: original, bindings, inherited: inherited ?? noInheritedConstructors,
            endpoint, request, signature: answer.value }) : stopped(retained);
        });
      }
      return callerDefect(PORT, "the original constructor signature has no actual checked endpoint");
    });
  });
}
