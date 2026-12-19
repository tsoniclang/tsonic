import type { SourcePrimitiveDeclaration } from "@tsoniclang/tsts";

type FixedInteger<Width extends 8 | 16 | 32 | 64 | 128> = {
    readonly width: Width;
    readonly runtimeBase: Width extends 64 | 128 ? "bigint" : "number";
} & (
    | { readonly primitive: `int${Width}`; readonly signed: true }
    | { readonly primitive: `uint${Width}`; readonly signed: false }
);

type NativeInteger = { readonly runtimeBase: "number"; readonly width?: never } & (
    | { readonly primitive: "native-int"; readonly signed: true }
    | { readonly primitive: "native-uint"; readonly signed: false }
);

type Real = { readonly runtimeBase: "number"; readonly signed: true } & (
    | { readonly primitive: "float16"; readonly width: 16 }
    | { readonly primitive: "float32"; readonly width: 32 }
    | { readonly primitive: "float64"; readonly width: 64 }
    | { readonly primitive: "decimal"; readonly width: 128 }
);

export type PrimitiveDeclaration = SourcePrimitiveDeclaration & (
    | { readonly primitive: "bool"; readonly runtimeBase: "boolean"; readonly signed?: never; readonly width?: never }
    | { readonly primitive: "char"; readonly runtimeBase: "string"; readonly signed: false; readonly width: 16 }
    | FixedInteger<8> | FixedInteger<16> | FixedInteger<32> | FixedInteger<64> | FixedInteger<128>
    | NativeInteger
    | Real
);
