import { chargeResultEntries, chargeWork, orderRows, refuseAccount } from "../dataflow/index.js";
import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import { encodeModuleId } from "../ids/index.js";
import type { ModuleId, PackageId } from "../ids/contract.js";
import type { NativeConversionResult, NativeIntegerDivisionLaw, PlatformDeclaration, SelectedNativeFacts } from "../ir-types/contract.js";
import type { CapturedFile, ExtensionReference, JsonRecord, JsonValue, PackageModule, SelectedTarget, SourceContributions,
  SourceExternalEntry, SourcePreparationInput, SourceProviderContributions, VirtualDeclarationFile } from "../snapshot/contract.js";
import type { CapturedTargetProject, PreparedAnalysisSnapshot, TargetDeclarationFile } from "./contract.js";

type Selection = Pick<PreparedAnalysisSnapshot, "selection" | "contributions" | "nativeFacts">;
type Scalar = string | number | boolean | bigint | null;

type Capture<Value> = Generator<DataflowStop, Value, void>;
type OptionFrame = {
  readonly length: number;
  position: number;
} & (
  | { readonly kind: "array"; readonly source: readonly JsonValue[]; readonly values: JsonValue[] }
  | { readonly kind: "record"; readonly source: JsonRecord; readonly fields: JsonRecord["fields"];
      readonly value: JsonRecord; readonly pairs: (readonly [string, JsonValue])[]; key: string }
);

function arrayOption(value: JsonValue): value is readonly JsonValue[] {
  return Array.isArray(value);
}

