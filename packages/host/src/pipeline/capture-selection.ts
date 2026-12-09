import { chargeResultEntries, chargeWork, refuseAccount } from "../dataflow/index.js";
import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import type { NativeConversionResult, NativeZeroBehavior, PlatformDeclaration, SelectedNativeFacts } from "../ir-types/contract.js";
import type { ExtensionReference, JsonRecord, JsonValue, SelectedTarget, SourceContributions } from "../snapshot/contract.js";
import type { PreparedAnalysisSnapshot } from "./contract.js";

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
    project: (row: Input) => Capture<Output>): Capture<readonly Output[]> {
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
  function* contributions(input: SourceContributions): Capture<SourceContributions> {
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
      externalEntries: yield* list(() => input.externalEntries, function* (row) { return yield* record(function* () { return {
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
  function* zeroBehavior(row: NativeZeroBehavior): Capture<NativeZeroBehavior> {
    return yield* record(function* () {
      const carrier = yield* scalar(() => row.carrier);
      const law = yield* scalar(() => row.law);
      if (carrier === "float16" || carrier === "float32" || carrier === "float64") return { carrier, law };
      if (law === "ieee754") return yield* invalid("native-facts-valid");
      return { carrier, law };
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
        arrayIteration: yield* scalar(() => input.arrayIteration),
        stringIteration: yield* scalar(() => input.stringIteration),
        nativeIntegerWidths: yield* list(() => input.nativeIntegerWidths, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), bits: yield* scalar(() => row.bits),
        }; }); }),
        floatingFormats: yield* list(() => input.floatingFormats, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), interchange: yield* scalar(() => row.interchange), nanSignObservable: yield* scalar(() => row.nanSignObservable), nanPayloadObservable: yield* scalar(() => row.nanPayloadObservable), signalingNaNObservable: yield* scalar(() => row.signalingNaNObservable),
        }; }); }),
        floatingArithmetic: yield* list(() => input.floatingArithmetic, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), operation: yield* scalar(() => row.operation), law: yield* scalar(() => row.law),
        }; }); }),
        integerOverflow: yield* list(() => input.integerOverflow, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), operation: yield* scalar(() => row.operation), result: yield* scalar(() => row.result), law: yield* scalar(() => row.law),
        }; }); }),
        divisionByZero: yield* list(() => input.divisionByZero, zeroBehavior),
        remainderByZero: yield* list(() => input.remainderByZero, zeroBehavior),
        signedQuotientOverflow: yield* list(() => input.signedQuotientOverflow, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), law: yield* scalar(() => row.law),
        }; }); }),
        divisionRounding: yield* list(() => input.divisionRounding, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), rounding: yield* scalar(() => row.rounding),
        }; }); }),
        remainderSign: yield* list(() => input.remainderSign, function* (row) { return yield* record(function* () { return {
          carrier: yield* scalar(() => row.carrier), sign: yield* scalar(() => row.sign),
        }; }); }),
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
        interfaceReferenceView: yield* scalar(() => input.interfaceReferenceView),
        captureFreeCallableCreation: yield* scalar(() => input.captureFreeCallableCreation),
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

  function settle<Value>(steps: Capture<Value>): DataflowResult<Value> {
    const result = steps.next();
    return result.done === true ? { kind: "complete", value: result.value } : result.value;
  }
  return {
    target(request: Pick<Selection, "selection">): DataflowResult<SelectedTarget> {
      return settle(record(function* () { return yield* selected(yield* object(() => request.selection)); }));
    },
    finish(selection: SelectedTarget, snapshot: Omit<Selection, "selection">): DataflowResult<Selection> {
      return settle((function* () { return {
        selection, contributions: yield* contributions(yield* object(() => snapshot.contributions)),
        nativeFacts: yield* facts(yield* object(() => snapshot.nativeFacts)),
      }; })());
    },
  };
}
