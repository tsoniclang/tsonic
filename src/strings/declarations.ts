import type { CallMarker, TypeMarker } from "../source/declarations.js";

export type StringDeclaration = TypeMarker<"js-string"> | CallMarker<"js-string">;
