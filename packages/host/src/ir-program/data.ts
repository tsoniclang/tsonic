import type { BodyId, DefId, LibraryExportIdentity, ModuleId, NodeId, PackageId, SigId } from "../ids/contract.js";
import type { HirModuleBinding, HirModuleExport } from "../ir-hir/contract.js";
import type { ArtifactBindings, ConstValue, ConstantReference, DeclarationRequest, Execution, ReceiverAccess, TypeTable } from "../ir-types/contract.js";
import type { MetadataRecord } from "../ir-facts/contract.js";

export interface PackageExport {
  readonly specifier: string;
  readonly module: ModuleId;
}

export interface PackageRecord {
  readonly id: PackageId;
  readonly name: string | null;
  readonly packageRoot: string;
  readonly sourceRoot: string;
  readonly dependencies: readonly PackageId[];
  readonly exports: readonly PackageExport[];
}

export interface DefinitionNode {
  readonly definition: DefId;
  readonly node: NodeId;
}

export interface ModuleRecord {
  readonly module: ModuleId;
  readonly package: PackageId;
  readonly root: DefinitionNode;
  readonly items: readonly DefinitionNode[];
  readonly exports: readonly HirModuleExport[];
  readonly bindings: readonly HirModuleBinding[];
}

export type SignatureRecord = {
  readonly definition: DefId;
  readonly bindings: ArtifactBindings;
  // Position among endpoints of this kind, in declaration endpoint-vector order.
  readonly ordinal: number;
  readonly signature: SigId;
} & (
  | { readonly kind: "advertised" }
  | { readonly kind: "api-signature"; readonly provider: LibraryExportIdentity | null }
  | { readonly kind: "api-body"; readonly body: BodyId | null }
);

export interface ConstantRecord {
  readonly reference: ConstantReference;
  readonly value: ConstValue;
}

export interface NativeNominalRecord {
  readonly definition: DefId;
  readonly provider: LibraryExportIdentity;
  readonly holding: ReceiverAccess;
}

export interface ResolvedExternalEntry {
  readonly module: ModuleId;
  readonly name: string;
  readonly definitions: readonly [DefId, ...DefId[]];
  readonly storage: readonly DeclarationRequest[];
}

export interface ProgramInitialization {
  readonly entry: ModuleId;
  readonly external: readonly ResolvedExternalEntry[];
  readonly modules: readonly Execution[];
  readonly entries: readonly Execution[];
}

export interface ProgramIndex {
  readonly rootPackage: PackageId;
  readonly packages: readonly PackageRecord[];
  readonly modules: readonly ModuleRecord[];
  readonly types: TypeTable;
  readonly signatures: readonly SignatureRecord[];
  readonly nativeNominals: readonly NativeNominalRecord[];
  readonly nativeStaticOutputs?: readonly DefId[];
  readonly metadata: readonly MetadataRecord[];
  readonly constants: readonly ConstantRecord[];
  readonly initialization: ProgramInitialization;
}
