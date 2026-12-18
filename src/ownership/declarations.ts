import type { CallMarker } from "../source/declarations.js";

export type OwnershipDeclaration = CallMarker<"shared-borrow" | "mutable-borrow" | "move">;
