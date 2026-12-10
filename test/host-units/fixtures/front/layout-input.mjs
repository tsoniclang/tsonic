import { analysisInput } from "./analysis-input.mjs";

export function layoutInput(fixture, { nativeFields = false, nativeDefaults = false, additionalPrimitives = [], library = fixture.sdk.barebonesLibContent } = {}) {
  const root = "/layout-provider";
  const specifier = "native:layout";
  const providerModuleId = "native.layout";
  const reference = exportId => ({ package: fixture.packageOf(root), moduleSpecifier: "./plugin.js", exportId, version: "1" });
  const geometry = [{ id: "descriptor.abi", name: "datalayout", kind: "property", type: { kind: "boolean" } },
    ...["bytesize", "bytealignment", "stride"].map(name => ({ id: `descriptor.${name}`, name, kind: "property", type: { kind: "number" } }))];
  const fieldTypes = ["T", "TField"].map(name => ({ name }));
  const fieldArguments = fieldTypes.map(({ name }) => ({ kind: "type-parameter", name }));
  const selector = id => ({ kind: "function", id, parameters: [{ name: "target", type: fieldArguments[0] }], returnType: fieldArguments[1] });
  const observationResult = nativeFields ? { kind: "source-primitive", name: "native-uint" } : { kind: "number" };
  const element = { kind: "type-parameter", name: "T" };
  const defaultDeclarations = nativeDefaults ? [
    { id: "FixedArray", name: "FixedArray", kind: "interface", typeParameters: [{ name: "T" },
      { name: "N", constraints: [{ kind: "union", types: [{ kind: "number" }, { kind: "bigint" }] }] }], members: [
      { id: "fixed.index", name: "index", kind: "indexer", signatures: [{ id: "fixed.index.call",
        parameters: [{ name: "index", type: { kind: "number" } }], returnType: element }] },
      { id: "fixed.length", name: "length", kind: "property", readonly: true, type: { kind: "type-parameter", name: "N" } },
    ] },
    { id: "defaultvalue", name: "defaultvalue", kind: "function", signatures: [{ id: "defaultvalue.call",
      typeParameters: [{ name: "T" }], parameters: [], returnType: element }] },
  ] : [];
  const primitives = [...(nativeFields ? [
    { exportName: "nativeUint", primitive: "native-uint" },
    { exportName: "uint32", primitive: "uint32", width: 32 },
    { exportName: "uint16", primitive: "uint16", width: 16 },
  ] : []), ...additionalPrimitives];
  const provider = {
    identity: { id: "test.layout", version: "1.0.0", extensionContractVersion: fixture.sdk.TstsSourceProviderContractVersion,
      diagnosticRange: { start: 9_900_000, end: 9_900_099 } },
    declarationMaterialization: "complete",
    ownsModule: requested => requested === specifier ? { kind: "owned" } : { kind: "unowned" },
    resolveModule: requested => ({ kind: "virtual", moduleSpecifier: requested, virtualFileName: "/provider/native/layout.d.ts", providerModuleId }),
    getDeclarationModel: () => ({ moduleSpecifier: specifier, providerModuleId, exports: [
      ...defaultDeclarations,
      { id: "Abi", name: "Abi", kind: "value", type: { kind: "boolean" } },
      ...primitives.map(({ exportName }) => ({ id: exportName, name: exportName, kind: "type", type: { kind: "number" } })),
      { id: "ValueLayoutDescriptor", name: "ValueLayoutDescriptor", kind: "interface", members: [
        ...geometry,
        { id: "descriptor.fields", name: "fields", kind: "property", type: { kind: "array", elementType: { kind: "boolean" } } },
      ] },
      { id: "ArrayLayoutDescriptor", name: "ArrayLayoutDescriptor", kind: "interface", typeParameters: [{ name: "N" }], members: [
        ...geometry,
        { id: "descriptor.element", name: "elementlayout", kind: "property", type: { kind: "boolean" } },
        { id: "descriptor.length", name: "length", kind: "property", type: { kind: "type-parameter", name: "N" } },
      ] },
      { id: "FieldLayoutDescriptor", name: "FieldLayoutDescriptor", kind: "interface", typeParameters: fieldTypes, members: [
        { id: "field.select", name: "select", kind: "property", type: selector("descriptor.select.signature") },
        { id: "field.layout", name: "fieldlayout", kind: "property", type: { kind: "boolean" } },
        ...["byteoffset", "bytealignment"].map(name => ({ id: `field.${name}`, name, kind: "property", type: { kind: "number" } })),
      ] },
      { id: "layout", name: "layout", kind: "function", signatures: [{ id: "layout.call", typeParameters: [{ name: "T" }],
        parameters: [{ name: "descriptor", type: { kind: "provider-ref", moduleSpecifier: specifier, exportName: "ValueLayoutDescriptor" } }],
        returnType: { kind: "boolean" } }] },
      { id: "array", name: "array", kind: "function", signatures: [{ id: "array.call", typeParameters: [{ name: "T" }, { name: "N" }],
        parameters: [{ name: "descriptor", type: { kind: "provider-ref", moduleSpecifier: specifier, exportName: "ArrayLayoutDescriptor",
          typeArguments: [{ kind: "type-parameter", name: "N" }] } }], returnType: { kind: "boolean" } }] },
      { id: "size", name: "size", kind: "function", signatures: [{ id: "size.call",
        parameters: [{ name: "descriptor", type: { kind: "boolean" } }], returnType: observationResult }] },
      { id: "field", name: "field", kind: "function", signatures: [{ id: "field.call", typeParameters: fieldTypes,
        parameters: [{ name: "descriptor", type: { kind: "provider-ref", moduleSpecifier: specifier, exportName: "FieldLayoutDescriptor",
          typeArguments: fieldArguments } }], returnType: { kind: "boolean" } }] },
      { id: "offset", name: "offset", kind: "function", signatures: [{ id: "offset.call", typeParameters: fieldTypes,
        parameters: [{ name: "descriptor", type: { kind: "boolean" } }, { name: "select", type: selector("offset.select.signature") }],
        returnType: { kind: "number" } }] },
      { id: "stride", name: "stride", kind: "function", signatures: [{ id: "stride.call",
        parameters: [{ name: "descriptor", type: { kind: "boolean" } }], returnType: observationResult }] },
    ] }),
  };
  const registration = { reference: reference("provider"), outputs: [{ kind: "declaration-provider", value: provider }] };
  const roles = { reference: reference("roles"), outputs: [{ kind: "semantics-module", value: { moduleSpecifier: specifier,
    exports: [...primitives.map(entry => ({ signed: false, ...entry, kind: "source-primitive", runtimeBase: "number" })),
      ...(nativeDefaults ? [{ kind: "type-marker", exportName: "FixedArray", marker: "fixed-array" },
        { kind: "call-marker", exportName: "defaultvalue", marker: "default-value" }] : []),
      { kind: "call-marker", exportName: "layout", marker: "memory-value-layout" },
      { kind: "call-marker", exportName: "array", marker: "memory-array-layout" },
      { kind: "call-marker", exportName: "field", marker: "memory-field-layout" },
      { kind: "call-marker", exportName: "offset", marker: "memory-field-offset" },
      { kind: "call-marker", exportName: "size", marker: "memory-size" },
      { kind: "call-marker", exportName: "stride", marker: "memory-stride" }] } }] };
  const declaration = { providerId: provider.identity.id, providerVersion: provider.identity.version,
    providerModuleId, moduleSpecifier: specifier, exportId: "Abi" };
  const native = { fingerprint: "selected-layout", byteOrder: "big", addressWidth: 64 };
  const baseline = analysisInput(fixture, "sdk-minimal");
  const create = (text, input = baseline) => {
    const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": 'import { Abi, layout as make, array as makeArray, size as measure, field, offset } from "native:layout"; ' + text },
      libraries: [{ name: "lib.es5.d.ts", text: library }], providerPackages: [{ root, name: "layout-provider" }],
      declarationProviders: [registration.reference], semanticModules: [roles.reference] });
    return { ...input, extensions: fixture.front.createCheckerExtensions([registration, roles]), snapshot: { ...snapshot,
      contributions: { ...snapshot.contributions, dataLayouts: [declaration] },
      nativeFacts: { ...snapshot.nativeFacts, geometry: { layouts: [{ declaration, layout: native }] } } } };
  };
  return { create, native, baseline };
}
