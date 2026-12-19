import type { ProviderExportDeclaration, ProviderTypeParameterDeclaration } from "@tsoniclang/tsts";
import type { Binary, CallMarker, FunctionExport, Ternary, TypeMarker, Unary } from "../source/declarations.js";

export type PointerTypeDeclaration = TypeMarker<"pointer" | "raw-pointer" | "function-pointer">;
type PointerOperation =
    "address-of" | "allocate" | "load" | "store" | "equal-pointer" | "hash-pointer" | "bind-pointer" | "project-pointer";
export type PointerCallDeclaration = CallMarker<PointerOperation>;
export type RawIdentityDeclaration = CallMarker<"equal-raw-pointer" | "hash-raw-pointer">;

export type NativePointerDeclaration = ProviderExportDeclaration & {
    readonly kind: "interface";
    readonly typeParameters: readonly [ProviderTypeParameterDeclaration];
};

export type NativePointerOperation = FunctionExport<readonly [Unary] | readonly [Binary]>;
export type PointerViewOrProjection = FunctionExport<readonly [Ternary, Ternary]>;
