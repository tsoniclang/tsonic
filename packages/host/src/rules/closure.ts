import { admitTypePublicationStep, readSignature, readType, refuseTypeConstruction } from "../ir-types/index.js";
import type { DecideClosure } from "./contract.js";
import { callerDefect, notDecidedYet } from "./frontier.js";

export const decideClosure: DecideClosure = (deps, input, work) => {
  const { context: { occurrence, origin } } = input;
  const entry = admitTypePublicationStep(work.typeWork, 2);
  if (entry !== null) return refuseTypeConstruction(work.typeWork, entry, origin, work.unit);
  if (input.captures.length !== 0) return notDecidedYet("a selected native captured environment", origin);
  if (deps.selectedNativeFacts.captureFreeCallableCreation !== "native-value")
    return notDecidedYet("the selected capture-free native callable formation law", origin);
  const ready = admitTypePublicationStep(work.typeWork, 3);
  if (ready !== null) return refuseTypeConstruction(work.typeWork, ready, origin, work.unit);
  const { callable } = input;
  const source = callable.component;
  const type = readType(deps.types, callable.type);
  const endpoint = type.kind === "callable" && type.calls.length === 1 && type.constructs.length === 0 ? type.calls[0] : undefined;
  if (source.kind !== "body" || source.value.body !== occurrence.body || source.value.node !== occurrence.node || endpoint === undefined
    || readSignature(deps.types, endpoint).kind !== "call")
    return callerDefect("capture-free formation requires its actual placed callable type at the creation occurrence", origin);
  const retained = admitTypePublicationStep(work.typeWork, 1, 4);
  if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
  return { kind: "ok", diagnostics: [], value: { kind: "decided", decision: {
    carrier: callable.type, captures: [], execution: { kind: "pure" },
  } } };
};
