import type {
    ProviderDeclarationModel,
    ProviderExportDeclaration,
    ProviderImportDeclaration,
    ProviderParameterDeclaration,
    ProviderRequestedExport,
    ProviderSignatureDeclaration,
    SourceCallMarkerDeclaration,
    SourceTypeMarkerDeclaration,
} from "@tsoniclang/tsts";

export type CallMarker<Meaning extends SourceCallMarkerDeclaration["marker"]> =
    SourceCallMarkerDeclaration & { readonly marker: Meaning };

export type TypeMarker<Meaning extends SourceTypeMarkerDeclaration["marker"]> =
    SourceTypeMarkerDeclaration & { readonly marker: Meaning };

type TypeImport = ProviderImportDeclaration & {
    readonly typeOnly: true;
    readonly namedImports?: readonly (ProviderRequestedExport & { readonly kind?: "type" })[];
};

export type SourceLibrary = ProviderDeclarationModel & {
    readonly imports?: readonly TypeImport[];
};

type RequiredParameter = ProviderParameterDeclaration & {
    readonly rest?: false;
    readonly optional?: false;
    readonly defaultType?: never;
};

type Signature<Parameters extends readonly RequiredParameter[]> = ProviderSignatureDeclaration & {
    readonly parameters: Parameters;
};

export type Nullary = Signature<readonly []>;
export type Unary = Signature<readonly [RequiredParameter]>;
export type Binary = Signature<readonly [RequiredParameter, RequiredParameter]>;
export type Ternary = Signature<readonly [RequiredParameter, RequiredParameter, RequiredParameter]>;

export type FunctionExport<Overloads extends readonly [ProviderSignatureDeclaration, ...ProviderSignatureDeclaration[]]> =
    ProviderExportDeclaration & { readonly kind: "function"; readonly signatures: Overloads };