export function selectionCapture(account: DataflowAccount) {
  function* invalid(detail: string): Capture<never> {
    const code = hostDiagnosticCode("TSONIC_PROJECT_SNAPSHOT_INVALID");
    yield refuseAccount(account, { kind: "refused", diagnostics: [{
      code: { kind: "host", name: code, rendered: code }, severity: "error", source: "snapshot",
      site: { kind: "none" }, message: `Invalid project snapshot: ${detail}.`, arguments: [], evidence: [],
      related: [], fix: null,
    }] });
    throw new Error("A refused configuration capture cannot resume.");
  }
  function* work(amount: number): Capture<void> {
    const stop = chargeWork(account, amount);
    if (stop !== null) yield stop;
  }
  function* retain(amount: number): Capture<void> {
    const stop = chargeResultEntries(account, amount);
    if (stop !== null) yield stop;
  }
  function* read<Value>(pull: () => Value): Capture<Value> {
    yield* work(1);
    return pull();
  }
  function* object<Value extends object>(pull: () => Value): Capture<Value> {
    const value = yield* read(pull);
    if (value === null || typeof value !== "object" || Array.isArray(value)) return yield* invalid("configuration record");
    return value;
  }
  function* scalarValue<Value extends Scalar>(value: Value): Capture<Value> {
    switch (typeof value) {
      case "string": yield* work(value.length); return value;
      case "boolean": case "bigint": case "number": return value;
      default: return value === null ? value : yield* invalid("configuration field");
    }
  }
  function* scalar<Value extends Scalar>(pull: () => Value): Capture<Value> {
    return yield* scalarValue(yield* read(pull));
  }
  function* record<Value>(build: () => Capture<Value>): Capture<Value> {
    yield* retain(1);
    return yield* build();
  }
  function* list<Input, Output>(pull: () => readonly Input[],
    project: (row: Input) => Capture<Output>): Capture<Output[]> {
    const input = yield* read(pull);
    if (!Array.isArray(input)) return yield* invalid("configuration list");
    const length = yield* read(() => input.length);
    yield* retain(1);
    const output: Output[] = [];
    for (let position = 0; position < length; position += 1) {
      yield* retain(1);
      const row = yield* read(() => input[position]);
      if (row === undefined || row === null) return yield* invalid("configuration row");
      output.push(yield* project(row));
    }
    return output;
  }
  function* optionFrame(source: JsonRecord | readonly JsonValue[]): Capture<OptionFrame> {
    yield* retain(3);
    if (arrayOption(source)) return {
      kind: "array", source, length: yield* read(() => source.length), position: 0, values: [],
    };
    if ((yield* read(() => source.kind)) !== "record") return yield* invalid("option record");
    const fields = yield* read(() => source.fields);
    if (!Array.isArray(fields)) return yield* invalid("option fields");
    const length = yield* read(() => fields.length);
    const pairs: (readonly [string, JsonValue])[] = [];
    yield* retain(1);
    return { kind: "record", source, fields, length, position: 0, pairs, key: "", value: { kind: "record", fields: pairs } };
  }
  function* optionChild(frame: OptionFrame): Capture<JsonValue> {
    const position = frame.position++;
    yield* retain(frame.kind === "array" ? 1 : 2);
    if (frame.kind === "array") {
      const item = yield* read(() => frame.source[position]);
      return item === undefined ? yield* invalid("option element") : item;
    }
    const pair = yield* read(() => frame.fields[position]);
    if (pair === undefined || !Array.isArray(pair) || (yield* read(() => pair.length)) !== 2) return yield* invalid("option field");
    const key = yield* scalar(() => pair[0]);
    if (typeof key !== "string") return yield* invalid("option key");
    frame.key = key;
    const item = yield* read(() => pair[1]);
    return item === undefined ? yield* invalid("option value") : item;
  }
  function* options(input: JsonRecord): Capture<JsonRecord> {
    if (arrayOption(input)) return yield* invalid("target options");
    yield* retain(2);
    const parents: OptionFrame[] = [];
    const ancestry = new Set<JsonRecord | readonly JsonValue[]>();
    let value: JsonValue = input;
    for (;;) {
      if (value !== null && typeof value === "object") {
        yield* work(1);
        if (ancestry.has(value)) return yield* invalid("cyclic target options");
        const frame: OptionFrame = yield* optionFrame(value);
        if (frame.length !== 0) {
          ancestry.add(value);
          parents.push(frame);
          value = yield* optionChild(frame);
          continue;
        }
        value = frame.kind === "array" ? frame.values : frame.value;
      } else if (typeof value === "string") yield* work(value.length);
      else if (value !== null && typeof value !== "boolean" && (typeof value !== "number" || !Number.isFinite(value))) {
        return yield* invalid("option scalar");
      }

      for (;;) {
        const parent = parents.at(-1);
        if (parent === undefined) {
          if (value !== null && typeof value === "object" && !arrayOption(value)) return value;
          return yield* invalid("target options");
        }
        yield* work(1);
        if (parent.kind === "array") parent.values.push(value);
        else parent.pairs.push([parent.key, value]);
        if (parent.position < parent.length) {
          value = yield* optionChild(parent);
          break;
        }
        parents.pop();
        ancestry.delete(parent.source);
        value = parent.kind === "array" ? parent.values : parent.value;
      }
    }
  }
  function* declaration(row: PlatformDeclaration): Capture<PlatformDeclaration> {
    return yield* record(function* () { return {
      providerId: yield* scalar(() => row.providerId), providerVersion: yield* scalar(() => row.providerVersion),
      providerModuleId: yield* scalar(() => row.providerModuleId), moduleSpecifier: yield* scalar(() => row.moduleSpecifier),
      exportId: yield* scalar(() => row.exportId),
    }; });
  }
  function* reference(row: ExtensionReference): Capture<ExtensionReference> {
    return yield* record(function* () { return {
      package: yield* scalar(() => row.package), moduleSpecifier: yield* scalar(() => row.moduleSpecifier),
      exportId: yield* scalar(() => row.exportId), version: yield* scalar(() => row.version),
    }; });
  }
  function* selected(input: SelectedTarget): Capture<SelectedTarget> {
    return yield* record(function* () {
      const target = yield* object(() => input.target);
      return {
        target: yield* record(function* () { return {
          id: yield* scalar(() => target.id), surfaces: yield* list(() => target.surfaces, scalarValue),
          options: yield* options(yield* object(() => target.options)),
        }; }),
        providerId: yield* scalar(() => input.providerId), capabilityIds: yield* list(() => input.capabilityIds, scalarValue),
        surfaceIds: yield* list(() => input.surfaceIds, scalarValue),
      };
    });
  }
  function* contributions<Input extends SourceProviderContributions>(input: Input,
    externalEntries: (input: Input) => readonly SourceExternalEntry[]): Capture<SourceContributions> {
    return yield* record(function* () { return {
      requiredProviderModules: yield* list(() => input.requiredProviderModules, function* (row) { return yield* record(function* () { return {
        specifierPrefix: yield* scalar(() => row.specifierPrefix), providerId: yield* scalar(() => row.providerId),
        message: yield* scalar(() => row.message),
      }; }); }),
      compilerExtensions: yield* list(() => input.compilerExtensions, reference),
      declarationProviders: yield* list(() => input.declarationProviders, reference),
      semanticModules: yield* list(() => input.semanticModules, reference),
      safetyProviders: yield* list(() => input.safetyProviders, function* (row) { return yield* record(function* () {
        const names = yield* object(() => row.names);
        return {
          providerId: yield* scalar(() => row.providerId), providerVersion: yield* scalar(() => row.providerVersion),
          providerModuleId: yield* scalar(() => row.providerModuleId), names: yield* record(function* () { return {
            moduleSpecifier: yield* scalar(() => names.moduleSpecifier), unsafeContextExport: yield* scalar(() => names.unsafeContextExport),
            safetyExport: yield* scalar(() => names.safetyExport), safetyBuilderExport: yield* scalar(() => names.safetyBuilderExport),
            safetyMemberBuilderExport: yield* scalar(() => names.safetyMemberBuilderExport),
          }; }),
        };
      }); }),
      dataLayouts: yield* list(() => input.dataLayouts, declaration),
      externalEntries: yield* list(() => externalEntries(input), function* (row) { return yield* record(function* () { return {
        module: yield* scalar(() => row.module), name: yield* scalar(() => row.name),
      }; }); }),
    }; });
  }
  function* conversion(row: NativeConversionResult): Capture<NativeConversionResult> {
    return yield* record(function* () {
      yield* work(1);
      const kind = row.kind;
      switch (kind) {
        case "fail": return { kind, failure: yield* scalar(() => row.failure) };
        case "constant": return { kind, value: yield* scalar(() => row.value) };
        case "wrap": case "saturate": case "not-applicable": return { kind };
        default: return yield* invalid("conversion law");
      }
    });
  }
  function* integerDivision(row: NativeIntegerDivisionLaw): Capture<NativeIntegerDivisionLaw> {
    return yield* record(function* () {
      yield* work(1);
      const operator = row.operator;
      if (operator !== "/" && operator !== "%") return yield* invalid("native-facts-valid");
      const carrier = yield* scalar(() => row.carrier);
      const zero = yield* scalar(() => row.zero);
      return operator === "/"
        ? { operator, carrier, zero, rounding: yield* scalar(() => row.rounding), signedOverflow: yield* scalar(() => row.signedOverflow) }
        : { operator, carrier, zero, sign: yield* scalar(() => row.sign), signedOverflow: yield* scalar(() => row.signedOverflow) };
    });
  }
  function* facts(input: SelectedNativeFacts): Capture<SelectedNativeFacts> {
    return yield* record(function* () {
      const construction = yield* read(() => input.arrayConstruction);
      const extent = yield* read(() => input.stringExtent);
      const activation = yield* object(() => input.handleActivation);
      const geometry = yield* object(() => input.geometry);
      return {
        carrierHolding: yield* list(() => input.carrierHolding, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), holding: yield* scalar(() => row.holding),
        }; }); }),
        arrayExtents: yield* list(() => input.arrayExtents, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), result: yield* scalar(() => row.result),
        }; }); }),
        extentMember: yield* scalar(() => input.extentMember),
        arrayIteration: yield* scalar(() => input.arrayIteration),
        stringSearch: yield* scalar(() => input.stringSearch),
        declaredStructuralMember: yield* scalar(() => input.declaredStructuralMember),
        stringIteration: yield* scalar(() => input.stringIteration),
        nativeIntegerWidths: yield* list(() => input.nativeIntegerWidths, function* (row) { return yield* record(function* () {
          const carrier = yield* scalar(() => row.carrier);
          const bits = yield* read(() => row.bits);
          if (typeof bits === "number") return { carrier, bits };
          if (bits === null || typeof bits !== "object" || Array.isArray(bits)) return yield* invalid("native-facts-valid");
          return { carrier, bits: yield* record(function* () { return { minimum: yield* scalar(() => bits.minimum) }; }) };
        }); }),
        floatingFormats: yield* list(() => input.floatingFormats, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), interchange: yield* scalar(() => row.interchange), nanSignObservable: yield* scalar(() => row.nanSignObservable), nanPayloadObservable: yield* scalar(() => row.nanPayloadObservable), signalingNaNObservable: yield* scalar(() => row.signalingNaNObservable),
        }; }); }),
        floatingArithmetic: yield* list(() => input.floatingArithmetic, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), operation: yield* scalar(() => row.operation), law: yield* scalar(() => row.law),
        }; }); }),
        integerOverflow: yield* list(() => input.integerOverflow, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), operation: yield* scalar(() => row.operation), result: yield* scalar(() => row.result), law: yield* scalar(() => row.law),
        }; }); }),
        integerDivision: yield* list(() => input.integerDivision, integerDivision),
        arrayConstruction: construction === null ? null : yield* record(function* () { return {
          kind: yield* scalar(() => construction.kind), extentFailure: yield* scalar(() => construction.extentFailure),
          rangeCopy: yield* scalar(() => construction.rangeCopy),
        }; }),
        stringExtent: extent === null ? null : yield* record(function* () { return {
          unit: yield* scalar(() => extent.unit), result: yield* scalar(() => extent.result),
          maximumCodeUnits: yield* scalar(() => extent.maximumCodeUnits),
        }; }),
        invalidShiftCount: yield* list(() => input.invalidShiftCount, function* (row) { return yield* record(function* () {
          const law = yield* object(() => row.law);
          return {
            carrier: yield* scalar(() => row.carrier), law: yield* record(function* () {
              yield* work(1);
              switch (law.kind) {
                case "mask": return { kind: "mask", mask: yield* scalar(() => law.mask) };
                case "fail": return { kind: "fail", failure: yield* scalar(() => law.failure) };
                default: return yield* invalid("native-facts-valid");
              }
            }),
          };
        }); }),
        conversions: yield* list(() => input.conversions, function* (row) { return yield* record(function* () { return {
          from: yield* scalar(() => row.from), to: yield* scalar(() => row.to), rounding: yield* scalar(() => row.rounding),
          outOfRange: yield* conversion(yield* object(() => row.outOfRange)), notANumber: yield* conversion(yield* object(() => row.notANumber)),
          positiveInfinity: yield* conversion(yield* object(() => row.positiveInfinity)), negativeInfinity: yield* conversion(yield* object(() => row.negativeInfinity)),
        }; }); }),
        arrayIndexFailure: yield* scalar(() => input.arrayIndexFailure),
        tupleIndexFailure: yield* scalar(() => input.tupleIndexFailure),
        fixedArrayIndexFailure: yield* scalar(() => input.fixedArrayIndexFailure),
        stringIndexFailure: yield* scalar(() => input.stringIndexFailure),
        absentAccessFailure: yield* scalar(() => input.absentAccessFailure),
        typeTestFailure: yield* scalar(() => input.typeTestFailure),
        allocationFailure: yield* scalar(() => input.allocationFailure),
        destinationCheck: yield* scalar(() => input.destinationCheck),
        byPlaceArgumentCheck: yield* scalar(() => input.byPlaceArgumentCheck),
        cleanupFailure: yield* scalar(() => input.cleanupFailure),
        derivedFieldInitialization: yield* scalar(() => input.derivedFieldInitialization),
        constructionIdentity: yield* scalar(() => input.constructionIdentity),
        nominalReferenceView: yield* scalar(() => input.nominalReferenceView),
        nativeCallableCreation: yield* scalar(() => input.nativeCallableCreation),
        nativeReferenceEquality: yield* scalar(() => input.nativeReferenceEquality),
        nonOptionalSumConstruction: yield* scalar(() => input.nonOptionalSumConstruction),
        nonOptionalSumProjection: yield* scalar(() => input.nonOptionalSumProjection),
        handleActivation: yield* record(function* () { return {
          async: yield* scalar(() => activation.async), generator: yield* scalar(() => activation.generator),
          "async-generator": yield* scalar(() => activation["async-generator"]),
        }; }),
        geometry: yield* record(function* () { return { layouts: yield* list(() => geometry.layouts, function* (row) { return yield* record(function* () {
          const layout = yield* object(() => row.layout);
          return {
            declaration: yield* declaration(yield* object(() => row.declaration)), layout: yield* record(function* () { return {
              fingerprint: yield* scalar(() => layout.fingerprint), byteOrder: yield* scalar(() => layout.byteOrder),
              addressWidth: yield* scalar(() => layout.addressWidth),
            }; }),
          };
        }); }) }; }),
      };
    });
  }

  function* ordered<Value>(rows: readonly Value[], key: (row: Value) => string): Capture<readonly Value[]> {
    const ordered = orderRows(rows, (left, right) => {
      const admission = chargeWork(account, 2);
      if (admission !== null) return admission;
      const first = key(left);
      const second = key(right);
      return chargeWork(account, first.length + second.length) ?? (first < second ? -1 : first > second ? 1 : 0);
    }, account);
    if (ordered.kind === "complete") return ordered.value;
    yield ordered;
    throw new Error("A refused declaration order cannot resume.");
  }

  function* mergeDeclarations<Value>(captured: readonly Value[], additions: readonly Value[],
    key: (row: Value) => string): Capture<readonly Value[]> {
    if (!Array.isArray(captured)) return yield* invalid("captured declaration list");
    const added = yield* ordered(additions, key);
    const length = yield* read(() => captured.length);
    yield* retain(1);
    const rows: Value[] = [];
    let addedPosition = 0;
    for (let position = 0; position < length; position += 1) {
      const row = yield* read(() => captured[position]);
      if (row === undefined || row === null) return yield* invalid("captured declaration row");
      if (addedPosition < added.length) {
        const before = yield* read(() => key(row));
        while (addedPosition < added.length) {
          const next = yield* read(() => added[addedPosition]);
          if (next === undefined) return yield* invalid("mounted declaration row");
          const after = yield* read(() => key(next));
          yield* work(before.length + after.length);
          if (before <= after) break;
          yield* retain(1);
          rows.push(next);
          addedPosition += 1;
        }
      }
      yield* retain(1);
      rows.push(row);
    }
    for (; addedPosition < added.length; addedPosition += 1) {
      yield* retain(1);
      const row = yield* read(() => added[addedPosition]);
      if (row === undefined) return yield* invalid("mounted declaration row");
      rows.push(row);
    }
    return rows;
  }

  function* mount(source: () => SourcePreparationInput, owner: PackageId,
    pull: () => readonly TargetDeclarationFile[]): Capture<SourcePreparationInput> {
    const declarations = yield* read(pull);
    if (!Array.isArray(declarations)) return yield* invalid("target declaration list");
    const length = yield* read(() => declarations.length);
    const project = yield* object(source);
    if (length === 0) return project;
    const packages = yield* object(() => project.packages);
    const candidates = yield* read(() => packages.packages);
    let root: string | undefined;
    const count = yield* read(() => candidates.length);
    for (let position = 0; position < count; position += 1) {
      const candidate = yield* read(() => candidates[position]);
      if (candidate === undefined) return yield* invalid("target package inventory");
      const identity = yield* scalar(() => candidate.id);
      if (identity !== owner) continue;
      if (root !== undefined) return yield* invalid("ambiguous target declaration owner");
      root = yield* scalar(() => candidate.packageRoot);
    }
    if (root === undefined) return yield* invalid("missing target declaration owner");
    const caseSensitive = yield* read(() => project.caseSensitive);
    const files = yield* read(() => packages.files);
    if (!Array.isArray(files)) return yield* invalid("captured file list");
    const fileCount = yield* read(() => files.length);
    yield* retain(1);
    const paths = new Set<string>();
    function* admitPath(path: string): Capture<boolean> {
      let key = path;
      if (!caseSensitive) {
        yield* work(path.length);
        key = path.toLowerCase();
      }
      yield* work(key.length);
      if (paths.has(key)) return false;
      yield* retain(1);
      paths.add(key);
      return true;
    }
    for (let position = 0; position < fileCount; position += 1) {
      const file = yield* object(() => files[position]);
      const path = yield* scalar(() => file.path);
      if (!(yield* admitPath(path))) return yield* invalid("duplicate captured file path");
    }
    yield* retain(3);
    const addedFiles: VirtualDeclarationFile[] = [];
    const addedModules: PackageModule[] = [];
    const addedRoots: ModuleId[] = [];
    for (let position = 0; position < length; position += 1) {
      const row = yield* object(() => declarations[position]);
      const fileName = yield* scalar(() => row.fileName);
      if (typeof fileName !== "string" || !fileName.endsWith(".d.ts") || /[/\\\0]/u.test(fileName))
        return yield* invalid("target declaration filename");
      yield* work(root.length + owner.length + 2 * fileName.length);
      const path = `${root.endsWith("/") ? root : `${root}/`}${fileName}`;
      if (!(yield* admitPath(path))) return yield* invalid("target declaration would replace a captured file");
      yield* retain(5);
      const text = yield* scalar(() => row.text);
      if (typeof text !== "string") return yield* invalid("target declaration text");
      const id = encodeModuleId({ package: owner, path: fileName });
      const file: VirtualDeclarationFile = { kind: "virtual", path, text, owner };
      const module: PackageModule = { id, package: owner, path, role: "declaration" };
      addedFiles.push(file);
      addedModules.push(module);
      addedRoots.push(id);
    }
    const orderedFiles = yield* mergeDeclarations<CapturedFile>(files, addedFiles, row => row.path);
    const orderedModules = yield* mergeDeclarations(yield* read(() => packages.modules), addedModules, row => row.id);
    const orderedDeclarations = yield* mergeDeclarations(yield* read(() => project.declarationModules), addedRoots, id => id);
    yield* retain(2);
    return { caseSensitive, declarationModules: orderedDeclarations, roots: yield* read(() => project.roots),
      declarationPolicy: yield* read(() => project.declarationPolicy), currentDirectory: yield* read(() => project.currentDirectory),
      packages: { packages: candidates, modules: orderedModules, files: orderedFiles,
        fingerprint: yield* read(() => packages.fingerprint), rootPackage: yield* read(() => packages.rootPackage),
        components: yield* read(() => packages.components), libraryData: yield* read(() => packages.libraryData) } };
  }

  function settle<Value>(steps: Capture<Value>): DataflowResult<Value> {
    const result = steps.next();
    return result.done === true ? { kind: "complete", value: result.value } : result.value;
  }
  return {
    target(request: Pick<Selection, "selection">): DataflowResult<SelectedTarget> {
      return settle(record(function* () { return yield* selected(yield* object(() => request.selection)); }));
    },
    finish<Input extends SourceProviderContributions>(selection: SelectedTarget,
      snapshot: { readonly contributions: Input; readonly nativeFacts: SelectedNativeFacts },
      externalEntries: (input: Input) => readonly SourceExternalEntry[]): DataflowResult<Selection> {
      return settle((function* () { return {
        selection, contributions: yield* contributions(yield* object(() => snapshot.contributions), externalEntries),
        nativeFacts: yield* facts(yield* object(() => snapshot.nativeFacts)),
      }; })());
    },
    mount(project: CapturedTargetProject, owner: PackageId, declarations: () => readonly TargetDeclarationFile[]):
      DataflowResult<{ readonly input: SourcePreparationInput; readonly entryPoint: ModuleId }> {
      return settle(record(function* () {
        const input = yield* mount(() => project.input, owner, declarations);
        const entryPoint = yield* scalar(() => project.entryPoint);
        return { input, entryPoint };
      }));
    },
  };
}
