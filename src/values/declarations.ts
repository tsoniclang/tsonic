import type { CallMarker } from "../source/declarations.js";

export type ValueDeclaration = CallMarker<"struct" | "field" | "default-value">;
