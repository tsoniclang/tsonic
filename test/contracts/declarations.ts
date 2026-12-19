import type {
    ProviderDeclarationModel,
    ProviderMemberDeclaration,
    SourceCallMarkerKind,
    SourcePrimitiveKind,
    SourceSemanticsModule,
    SourceTypeMarkerKind,
} from "@tsoniclang/tsts";
import type { AttributeDeclaration, AttributeBuilderMethod } from "../../dist/attributes/declarations.js";
import type { CompileTimeRequest, OperandControl } from "../../dist/compile-time/declarations.js";
import type { FixedArrayDeclaration, FixedArrayInterface } from "../../dist/fixed-arrays/declarations.js";
import type {
    AddressConversion, BindingDeclaration, ByteDisplacement, KeepAlive, LayoutDeclaration, MeasurementDeclaration,
} from "../../dist/memory/declarations.js";
import type { OwnershipDeclaration } from "../../dist/ownership/declarations.js";
import type {
    NativePointerDeclaration, NativePointerOperation, PointerCallDeclaration, PointerTypeDeclaration,
    PointerViewOrProjection, RawIdentityDeclaration,
} from "../../dist/pointers/declarations.js";
import type { PrimitiveDeclaration } from "../../dist/primitives/declarations.js";
import type { ReferenceDeclaration } from "../../dist/references/declarations.js";
import type { ContextControl, SafetySubject } from "../../dist/safety/declarations.js";
import type { CallMarker, SourceLibrary, TypeMarker } from "../../dist/source/declarations.js";
import type { LanguageInput, StringInput, TypesInput } from "../../dist/source/modules.js";
import type { StringDeclaration } from "../../dist/strings/declarations.js";
import type { ValueDeclaration } from "../../dist/values/declarations.js";

type Yes<Condition extends true> = Condition;
type No<Condition extends false> = Condition;
type Fits<Input, Contract> = [Input] extends [never] ? false : [Input] extends [Contract] ? true : false;

type Kind<Primitive extends SourcePrimitiveKind> = Extract<PrimitiveDeclaration, { primitive: Primitive }>;
type CoreType = TypesInput["exports"][number];
type CoreCall = LanguageInput["exports"][number];
type TypeMarkerKind = Exclude<CoreType, PrimitiveDeclaration>["marker"];
type StringKind = StringInput["exports"][number]["marker"];
type TypeImport = NonNullable<SourceLibrary["imports"]>[number];

export type ModuleChecks = [
    Yes<Fits<TypesInput | LanguageInput | StringInput, SourceSemanticsModule>>,
    No<Fits<"call-marker", NonNullable<TypesInput["capabilities"]>[number]>>,
    No<Fits<"type-marker", NonNullable<LanguageInput["capabilities"]>[number]>>,
    Yes<Fits<SourceLibrary, ProviderDeclarationModel>>,
    No<Fits<false, TypeImport["typeOnly"]>>,
    No<Fits<"value", NonNullable<TypeImport["namedImports"]>[number]["kind"]>>,
    Yes<Fits<SourcePrimitiveKind, PrimitiveDeclaration["primitive"]>>,
    Yes<Fits<SourceTypeMarkerKind, TypeMarkerKind | StringKind>>,
    Yes<Fits<Exclude<SourceCallMarkerKind, "bind-raw-pointer">, CoreCall["marker"] | StringKind>>,
    No<Fits<"bind-raw-pointer", CoreCall["marker"]>>,
    No<Fits<CallMarker<"js-string">, CoreCall>>,
    No<Fits<TypeMarker<"js-string">, CoreType>>,
    Yes<Fits<CallMarker<"js-string"> | TypeMarker<"js-string">, StringDeclaration>>,
    No<Fits<TypeMarker<"pointer">, StringDeclaration>>,
];

