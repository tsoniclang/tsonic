import type { ProviderMemberDeclaration, ProviderSignatureDeclaration } from "@tsoniclang/tsts";
import type { CallMarker } from "../source/declarations.js";

export type AttributeDeclaration = CallMarker<"attribute">;

export type AttributeBuilderMethod = ProviderMemberDeclaration & {
    readonly kind: "method";
    readonly signatures: readonly [ProviderSignatureDeclaration, ...ProviderSignatureDeclaration[]];
};
