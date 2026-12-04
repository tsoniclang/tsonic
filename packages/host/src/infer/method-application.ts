import type { Diagnostic, Result, UnitRequest } from "../diag/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import type { DefId, NodeRef, Origin, TyId } from "../ids/contract.js";
import type { CallOfferSelection, NativeMethodOfferPressure, PlacedSignature } from "../ir-infer/contract.js";
import type { Signature, SignatureRequest, TypeBinding, TypePublicationStop } from "../ir-types/contract.js";
import { admitTypePublicationStep, isNativeIntegerPrimitive, readSignature, readType, refuseTypeConstruction, substituteSignature } from "../ir-types/index.js";
import type { InferDeps, InferPaused, InferStep, GroupSolution, SolveRequest } from "./contract.js";
import { callerDefect } from "./frontier.js";
import { issueOfferSolve } from "./solve-pause.js";

const PORT = "NativeMethodApplication";
type AfterMethod<State> = InferStep<GroupSolution, SolveRequest, InferPaused<State>>;

export function selectNativeMethod<State>(deps: InferDeps<State>, at: NodeRef, origin: Origin, unit: UnitRequest,
  pressure: NativeMethodOfferPressure, earned: () => readonly Diagnostic[],
  complete: (selection: Result<CallOfferSelection>, placement: PlacedSignature | null) => AfterMethod<State>): AfterMethod<State> {
  const admit = (work: number, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const invalid = (message: string): never => callerDefect(PORT, message);
  const stop = (failure: TypePublicationStop): AfterMethod<State> =>
    complete(refuseTypeConstruction(deps.typeWork, failure, origin, unit), null);
  const refuse = (): AfterMethod<State> => {
    const code = hostDiagnosticCode("TSONIC_NATIVE_METHOD_BINDING_UNAVAILABLE");
    return complete({ kind: "refused", diagnostics: [{ code: { kind: "host", name: code, rendered: code },
      severity: "error", site: { kind: "source", origin }, source: "infer", evidence: [],
      message: "The selected method requires its actual native argument bindings.", arguments: [], related: [], fix: null }] }, null);
  };
  const first = admit(4 + at.body.length);
  if (first !== null) return stop(first);
  const { checked, member, typeArguments, operands } = pressure;
  const node = deps.checkedNodeOf({ kind: "body", value: at });
  const captured = node?.kind === "CallExpression" ? node.tsonic.application : null;
  if (node?.id !== at.node || captured?.kind !== "available" || captured.value.kind !== "call"
    || captured.value.receiver === null || captured.value.candidates.kind !== "available")
    return invalid("an applied method needs its actual Checked call and receiver");
  const bound = captured.value;
  const key = bound.candidates;
  if (key.kind !== "available") return invalid("the selected candidate is already available");
  const list = deps.hirBody(at.body).candidateLists[key.value];
  const actual = list?.candidates.length === 1 ? list.candidates[0] : undefined;
  if (actual?.ordinal !== checked.ordinal || actual.declaration !== checked.declaration
    || checked.api.declaration !== checked.advertised.declaration || actual.appliedSignature.kind !== "available"
    || actual.appliedSignature.value !== checked.apiSignature || member.primary !== actual.declaration)
    return invalid("a native method must retain its actual Checked selected endpoint");
  const definition = checked.api.declaration;
  const signatureRead = admit(5 + definition.length, 1);
  if (signatureRead !== null) return stop(signatureRead);
  const original = readSignature(deps.types, checked.api.signature);
  if (original.kind !== "call" || original.declaration !== definition || original.owner?.kind !== "item"
    || original.owner.value.owner !== definition || member.bindings.methodBindings.length !== original.typeParameters.length)
    return invalid("a native method needs its actual original method scope");
  const owner = original.owner.value;
  const scoped = new Map<DefId, { readonly index: number; readonly erased: TyId;
    native: TyId | null | undefined; contextual: boolean }>();
  for (let position = 0; position < original.typeParameters.length; position += 1) {
    const reached = admit(4, 2);
    if (reached !== null) return stop(reached);
    const originalBinder = original.typeParameters[position];
    const lexical = member.bindings.methodBindings[position];
    const offered = checked.bindings.methodBindings[position];
    if (originalBinder === undefined || lexical?.kind !== "rigid" || lexical.parameter !== originalBinder.declaration
      || offered?.kind !== "bound" || offered.parameter !== lexical.parameter)
      return invalid("native method parameter roles require their original completed binder rows");
    const parameter = originalBinder.declaration;
    const key = admit(parameter.length);
    if (key !== null) return stop(key);
    const explicit = typeArguments[position];
    if (explicit !== undefined && explicit.type !== offered.type) return refuse();
    if (scoped.has(parameter)) return invalid("a native method binder has one actual scope position");
    scoped.set(parameter, { index: position, erased: offered.type, native: explicit?.type, contextual: false });
  }
  let checkedLexical: Signature | null = null;
  for (let position = 0; position < actual.contributions.length; position += 1) {
    const read = admit(1);
    if (read !== null) return stop(read);
    const contribution = actual.contributions[position];
    if (contribution === undefined) return invalid("a native method candidate has a missing Checked contribution");
    const parameter = contribution.parameter;
    const key = admit(1 + parameter.length);
    if (key !== null) return stop(key);
    const row = scoped.get(parameter);
    if (row === undefined || row.index < typeArguments.length || row.native === null) continue;
    const receipt = admit(7);
    if (receipt !== null) return stop(receipt);
    const { type, role, source, component } = contribution;
    const slot = component.path[0];
    let native: TyId | null = null;
    const qualified = type.kind === "available" && type.value === row.erased && source.kind === "body" && source.value.body === at.body
      && component.root.kind === "item" && component.root.value.owner === owner.owner && component.root.value.node === owner.node;
    if (qualified && role === "context" && source.value.node === at.node && component.path.length === 1
      && slot?.kind === "result" && slot.signature === original.id) {
      row.contextual = true;
      continue;
    }
    if (qualified && role === "argument" && slot?.kind === "parameter" && Number.isSafeInteger(slot.index)
      && slot.index >= 0 && !Object.is(slot.index, -0)) {
      const fields = admit(5);
      if (fields !== null) return stop(fields);
      const argument = bound.arguments[slot.index];
      const supplied = operands[slot.index];
      const formal = original.parameters[slot.index];
      if (argument?.kind === "value" && argument.expression === source.value.node && supplied?.kind === "value"
        && supplied.occurrence.body === at.body && supplied.occurrence.node === argument.expression && formal?.kind === "required"
        && formal.passing === "by-value") {
        let actual = supplied.value.type;
        let binder = formal.type;
        if (checkedLexical === null && (slot.signature !== original.id || component.path.length === 2)) {
          const pending = admit(2, 1);
          if (pending !== null) return stop(pending);
          const applied = substituteSignature(deps.types, [original.id], checked.bindings, deps.typeExpansion, "lexical", deps.typeWork);
          if (applied.kind === "resource-limit") {
            if (applied.dimension === "work" || applied.dimension === "created-records") return stop(applied);
            return refuse();
          }
          const lexical = applied.value[0];
          if (lexical === undefined) return invalid("a native method needs its actual Checked lexical signature");
          checkedLexical = readSignature(deps.types, lexical);
        }
        if (component.path.length === 2) {
          const reachesResult = admit(4);
          if (reachesResult !== null) return stop(reachesResult);
          const result = component.path[1];
          const checkedFormal = checkedLexical?.parameters[slot.index];
          const from = readType(deps.types, actual);
          const to = readType(deps.types, binder);
          const checkedCallable = checkedFormal === undefined ? null : readType(deps.types, checkedFormal.type);
          if (slot.signature !== checkedLexical?.id || result?.kind !== "result"
            || checkedCallable?.kind !== "callable" || checkedCallable.calls.length !== 1 || checkedCallable.calls[0] !== result.signature
            || to.kind !== "callable" || to.calls.length !== 1 || to.calls[0] === undefined
            || from.kind !== "callable" || from.calls.length !== 1 || from.calls[0] === undefined) {
            row.native = null;
            continue;
          }
          const reached = admit(2);
          if (reached !== null) return stop(reached);
          actual = readSignature(deps.types, from.calls[0]).result;
          binder = readSignature(deps.types, to.calls[0]).result;
        } else if (component.path.length !== 1 || slot.signature !== original.id && slot.signature !== checkedLexical?.id) {
          row.native = null;
          continue;
        }
        const types = admit(3);
        if (types !== null) return stop(types);
        const term = readType(deps.types, binder);
        const erased = readType(deps.types, row.erased);
        const solved = readType(deps.types, actual);
        if (term.kind === "param" && term.parameter === parameter && (actual === row.erased
          || erased.kind === "primitive" && erased.primitive === "float64" && solved.kind === "primitive"
          && isNativeIntegerPrimitive(solved.primitive))) native = actual;
      }
    }
    row.native = row.native === undefined || row.native === native ? native : null;
  }
  const reserve = admit(4 + scoped.size, 8 + scoped.size);
  if (reserve !== null) return stop(reserve);
  const methodBindings: TypeBinding[] = [];
  for (const [parameter, record] of scoped) {
    if (record.native == null || record.contextual && record.native !== record.erased) return refuse();
    methodBindings.push({ kind: "bound", parameter, type: record.native });
  }
  const bindings = { ...member.bindings, methodBindings };
  const request: SignatureRequest = { definition, endpoint: checked.api.role, ordinal: 0, bindings: { kind: "instantiated", bindings } };
  const paused = issueOfferSolve(deps, at, { kind: "declaredSignatureOf", request }, { resume: (signature: Signature) => {
    const read = admit(2, 2);
    if (read !== null) return stop(read);
    if (signature.declaration !== definition || signature.kind !== "call" || signature.typeParameters.length !== 0
      || readSignature(deps.types, signature.id) !== signature)
      return invalid("a native method must receive its exact placed signature");
    return complete({ kind: "ok", diagnostics: [], value: { ...checked, bindings, apiSignature: signature.id, advertisedSignature: signature.id } },
      { request, signature });
  } });
  return { kind: "paused", requests: paused.requests, paused, earned: earned() };
}

