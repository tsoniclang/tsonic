import type { Binary, CallMarker, FunctionExport, Ternary, Unary } from "../source/declarations.js";

export type LayoutDeclaration = CallMarker<"memory-value-layout" | "memory-array-layout" | "memory-field-layout">;
export type BindingDeclaration = CallMarker<"memory-field-binding" | "memory-record-binding">;
export type MeasurementDeclaration = CallMarker<
    "memory-size" | "memory-alignment" | "memory-stride" | "memory-field-offset"
>;

export type AddressConversion = FunctionExport<readonly [Binary]>;
export type ByteDisplacement = FunctionExport<readonly [Ternary]>;
export type KeepAlive = FunctionExport<readonly [Unary & { readonly returnType: { readonly kind: "void" } }]>;
