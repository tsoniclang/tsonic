import type { BodyId, Origin, SigId, TyId } from "../ids/contract.js";
import type { HirBody } from "../ir-hir/contract.js";
import type { BindingVector, TypeReferenceRoots } from "../ir-types/contract.js";
import { projectBindingValues, viewTypes } from "../ir-types/index.js";
import type { TirBody, TirReadyReadAdmission, TirSemanticVerifierInput } from "./contract.js";

export function verifyBodyChannels<Stop extends object>(input: TirSemanticVerifierInput, original: HirBody, body: TirBody,
  admit: TirReadyReadAdmission<Stop>): Stop | false | null {
  const suspension = original.suspension;
  if (suspension === null) return !body.generator && !body.asynchronous && body.yielded === null && body.sent === null ? null : false;
  const header = admit({ kind: "native-signature-proof", work: 8, records: 0 });
  if (header !== null) return header;
  if ((suspension.kind !== "async") !== body.generator || (suspension.kind !== "generator") !== body.asynchronous) return false;
  const completion = suspension.completion;
  if (completion.kind !== "available") return false;
  const first = completion.value.component.path[0];
  const signature = input.types.signatures[body.signature];
  const checked = first?.kind === "result" ? input.types.signatures[first.signature] : undefined;
  if (signature?.kind !== "call" || checked?.kind !== "call" || signature.declaration !== original.owner || checked.declaration !== original.owner)
    return false;
  const storage = admit({ kind: "native-signature-proof", work: suspension.kind === "async" ? 4 : 8, records: 6 });
  if (storage !== null) return storage;
  const sourceTypes = [checked.result, completion.value.type];
  const readyTypes = [signature.result, body.completion];
  if (suspension.kind === "async") {
    if (body.yielded !== null || body.sent !== null) return false;
  } else {
    const yielded = suspension.yielded;
    const sent = suspension.sent;
    if (yielded.kind !== "available" || sent.kind !== "available" || body.yielded === null || body.sent === null) return false;
    sourceTypes.push(yielded.value.type, sent.value.type);
    readyTypes.push(body.yielded, body.sent);
  }
  return verifyBoundReferenceImage(input, body.body, body.root.origin, { types: sourceTypes, signatures: [] },
    { types: readyTypes, signatures: [] }, body.bindings.kind === "instantiated" ? body.bindings.bindings : null, admit);
}

export function verifyBoundReferenceImage<Stop extends object>(input: TirSemanticVerifierInput, body: BodyId, origin: Origin,
  original: TypeReferenceRoots, selected: TypeReferenceRoots, bindings: BindingVector | null,
  admit: TirReadyReadAdmission<Stop>): Stop | false | null {
  let types: readonly (TyId | null)[] = original.types;
  let signatures: readonly (SigId | null)[] = original.signatures;
  if (bindings !== null && (bindings.classBindings.length !== 0 || bindings.methodBindings.length !== 0
    || bindings.capturedBindings.length !== 0 || bindings.selfBindings.length !== 0)) {
    const projection = input.bindingProjection;
    if (projection === undefined || viewTypes(projection.interner) !== input.types) return false;
    const pay = (work: number, records: number): { readonly kind: "refused"; readonly stop: Stop } | null => {
      const stopped = admit({ kind: "source-field-proof", work, records });
      return stopped === null ? null : { kind: "refused", stop: stopped };
    };
    const reserve = pay(1, 1);
    if (reserve !== null) return reserve.stop;
    const image = projectBindingValues(projection.interner, { ...original, bindings: [] }, bindings, projection.limits, {
      work: count => pay(count, 0), retain: count => pay(0, count),
    });
    if (image.kind === "refused") return image.stop;
    if (image.kind === "resource-limit") {
      const stop = admit({ kind: "binding-projection-limit", body, origin, limit: image });
      if (stop === null) throw new TypeError("A binding projection limit must retain its actual verification refusal.");
      return stop;
    }
    types = image.value.types;
    signatures = image.value.signatures;
  }
  return types.every((type, position) => type === selected.types[position])
    && signatures.every((signature, position) => signature === selected.signatures[position]) ? null : false;
}
