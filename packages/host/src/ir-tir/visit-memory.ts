import type { Cause } from "../diag/contract.js";
import { unionRecord } from "./visit-layouts.js";
import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type {
  SourceNodeRef
} from "../ids/contract.js";
import type {
  CapturedFact, HirAddressIntegerCapture, HirCapturedType, HirIntegerOperandCapture, HirPointerOperationCapture, HirPointerTypeCapture
} from "../ir-hir/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { referenceWork, scalarWork, nullableWork, sequenceWork } from "./visit-layouts.js";

export interface MemoryTextReads {
  readonly work_Cause: TirRecordVisitPlan<Cause>;
  readonly work_HirCapturedType: TirRecordVisitPlan<HirCapturedType>;
  readonly work_SourceNodeRef: TirRecordVisitPlan<SourceNodeRef>;
}

export interface MemoryTextModel {
  readonly work_HirPointerTypeCapture_raw_address: TirRecordVisitPlan<HirPointerTypeCapture & { readonly kind: "raw-address" }>;
  readonly work_HirPointerTypeCapture_typed_location: TirRecordVisitPlan<HirPointerTypeCapture & { readonly kind: "typed-location" }>;
  readonly work_HirPointerTypeCapture_native_pointer: TirRecordVisitPlan<HirPointerTypeCapture & { readonly kind: "native-pointer" }>;
  readonly work_HirPointerTypeCapture_function_pointer: TirRecordVisitPlan<HirPointerTypeCapture & { readonly kind: "function-pointer" }>;
  readonly work_HirIntegerOperandCapture: TirRecordVisitPlan<HirIntegerOperandCapture>;
  readonly work_HirAddressIntegerCapture_width_32: TirRecordVisitPlan<HirAddressIntegerCapture & { readonly width: 32 }>;
  readonly work_HirAddressIntegerCapture_width_64: TirRecordVisitPlan<HirAddressIntegerCapture & { readonly width: 64 }>;
  readonly work_HirPointerOperationCapture_family_typed_location: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "typed-location"; readonly operation: "address-of" | "allocate" | "load" | "store" | "equal-pointer" | "hash-pointer" | "bind-pointer" | "project-pointer" }>;
  readonly work_HirPointerOperationCapture_operation_view: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "typed-location"; readonly operation: "view" }>;
  readonly work_HirPointerOperationCapture_operation_load: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "native-pointer"; readonly operation: "load" }>;
  readonly work_HirPointerOperationCapture_operation_store: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "native-pointer"; readonly operation: "store" }>;
  readonly work_HirPointerOperationCapture_operation_offset: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "native-pointer"; readonly operation: "offset" }>;
  readonly work_HirPointerOperationCapture_operation_bind_raw_pointer: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-address"; readonly operation: "bind-raw-pointer" }>;
  readonly work_HirPointerOperationCapture_operation_equal_raw_pointer: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-address"; readonly operation: "equal-raw-pointer" }>;
  readonly work_HirPointerOperationCapture_operation_hash_raw_pointer: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-address"; readonly operation: "hash-raw-pointer" }>;
  readonly work_HirPointerOperationCapture_operation_to_raw: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "to-raw" }>;
  readonly work_HirPointerOperationCapture_operation_reinterpret: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "reinterpret" }>;
  readonly work_HirPointerOperationCapture_operation_byte_offset: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "byte-offset" }>;
  readonly work_HirPointerOperationCapture_operation_raw_to_address_integer: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "raw-to-address-integer" }>;
  readonly work_HirPointerOperationCapture_operation_address_integer_to_raw: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "address-integer-to-raw" }>;
  readonly work_HirPointerOperationCapture_operation_keep_alive: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "keep-alive"; readonly operation: "keep-alive" }>;
  readonly work_HirPointerTypeCapture: TirRecordVisitPlan<HirPointerTypeCapture>;
  readonly work_HirAddressIntegerCapture: TirRecordVisitPlan<HirAddressIntegerCapture>;
  readonly work_HirPointerOperationCapture: TirRecordVisitPlan<HirPointerOperationCapture>;
  readonly work_C__HirPointerTypeCapture__available: TirRecordVisitPlan<CapturedFact<HirPointerTypeCapture | null> & { readonly kind: "available" }>;
  readonly work_C__HirPointerTypeCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirPointerTypeCapture | null> & { readonly kind: "unavailable" }>;
  readonly work_C__HirPointerTypeCapture_: TirRecordVisitPlan<CapturedFact<HirPointerTypeCapture | null>>;
  readonly work_C__HirPointerOperationCapture__available: TirRecordVisitPlan<CapturedFact<HirPointerOperationCapture | null> & { readonly kind: "available" }>;
  readonly work_C__HirPointerOperationCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirPointerOperationCapture | null> & { readonly kind: "unavailable" }>;
  readonly work_C__HirPointerOperationCapture_: TirRecordVisitPlan<CapturedFact<HirPointerOperationCapture | null>>;
}