export type PrimitiveChecks = [
    Yes<Fits<Kind<"uint64">, { runtimeBase: "bigint"; signed: false; width: 64 }>>,
    No<Fits<"number", Kind<"uint64">["runtimeBase"]>>,
    No<Fits<true, Kind<"uint32">["signed"]>>,
    No<Fits<32, Kind<"int16">["width"]>>,
    No<Fits<64, Kind<"native-int" | "native-uint">["width"]>>,
    No<Fits<false, Kind<"bool">["signed"]>>,
    Yes<Fits<Kind<"char">, { runtimeBase: "string"; width: 16 }>>,
    No<Fits<64, Kind<"decimal">["width"]>>,
];

export type FamilyChecks = [
    Yes<Fits<CallMarker<"struct">, ValueDeclaration>>,
    No<Fits<CallMarker<"move">, ValueDeclaration>>,
    Yes<Fits<CallMarker<"move">, OwnershipDeclaration>>,
    No<Fits<OwnershipDeclaration, ReferenceDeclaration>>,
    Yes<Fits<CallMarker<"read-only-reference">, ReferenceDeclaration>>,
    Yes<Fits<CallMarker<"attribute">, AttributeDeclaration>>,
    Yes<Fits<AttributeBuilderMethod, ProviderMemberDeclaration>>,
    No<Fits<"property", AttributeBuilderMethod["kind"]>>,
    No<Fits<readonly [], AttributeBuilderMethod["signatures"]>>,
    Yes<Fits<OperandControl["signatures"]["length"], 1>>,
    Yes<Fits<CompileTimeRequest["signatures"][0]["parameters"]["length"], 1>>,
    Yes<Fits<ContextControl["signatures"][0]["parameters"]["length"], 0>>,
    No<Fits<ContextControl, CompileTimeRequest>>,
    No<Fits<OperandControl, ContextControl>>,
    Yes<Fits<TypeMarker<"function-pointer">, PointerTypeDeclaration>>,
    No<Fits<TypeMarker<"fixed-array">, PointerTypeDeclaration>>,
    Yes<Fits<TypeMarker<"fixed-array">, FixedArrayDeclaration>>,
    Yes<Fits<CallMarker<"store">, PointerCallDeclaration>>,
    Yes<Fits<CallMarker<"hash-raw-pointer">, RawIdentityDeclaration>>,
    No<Fits<CallMarker<"hash-pointer">, RawIdentityDeclaration>>,
    Yes<Fits<CallMarker<"memory-array-layout">, LayoutDeclaration>>,
    Yes<Fits<CallMarker<"memory-field-binding">, BindingDeclaration>>,
    Yes<Fits<CallMarker<"memory-stride">, MeasurementDeclaration>>,
    No<Fits<MeasurementDeclaration, LayoutDeclaration | BindingDeclaration>>,
];

export type ProviderChecks = [
    Yes<Fits<SafetySubject["signatures"][1]["parameters"]["length"], 0>>,
    No<Fits<ContextControl, SafetySubject>>,
    No<Fits<true, OperandControl["signatures"][0]["parameters"][0]["optional"]>>,
    No<Fits<true, OperandControl["signatures"][0]["parameters"][0]["rest"]>>,
    Yes<Fits<NativePointerDeclaration["typeParameters"]["length"], 1>>,
    Yes<Fits<NativePointerOperation["signatures"][0]["parameters"]["length"], 1 | 2>>,
    No<Fits<NativePointerOperation, PointerViewOrProjection>>,
    Yes<Fits<PointerViewOrProjection["signatures"][1]["parameters"]["length"], 3>>,
    Yes<Fits<FixedArrayInterface["typeParameters"]["length"], 2>>,
    Yes<Fits<FixedArrayInterface["members"][0]["kind"], "indexer">>,
    No<Fits<false, FixedArrayInterface["members"][1]["readonly"]>>,
    Yes<Fits<FixedArrayInterface["members"][2]["name"], { kind: "well-known-symbol"; name: "iterator" }>>,
    Yes<Fits<AddressConversion["signatures"][0]["parameters"]["length"], 2>>,
    No<Fits<AddressConversion, ByteDisplacement>>,
    Yes<Fits<ByteDisplacement["signatures"][0]["parameters"]["length"], 3>>,
    Yes<Fits<KeepAlive["signatures"][0]["returnType"]["kind"], "void">>,
];
