import { captureRequiresLocation } from "../ir-infer/index.js";
import type { TypePublicationStop } from "../ir-types/contract.js";
import { admitTypePublicationStep, nativeCarrierOf, readSignature, readType, refuseTypeConstruction, nativeSignatureAbiFlow, viewTypes } from "../ir-types/index.js";
import type { DecideClosure } from "./contract.js";
import { callerDefect, notDecidedYet } from "./frontier.js";

export const decideClosure: DecideClosure = (deps, input, work) => {
  const { context: { occurrence, origin } } = input;
  const entry = admitTypePublicationStep(work.typeWork, 2);
  if (entry !== null) return refuseTypeConstruction(work.typeWork, entry, origin, work.unit);
  const formation = deps.selectedNativeFacts.nativeCallableCreation;
  const captures = input.captures;
  if (captures.length !== 0 && formation !== "allocated-reference")
    return notDecidedYet("a selected native captured environment", origin);
  for (let index = 0; index < captures.length; index += 1) {
    const before = admitTypePublicationStep(work.typeWork, 3);
    if (before !== null) return refuseTypeConstruction(work.typeWork, before, origin, work.unit);
    const capture = captures[index];
    if (capture === undefined) return callerDefect("a closure requires its ordered captured locals", origin);
    if (captureRequiresLocation(capture.reassignable, capture.incoming))
      return notDecidedYet("a shared captured location in a managed callable", origin);
    let stop: TypePublicationStop | null = null;
    const carrier = nativeCarrierOf(viewTypes(deps.types), capture.value.type, type => {
      stop = admitTypePublicationStep(work.typeWork);
      return stop === null ? readType(deps.types, type) : null;
    });
    if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, origin, work.unit);
    if (carrier.kind !== "primitive") return notDecidedYet("a non-scalar managed capture", origin);
  }
  if (formation === null && !input.capturesReceiver)
    return notDecidedYet("the selected capture-free native callable formation law", origin);
  if (formation === null || input.capturesReceiver && formation !== "allocated-reference")
    return notDecidedYet("the selected native callable formation law for the lexical receiver", origin);
  const ready = admitTypePublicationStep(work.typeWork, 3);
  if (ready !== null) return refuseTypeConstruction(work.typeWork, ready, origin, work.unit);
  const { callable } = input;
  const source = callable.component;
  const type = readType(deps.types, callable.type);
  const endpoint = type.kind === "callable" && type.calls.length === 1 && type.constructs.length === 0 ? type.calls[0] : undefined;
  if (source.kind !== "body" || source.value.body !== occurrence.body || source.value.node !== occurrence.node || endpoint === undefined)
    return callerDefect("closure formation requires its actual placed callable type at the creation occurrence", origin);
  const signature = readSignature(deps.types, endpoint);
  if (signature.kind !== "call") return callerDefect("closure formation requires its actual call signature", origin);
  if (formation === "allocated-reference") {
    const exact = nativeSignatureAbiFlow(viewTypes(deps.types), signature, signature, workCount => admitTypePublicationStep(work.typeWork, workCount));
    if (typeof exact !== "boolean") return refuseTypeConstruction(work.typeWork, exact, origin, work.unit);
    if (!exact) return notDecidedYet("a managed callable with this native signature", origin);
    const retained = admitTypePublicationStep(work.typeWork, 1, 3);
    if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
    return { kind: "ok", diagnostics: [], value: { kind: "decided", decision: {
      carrier: callable.type, binding: input.capturesReceiver ? "receiver" : "unbound", execution: { kind: "invocation", writesStorage: false,
        failure: deps.selectedNativeFacts.allocationFailure === "abort" ? "abort" : "unwind" },
    } } };
  }
  const retained = admitTypePublicationStep(work.typeWork, 1, 4);
  if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
  return { kind: "ok", diagnostics: [], value: { kind: "decided", decision: {
    carrier: callable.type, captures: [], execution: { kind: "pure" },
  } } };
};