export const createMemoryVisits = (kernel: TirVisitKernel, read: MemoryTextReads): MemoryTextModel => {
  const { defineRecord } = kernel;
  const work_HirPointerTypeCapture_raw_address: TirRecordVisitPlan<HirPointerTypeCapture & { readonly kind: "raw-address" }> = defineRecord<HirPointerTypeCapture & { readonly kind: "raw-address" }>("HirPointerTypeCapture", "raw-address", null, null, fields => fields
    .finish());
  const work_HirPointerTypeCapture_typed_location: TirRecordVisitPlan<HirPointerTypeCapture & { readonly kind: "typed-location" }> = defineRecord<HirPointerTypeCapture & { readonly kind: "typed-location" }>("HirPointerTypeCapture", "typed-location", null, null, fields => fields
    .field("pointee", value => read.work_HirCapturedType.write(value.pointee))
    .field("mutability", value => scalarWork("Mutability", value.mutability))
    .finish());
  const work_HirPointerTypeCapture_native_pointer: TirRecordVisitPlan<HirPointerTypeCapture & { readonly kind: "native-pointer" }> = defineRecord<HirPointerTypeCapture & { readonly kind: "native-pointer" }>("HirPointerTypeCapture", "native-pointer", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .finish());
  const work_HirPointerTypeCapture_function_pointer: TirRecordVisitPlan<HirPointerTypeCapture & { readonly kind: "function-pointer" }> = defineRecord<HirPointerTypeCapture & { readonly kind: "function-pointer" }>("HirPointerTypeCapture", "function-pointer", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("parameters", value => sequenceWork("[HirCapturedType]", value.parameters, actual => read.work_HirCapturedType.write(actual)))
    .field("result", value => read.work_HirCapturedType.write(value.result))
    .field("abi", value => sequenceWork("[string]", value.abi, actual => scalarWork("string", actual)))
    .finish());
  const work_HirIntegerOperandCapture: TirRecordVisitPlan<HirIntegerOperandCapture> = defineRecord<HirIntegerOperandCapture>("HirIntegerOperandCapture", "HirIntegerOperandCapture", null, null, fields => fields
    .field("runtimeBase", value => scalarWork("RuntimeBase", value.runtimeBase))
    .field("signedness", value => scalarWork("Signedness", value.signedness))
    .field("width", value => scalarWork("IntegerWidth", value.width))
    .finish());
  const work_HirAddressIntegerCapture_width_32: TirRecordVisitPlan<HirAddressIntegerCapture & { readonly width: 32 }> = defineRecord<HirAddressIntegerCapture & { readonly width: 32 }>("HirAddressIntegerCapture", "HirAddressIntegerCapture", null, null, fields => fields
    .field("width", value => scalarWork("32", value.width))
    .field("runtimeBase", value => scalarWork("'number", value.runtimeBase))
    .field("signedness", value => scalarWork("'unsigned", value.signedness))
    .finish());
  const work_HirAddressIntegerCapture_width_64: TirRecordVisitPlan<HirAddressIntegerCapture & { readonly width: 64 }> = defineRecord<HirAddressIntegerCapture & { readonly width: 64 }>("HirAddressIntegerCapture", "HirAddressIntegerCapture", null, null, fields => fields
    .field("width", value => scalarWork("64", value.width))
    .field("runtimeBase", value => scalarWork("'bigint", value.runtimeBase))
    .field("signedness", value => scalarWork("'unsigned", value.signedness))
    .finish());
  const work_HirPointerOperationCapture_family_typed_location: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "typed-location"; readonly operation: "address-of" | "allocate" | "load" | "store" | "equal-pointer" | "hash-pointer" | "bind-pointer" | "project-pointer" }> = defineRecord<HirPointerOperationCapture & { readonly family: "typed-location"; readonly operation: "address-of" | "allocate" | "load" | "store" | "equal-pointer" | "hash-pointer" | "bind-pointer" | "project-pointer" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'typed-location", value.family))
    .field("operation", value => scalarWork("LocationOperation", value.operation))
    .field("exportName", value => scalarWork("string", value.exportName))
    .field("arguments", value => sequenceWork("[SourceNodeRef]", value.arguments, actual => read.work_SourceNodeRef.write(actual)))
    .field("typeArguments", value => sequenceWork("[SourceNodeRef]", value.typeArguments, actual => read.work_SourceNodeRef.write(actual)))
    .field("selection", value => scalarWork("CaptureSelection", value.selection))
    .field("pointee", value => scalarWork("CapturePointee", value.pointee))
    .finish());
  const work_HirPointerOperationCapture_operation_view: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "typed-location"; readonly operation: "view" }> = defineRecord<HirPointerOperationCapture & { readonly family: "typed-location"; readonly operation: "view" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'typed-location", value.family))
    .field("operation", value => scalarWork("'view", value.operation))
    .field("pointer", value => read.work_SourceNodeRef.write(value.pointer))
    .field("read", value => read.work_SourceNodeRef.write(value.read))
    .field("write", value => read.work_SourceNodeRef.write(value.write))
    .field("optional", value => scalarWork("boolean", value.optional))
    .finish());
  const work_HirPointerOperationCapture_operation_load: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "native-pointer"; readonly operation: "load" }> = defineRecord<HirPointerOperationCapture & { readonly family: "native-pointer"; readonly operation: "load" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'native-pointer", value.family))
    .field("operation", value => scalarWork("'load", value.operation))
    .field("pointer", value => read.work_SourceNodeRef.write(value.pointer))
    .finish());
  const work_HirPointerOperationCapture_operation_store: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "native-pointer"; readonly operation: "store" }> = defineRecord<HirPointerOperationCapture & { readonly family: "native-pointer"; readonly operation: "store" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'native-pointer", value.family))
    .field("operation", value => scalarWork("'store", value.operation))
    .field("pointer", value => read.work_SourceNodeRef.write(value.pointer))
    .field("value", value => read.work_SourceNodeRef.write(value.value))
    .finish());
  const work_HirPointerOperationCapture_operation_offset: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "native-pointer"; readonly operation: "offset" }> = defineRecord<HirPointerOperationCapture & { readonly family: "native-pointer"; readonly operation: "offset" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'native-pointer", value.family))
    .field("operation", value => scalarWork("'offset", value.operation))
    .field("pointer", value => read.work_SourceNodeRef.write(value.pointer))
    .field("offset", value => read.work_SourceNodeRef.write(value.offset))
    .finish());
  const work_HirPointerOperationCapture_operation_bind_raw_pointer: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-address"; readonly operation: "bind-raw-pointer" }> = defineRecord<HirPointerOperationCapture & { readonly family: "raw-address"; readonly operation: "bind-raw-pointer" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'raw-address", value.family))
    .field("operation", value => scalarWork("'bind-raw-pointer", value.operation))
    .field("identity", value => read.work_SourceNodeRef.write(value.identity))
    .finish());
  const work_HirPointerOperationCapture_operation_equal_raw_pointer: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-address"; readonly operation: "equal-raw-pointer" }> = defineRecord<HirPointerOperationCapture & { readonly family: "raw-address"; readonly operation: "equal-raw-pointer" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'raw-address", value.family))
    .field("operation", value => scalarWork("'equal-raw-pointer", value.operation))
    .field("left", value => read.work_SourceNodeRef.write(value.left))
    .field("right", value => read.work_SourceNodeRef.write(value.right))
    .finish());
  const work_HirPointerOperationCapture_operation_hash_raw_pointer: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-address"; readonly operation: "hash-raw-pointer" }> = defineRecord<HirPointerOperationCapture & { readonly family: "raw-address"; readonly operation: "hash-raw-pointer" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'raw-address", value.family))
    .field("operation", value => scalarWork("'hash-raw-pointer", value.operation))
    .field("pointer", value => read.work_SourceNodeRef.write(value.pointer))
    .finish());
  const work_HirPointerOperationCapture_operation_to_raw: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "to-raw" }> = defineRecord<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "to-raw" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'raw-memory", value.family))
    .field("operation", value => scalarWork("'to-raw", value.operation))
    .field("pointer", value => read.work_SourceNodeRef.write(value.pointer))
    .field("layout", value => read.work_SourceNodeRef.write(value.layout))
    .finish());
  const work_HirPointerOperationCapture_operation_reinterpret: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "reinterpret" }> = defineRecord<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "reinterpret" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'raw-memory", value.family))
    .field("operation", value => scalarWork("'reinterpret", value.operation))
    .field("raw", value => read.work_SourceNodeRef.write(value.raw))
    .field("layout", value => read.work_SourceNodeRef.write(value.layout))
    .finish());
  const work_HirPointerOperationCapture_operation_byte_offset: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "byte-offset" }> = defineRecord<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "byte-offset" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'raw-memory", value.family))
    .field("operation", value => scalarWork("'byte-offset", value.operation))
    .field("raw", value => read.work_SourceNodeRef.write(value.raw))
    .field("offset", value => read.work_SourceNodeRef.write(value.offset))
    .field("integer", value => work_HirIntegerOperandCapture.write(value.integer))
    .field("dataLayout", value => read.work_SourceNodeRef.write(value.dataLayout))
    .finish());
  const work_HirPointerOperationCapture_operation_raw_to_address_integer: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "raw-to-address-integer" }> = defineRecord<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "raw-to-address-integer" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'raw-memory", value.family))
    .field("operation", value => scalarWork("'raw-to-address-integer", value.operation))
    .field("raw", value => read.work_SourceNodeRef.write(value.raw))
    .field("integer", value => work_HirAddressIntegerCapture.write(value.integer))
    .field("dataLayout", value => read.work_SourceNodeRef.write(value.dataLayout))
    .finish());
  const work_HirPointerOperationCapture_operation_address_integer_to_raw: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "address-integer-to-raw" }> = defineRecord<HirPointerOperationCapture & { readonly family: "raw-memory"; readonly operation: "address-integer-to-raw" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'raw-memory", value.family))
    .field("operation", value => scalarWork("'address-integer-to-raw", value.operation))
    .field("address", value => read.work_SourceNodeRef.write(value.address))
    .field("integer", value => work_HirAddressIntegerCapture.write(value.integer))
    .field("dataLayout", value => read.work_SourceNodeRef.write(value.dataLayout))
    .finish());
  const work_HirPointerOperationCapture_operation_keep_alive: TirRecordVisitPlan<HirPointerOperationCapture & { readonly family: "keep-alive"; readonly operation: "keep-alive" }> = defineRecord<HirPointerOperationCapture & { readonly family: "keep-alive"; readonly operation: "keep-alive" }>("HirPointerOperationCapture", "HirPointerOperationCapture", null, null, fields => fields
    .field("family", value => scalarWork("'keep-alive", value.family))
    .field("operation", value => scalarWork("'keep-alive", value.operation))
    .field("value", value => read.work_SourceNodeRef.write(value.value))
    .finish());
  const work_HirPointerTypeCapture: TirRecordVisitPlan<HirPointerTypeCapture> = unionRecord<HirPointerTypeCapture>((value: HirPointerTypeCapture): TirTypedRecordWork => {
    switch (value.kind) {
      case "raw-address": return work_HirPointerTypeCapture_raw_address.write(value);
      case "typed-location": return work_HirPointerTypeCapture_typed_location.write(value);
      case "native-pointer": return work_HirPointerTypeCapture_native_pointer.write(value);
      case "function-pointer": return work_HirPointerTypeCapture_function_pointer.write(value);
    }
  });
  const work_HirAddressIntegerCapture: TirRecordVisitPlan<HirAddressIntegerCapture> = unionRecord<HirAddressIntegerCapture>((value: HirAddressIntegerCapture): TirTypedRecordWork => {
    switch (value.width) {
      case 32: return work_HirAddressIntegerCapture_width_32.write(value);
      case 64: return work_HirAddressIntegerCapture_width_64.write(value);
    }
  });
  const work_HirPointerOperationCapture: TirRecordVisitPlan<HirPointerOperationCapture> = unionRecord<HirPointerOperationCapture>((value: HirPointerOperationCapture): TirTypedRecordWork => {
    switch (value.family) {
      case "typed-location": switch (value.operation) {
        case "view": return work_HirPointerOperationCapture_operation_view.write(value);
        case "address-of": case "allocate": case "load": case "store": case "equal-pointer": case "hash-pointer": case "bind-pointer": case "project-pointer": return work_HirPointerOperationCapture_family_typed_location.write(value);
      }
      case "native-pointer": switch (value.operation) {
        case "load": return work_HirPointerOperationCapture_operation_load.write(value);
        case "store": return work_HirPointerOperationCapture_operation_store.write(value);
        case "offset": return work_HirPointerOperationCapture_operation_offset.write(value);
      }
      case "raw-address": switch (value.operation) {
        case "bind-raw-pointer": return work_HirPointerOperationCapture_operation_bind_raw_pointer.write(value);
        case "equal-raw-pointer": return work_HirPointerOperationCapture_operation_equal_raw_pointer.write(value);
        case "hash-raw-pointer": return work_HirPointerOperationCapture_operation_hash_raw_pointer.write(value);
      }
      case "raw-memory": switch (value.operation) {
        case "to-raw": return work_HirPointerOperationCapture_operation_to_raw.write(value);
        case "reinterpret": return work_HirPointerOperationCapture_operation_reinterpret.write(value);
        case "byte-offset": return work_HirPointerOperationCapture_operation_byte_offset.write(value);
        case "raw-to-address-integer": return work_HirPointerOperationCapture_operation_raw_to_address_integer.write(value);
        case "address-integer-to-raw": return work_HirPointerOperationCapture_operation_address_integer_to_raw.write(value);
      }
      case "keep-alive": return work_HirPointerOperationCapture_operation_keep_alive.write(value);
    }
  });
  const work_C__HirPointerTypeCapture__available: TirRecordVisitPlan<CapturedFact<HirPointerTypeCapture | null> & { readonly kind: "available" }> = defineRecord<CapturedFact<HirPointerTypeCapture | null> & { readonly kind: "available" }>("C<?HirPointerTypeCapture>", "available", null, null, fields => fields
    .field("value", value => nullableWork(value.value, actual => work_HirPointerTypeCapture.write(actual)))
    .finish());
  const work_C__HirPointerTypeCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirPointerTypeCapture | null> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<HirPointerTypeCapture | null> & { readonly kind: "unavailable" }>("C<?HirPointerTypeCapture>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__HirPointerTypeCapture_: TirRecordVisitPlan<CapturedFact<HirPointerTypeCapture | null>> = unionRecord<CapturedFact<HirPointerTypeCapture | null>>((value: CapturedFact<HirPointerTypeCapture | null>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__HirPointerTypeCapture__available.write(value);
      case "unavailable": return work_C__HirPointerTypeCapture__unavailable.write(value);
    }
  });
  const work_C__HirPointerOperationCapture__available: TirRecordVisitPlan<CapturedFact<HirPointerOperationCapture | null> & { readonly kind: "available" }> = defineRecord<CapturedFact<HirPointerOperationCapture | null> & { readonly kind: "available" }>("C<?HirPointerOperationCapture>", "available", null, null, fields => fields
    .field("value", value => nullableWork(value.value, actual => work_HirPointerOperationCapture.write(actual)))
    .finish());
  const work_C__HirPointerOperationCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirPointerOperationCapture | null> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<HirPointerOperationCapture | null> & { readonly kind: "unavailable" }>("C<?HirPointerOperationCapture>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__HirPointerOperationCapture_: TirRecordVisitPlan<CapturedFact<HirPointerOperationCapture | null>> = unionRecord<CapturedFact<HirPointerOperationCapture | null>>((value: CapturedFact<HirPointerOperationCapture | null>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__HirPointerOperationCapture__available.write(value);
      case "unavailable": return work_C__HirPointerOperationCapture__unavailable.write(value);
    }
  });
  return { work_HirPointerTypeCapture_raw_address, work_HirPointerTypeCapture_typed_location, work_HirPointerTypeCapture_native_pointer, work_HirPointerTypeCapture_function_pointer, work_HirIntegerOperandCapture, work_HirAddressIntegerCapture_width_32, work_HirAddressIntegerCapture_width_64, work_HirPointerOperationCapture_family_typed_location, work_HirPointerOperationCapture_operation_view, work_HirPointerOperationCapture_operation_load, work_HirPointerOperationCapture_operation_store, work_HirPointerOperationCapture_operation_offset, work_HirPointerOperationCapture_operation_bind_raw_pointer, work_HirPointerOperationCapture_operation_equal_raw_pointer, work_HirPointerOperationCapture_operation_hash_raw_pointer, work_HirPointerOperationCapture_operation_to_raw, work_HirPointerOperationCapture_operation_reinterpret, work_HirPointerOperationCapture_operation_byte_offset, work_HirPointerOperationCapture_operation_raw_to_address_integer, work_HirPointerOperationCapture_operation_address_integer_to_raw, work_HirPointerOperationCapture_operation_keep_alive, work_HirPointerTypeCapture, work_HirAddressIntegerCapture, work_HirPointerOperationCapture, work_C__HirPointerTypeCapture__available, work_C__HirPointerTypeCapture__unavailable, work_C__HirPointerTypeCapture_, work_C__HirPointerOperationCapture__available, work_C__HirPointerOperationCapture__unavailable, work_C__HirPointerOperationCapture_ };
};
