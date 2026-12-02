import type { BodyId, Origin, SigId, TyId } from "../ids/contract.js";
import type { BindingVector, TypeReferenceRoots } from "../ir-types/contract.js";
import { projectBindingValues, viewTypes } from "../ir-types/index.js";
import type { TirReadyReadAdmission, TirSemanticVerifierInput } from "./contract.js";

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
