import type { BoundProducerId, LibraryExportIdentity, LocalId, LocalRef, OriginsId, PlaceId, ProjectionPathId } from "../ids/contract.js";
import type { DeclarationRequest, MemberStorageSelection } from "../ir-types/contract.js";
import type { DeclaredExecution, Execution } from "../ir-types/contract.js";
import type { MirPoint, RelationalOwner, RelationalSite, SummaryKey } from "./relations-data.js";

export type StableReference =
  | { readonly kind: "local"; readonly local: LocalId }
  | { readonly kind: "parameter"; readonly index: number }
  | { readonly kind: "receiver" }
  | { readonly kind: "capture"; readonly index: number }
  | { readonly kind: "static"; readonly declaration: DeclarationRequest };

export type CreatedSlot =
  | { readonly kind: "local"; readonly local: LocalRef }
  | { readonly kind: "capture"; readonly path: ProjectionPathId; readonly index: number }
  | { readonly kind: "field"; readonly member: MemberStorageSelection }
  | { readonly kind: "entity" };

export type ProjectedCellAnchor =
  | { readonly kind: "held"; readonly producer: BoundProducerId }
  | { readonly kind: "completion"; readonly exit: "return" | "unwind"; readonly value: OriginsId };

export interface ProjectedCell {
  readonly kind: "projected";
  readonly anchor: ProjectedCellAnchor;
  readonly path: ProjectionPathId;
}

export type LogicalCell =
  | { readonly kind: "local"; readonly local: LocalId }
  | { readonly kind: "parameter"; readonly index: number }
  | { readonly kind: "capture"; readonly index: number }
  | { readonly kind: "static"; readonly declaration: DeclarationRequest }
  | { readonly kind: "created"; readonly anchor: StableReference | { readonly kind: "result" }; readonly slot: CreatedSlot }
  | ProjectedCell
  | { readonly kind: "detached" };

export interface LogicalCellRef {
  readonly owner: RelationalOwner;
  readonly cell: number;
}

export interface ModuleStaticCellRef extends LogicalCellRef {
  readonly owner: { readonly kind: "summary"; readonly key: { readonly kind: "body"; readonly execution: Execution } };
}

export type ProjectedCellSource =
  | { readonly kind: "write"; readonly place: PlaceId }
  | { readonly kind: "initializer"; readonly place: PlaceId; readonly summary: SummaryKey }
  | { readonly kind: "application"; readonly summary: SummaryKey; readonly cell: number };

export interface ProjectedCellOccurrence {
  readonly kind: "projected";
  readonly execution: Execution;
  readonly point: MirPoint;
  readonly source: ProjectedCellSource;
}

export type LogicalCellOccurrence =
  | { readonly kind: "entry"; readonly execution: Execution; readonly local: LocalId }
  | { readonly kind: "statement"; readonly execution: Execution; readonly point: MirPoint }
  | ProjectedCellOccurrence
  | { readonly kind: "declared"; readonly at: RelationalSite };

export interface LogicalCellLifetime {
  readonly kind: "live" | "dead";
  readonly execution: Execution;
  readonly point: MirPoint;
  readonly local: LocalId;
}

export interface LogicalCellRow {
  readonly id: number;
  readonly role: LogicalCell;
  readonly occurrence: LogicalCellOccurrence;
  readonly lifetimes: readonly LogicalCellLifetime[];
}

export interface ProjectedCellProof {
  readonly row: LogicalCellRow & { readonly role: ProjectedCell; readonly occurrence: ProjectedCellOccurrence };
  readonly onReturn: OriginsId | null;
  readonly onUnwind: OriginsId | null;
}

export interface ProjectedExecutionProof {
  readonly body: readonly ProjectedCellProof[];
  readonly summary: readonly ProjectedCellProof[];
}

export interface DeclaredCellInventory {
  readonly execution: DeclaredExecution;
  readonly origin: LibraryExportIdentity;
  readonly cells: readonly LogicalCellRow[];
  readonly producers: readonly { readonly producer: number; readonly cell: number }[];
  readonly captures: readonly { readonly index: number; readonly cell: number }[];
}
