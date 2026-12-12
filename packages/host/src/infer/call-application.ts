import type { Diagnostic, Result, UnitRequest } from "../diag/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import type { NodeRef, Origin } from "../ids/contract.js";
import { nativeCallArgumentsOf } from "../ir-hir/index.js";
import type { CallOfferSelection, NativeCallOfferPressure, PlacedSignature } from "../ir-infer/contract.js";
import type { Signature, SignatureRequest, TypePublicationStop } from "../ir-types/contract.js";
import { admitTypePublicationStep, readSignature, refuseTypeConstruction, substituteSignature, viewTypes } from "../ir-types/index.js";
import type { InferDeps, InferPaused, InferStep, GroupSolution, SolveRequest } from "./contract.js";
import { callerDefect } from "./frontier.js";
import { issueOfferSolve } from "./solve-pause.js";

const PORT = "NativeCallApplication";
type AfterMethod<State> = InferStep<GroupSolution, SolveRequest, InferPaused<State>>;

export function selectNativeCall<State>(deps: InferDeps<State>, at: NodeRef, origin: Origin, unit: UnitRequest,
  pressure: NativeCallOfferPressure, earned: () => readonly Diagnostic[],
  complete: (selection: Result<CallOfferSelection>, placement: PlacedSignature | null) => AfterMethod<State>): AfterMethod<State> {
  const admit = (work: number, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const invalid = (message: string): never => callerDefect(PORT, message);
  const stop = (failure: TypePublicationStop): AfterMethod<State> =>
    complete(refuseTypeConstruction(deps.typeWork, failure, origin, unit), null);
  const refuse = (): AfterMethod<State> => {
    const code = hostDiagnosticCode("TSONIC_NATIVE_CALL_BINDING_UNAVAILABLE");
    return complete({ kind: "refused", diagnostics: [{ code: { kind: "host", name: code, rendered: code },
      severity: "error", site: { kind: "source", origin }, source: "infer", evidence: [],
      message: "The selected call requires its actual native argument bindings.", arguments: [], related: [], fix: null }] }, null);
  };
  const first = admit(4 + at.body.length);
  if (first !== null) return stop(first);
  const { checked, member, typeArguments, operands } = pressure;
  const node = deps.checkedNodeOf({ kind: "body", value: at });
  const captured = node?.kind === "CallExpression" ? node.tsonic.application : null;
  if (node?.id !== at.node || captured?.kind !== "available" || captured.value.kind !== "call"
    || (captured.value.receiver === null) !== (member === null) || captured.value.candidates.kind !== "available"
    || captured.value.resolvedSignature.kind !== "available")
    return invalid("an applied call needs its actual Checked callee and receiver role");
  const bound = captured.value;
  const key = bound.candidates;
  if (key.kind !== "available") return invalid("the selected candidate is already available");
  const list = deps.hirBody(at.body).candidateLists[key.value];
  const actual = list?.candidates.length === 1 ? list.candidates[0] : undefined;
  if (actual?.ordinal !== checked.ordinal || actual.declaration !== checked.declaration
    || checked.api.declaration !== checked.advertised.declaration || actual.appliedSignature.kind !== "available"
    || actual.appliedSignature.value !== captured.value.resolvedSignature.value || actual.appliedSignature.value !== checked.apiSignature
    || member !== null && member.primary !== actual.declaration)
    return invalid("a native call must retain its actual Checked selected endpoint");
  const definition = checked.api.declaration;
  const signatureRead = admit(5 + definition.length, 1);
  if (signatureRead !== null) return stop(signatureRead);
  const original = readSignature(deps.types, checked.api.signature);
  if (original.kind !== "call" || original.declaration !== definition || original.owner?.kind !== "item"
    || original.owner.value.owner !== definition || (member?.bindings ?? checked.bindings).methodBindings.length !== original.typeParameters.length)
    return invalid("a native call needs its actual original declaration scope");
  if (typeArguments.length !== bound.typeArguments.length) return invalid("method type arguments must retain their checked authored roles");
  for (let position = 0; position < typeArguments.length; ++position) {
    const paid = admit(2);
    if (paid !== null) return stop(paid);
    if (typeArguments[position]?.type !== bound.typeArguments[position]) return refuse();
  }
  const proof = nativeCallArgumentsOf({ at, call: bound, candidate: actual, original, table: viewTypes(deps.types),
    checkedLexicalOf: () => {
      const paid = admit(2, 1);
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const applied = substituteSignature(deps.types, [original.id], checked.bindings, deps.typeExpansion, "lexical", deps.typeWork);
      if (applied.kind === "resource-limit") {
        return applied.dimension === "work" || applied.dimension === "created-records"
          ? { kind: "resource-stop", stop: applied } : { kind: "complete", value: null };
      }
      const lexical = applied.value[0];
      return { kind: "complete", value: lexical === undefined ? null : readSignature(deps.types, lexical) };
    },
    operandTypeOf: (position, node) => {
      const supplied = operands[position];
      return supplied?.kind === "value" && supplied.occurrence.body === node.body && supplied.occurrence.node === node.node
        ? supplied.value.type : null;
    } }, admit);
  if (proof.kind === "resource-stop") return stop(proof.stop);
  const methodBindings = proof.value;
  if (methodBindings === null) return refuse();
  const retained = admit(3, 7);
  if (retained !== null) return stop(retained);
  const bindings = { ...(member?.bindings ?? checked.bindings), methodBindings };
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

