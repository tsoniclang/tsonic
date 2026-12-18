import type {
    ProviderExportDeclaration,
    ProviderMemberDeclaration,
    ProviderTypeExpression,
    ProviderTypeParameterDeclaration,
} from "@tsoniclang/tsts";
import type { Nullary, TypeMarker, Unary } from "../source/declarations.js";

export type FixedArrayDeclaration = TypeMarker<"fixed-array">;

type Indexer = ProviderMemberDeclaration & {
    readonly kind: "indexer";
    readonly signatures: readonly [Unary];
};

type Length = ProviderMemberDeclaration & {
    readonly kind: "property";
    readonly name: "length";
    readonly readonly: true;
    readonly type: ProviderTypeExpression;
};

type IteratorMethod = ProviderMemberDeclaration & {
    readonly kind: "method";
    readonly name: { readonly kind: "well-known-symbol"; readonly name: "iterator" };
    readonly signatures: readonly [Nullary];
};

export type FixedArrayInterface = ProviderExportDeclaration & {
    readonly kind: "interface";
    readonly typeParameters: readonly [element: ProviderTypeParameterDeclaration, extent: ProviderTypeParameterDeclaration];
    readonly members: readonly [Indexer, Length, IteratorMethod];
};
