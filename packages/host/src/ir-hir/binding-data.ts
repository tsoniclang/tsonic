import type { CheckerDiagnosticRef } from "../diag/contract.js";
import type { DefId, ModuleId, SourceNodeRef } from "../ids/contract.js";
import type { MemberKey, MemberOrigin } from "../ir-types/contract.js";
import type { CapturedFact } from "./capture-data.js";

export type HirExportTarget =
  | { readonly kind: "declarations"; readonly definitions: readonly [DefId, ...DefId[]] }
  | { readonly kind: "binding"; readonly occurrence: SourceNodeRef };

export interface HirModuleExport {
  readonly name: string;
  readonly target: HirExportTarget;
  readonly typeOnlyStar: SourceNodeRef | null;
}

export type HirBindingSemanticTarget =
  | { readonly kind: "declarations"; readonly definitions: readonly [DefId, ...DefId[]] }
  | { readonly kind: "module"; readonly module: ModuleId }
  | { readonly kind: "member"; readonly through: HirExportTarget;
      readonly key: CapturedFact<MemberKey>; readonly origins: CapturedFact<readonly MemberOrigin[]> }
  | { readonly kind: "unresolved"; readonly diagnostics: readonly [CheckerDiagnosticRef, ...CheckerDiagnosticRef[]] };

export type HirBindingTarget = HirBindingSemanticTarget
  | { readonly kind: "binding"; readonly occurrence: SourceNodeRef };

export type HirBindingMeaning = "all" | "type" | "value";

export interface HirDeclarationMeanings {
  readonly kind: "declaration-meanings";
  readonly all: Extract<HirBindingTarget, { readonly kind: "declarations" }>;
  readonly type: Extract<HirBindingTarget, { readonly kind: "declarations" }>;
  readonly value: Extract<HirBindingTarget, { readonly kind: "declarations" }>;
}

export interface HirModuleBinding {
  readonly occurrence: SourceNodeRef;
  readonly target: CapturedFact<HirBindingTarget> | HirDeclarationMeanings;
}

export interface HirBindingResolution {
  readonly target: CapturedFact<HirBindingSemanticTarget>;
  readonly aliases: readonly SourceNodeRef[];
  readonly cycle: SourceNodeRef | null;
}

export interface HirBindingViews {
  readonly bindingOf: (occurrence: SourceNodeRef) => HirModuleBinding | null;
}
