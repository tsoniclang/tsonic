import type { Result, UnitRequest } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { Origin } from "../ids/contract.js";
import type { ClassConstructionDecision } from "../ir-infer/contract.js";
import type { TirArgument, TirClassConstruction, TirClassConstructionStep, TirClassReceiver } from "../ir-tir/contract.js";
import { visitConstructionPlacements } from "../ir-tir/index.js";
import type { ArtifactBindings, BindingVector } from "../ir-types/contract.js";
import { admitTypePublicationStep, refuseTypeConstruction } from "../ir-types/index.js";
import type { ElaborateDeps } from "./contract.js";

export function prepareClassConstruction<State>(
  deps: ElaborateDeps<State>, decision: ClassConstructionDecision, enclosing: ArtifactBindings, receiver: TirClassReceiver,
  targetBindings: ArtifactBindings, arguments_: readonly TirArgument[], origin: Origin, unit: UnitRequest,
): Result<TirClassConstruction> {
  const admit = (work: number, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const entered = admit(1, 3);
  if (entered !== null) return refuseTypeConstruction(deps.typeWork, entered, origin, unit);
  const steps: TirClassConstructionStep[] = [];
  const target = decision.target.bindings;
  const bindingsOf = (bindings: BindingVector | null): ArtifactBindings => bindings === null ? enclosing
    : bindings === target ? targetBindings : { kind: "instantiated", bindings };
  const result = visitConstructionPlacements(decision, decision.execution.kind === "base-initialization" ? receiver.declaration : null, {
    nodeOf: deps.nodeOf,
    admit,
    field: (owner, node, initializer, root, bindings) => {
      const proof = admit(1 + owner.length + initializer.length, bindings === null || bindings === target ? 3 : 4);
      if (proof !== null) return proof;
      const checked = deps.bodyOf(initializer);
      if (checked?.owner !== owner || checked.body !== initializer || checked.root !== root) return false;
      steps.push({ kind: "initialize-field", declaration: { owner, node }, initializer: { body: initializer, bindings: bindingsOf(bindings) } });
      return null;
    },
    constructorBody: (owner, body, root, bindings) => {
      const proof = admit(1 + body.length, 3);
      if (proof !== null) return proof;
      const checked = deps.bodyOf(body);
      if (checked?.owner !== owner || checked.body !== body || checked.root !== root) return false;
      let provided = 0;
      for (let position = 0; position < arguments_.length; position += 1) {
        const row = admit(1);
        if (row !== null) return row;
        const argument = arguments_[position];
        if (argument === undefined || argument.parameter !== position) return false;
        if (argument.kind === "provided") {
          if (provided !== position) return false;
          provided += 1;
        }
      }
      steps.push({ kind: "invoke-constructor", execution: { instance: { body, bindings: bindingsOf(bindings) }, provided } });
      return null;
    },
  });
  if (result === false) return throwInvariant({ owner: "elaborate", query: null, origin,
    message: "A construction requires the actual checked ordered field initializers and executable constructor placement." });
  if (result !== null) return refuseTypeConstruction(deps.typeWork, result, origin, unit);
  return { kind: "ok", diagnostics: [], value: { decision, receiver, arguments: arguments_, steps } };
}
