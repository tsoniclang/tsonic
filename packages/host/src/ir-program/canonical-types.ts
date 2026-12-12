import type { SelfBinding, TypeBinding } from "../ir-types/contract.js";
import type { DefId, SigId, TyId } from "../ids/contract.js";

export interface BindingLookup {
  readonly parameterBinding: (value: { readonly kind: "rigid"; readonly parameter: DefId }) => TypeBinding;
  readonly selfBinding: (value: { readonly kind: "rigid"; readonly owner: DefId }) => SelfBinding;
}

export interface TypeReferenceRewrite {
  readonly type: (value: TyId) => TyId;
  readonly signature: (value: SigId) => SigId;
}
