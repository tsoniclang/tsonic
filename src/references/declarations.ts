import type { CallMarker } from "../source/declarations.js";

export type ReferenceDeclaration = CallMarker<"read-only-reference" | "read-write-reference" | "write-only-reference">;
