import type { DataflowAccount, DataflowResult } from "../dataflow/contract.js";
import { accountFailure, chargeWork } from "../dataflow/index.js";
import type { ItemNodeRef, LibraryExportIdentity, LocalRef, NodeRef, SourceNodeRef } from "../ids/contract.js";
import type { AccessLocation } from "../ir-infer/contract.js";
import type { HirCallableEndpoint } from "../ir-hir/contract.js";
import type { MemberSelection } from "../ir-tir/contract.js";
import type {
  ArtifactBindings, BindingVector, BodyInstance, DeclaredExecution, Execution, MemberKey, MemberOrigin,
  MemberStorageSelection, ReachedClass,
} from "../ir-types/contract.js";
import type { SummaryCallback } from "../snapshot/contract.js";
import type { CallResultOrigin, Projection, RelationalArena } from "./arena-data.js";
import type { CreatedSlot, LogicalCell, LogicalCellOccurrence, StableReference } from "./cells-data.js";
import type { FieldInputSubject, InitializationPoint, InitializationTable, InitializationWitness, SummaryPosition } from "./initialization-data.js";
import type { BoundProducerRef, MirPoint, RelationalOwner, RelationalSite, SummaryKey } from "./relations-data.js";
import type { CallbackExchange, EffectPaths, EscapeTarget, Summary, SummaryBacking, SummaryWrite } from "./summary-data.js";

type Scalar = string | number | bigint | boolean | null;
type Equal<Value> = (account: DataflowAccount, left: Value, right: Value) => boolean;
type ScalarKey<Value> = { [Field in keyof Value]-?: Value[Field] extends Scalar ? Field : never }[keyof Value];

const admit = (account: DataflowAccount, work = 1): boolean => chargeWork(account, work) === null;
const scalar = (account: DataflowAccount, left: unknown, right: unknown): boolean =>
  admit(account, 1 + (typeof left === "string" ? left.length : 0) + (typeof right === "string" ? right.length : 0)) && Object.is(left, right);

function field<Value, Key extends keyof Value>(account: DataflowAccount, left: Value, right: Value, key: Key, equal: Equal<Value[Key]>): boolean {
  return admit(account) && equal(account, left[key], right[key]);
}

function fields<Shape>(account: DataflowAccount, left: Shape, right: Shape, ...keys: ScalarKey<Shape>[]): boolean {
  for (const key of keys)
    if (!admit(account) || !scalar(account, left[key], right[key])) return false;
  return true;
}

function compareRows<Value>(account: DataflowAccount, left: readonly Value[], right: readonly Value[], equal: Equal<Value>): boolean {
  if (!admit(account)) return false;
  const size = left.length;
  if (size !== right.length) return false;
  for (let index = 0; index < size; index += 1) {
    if (!admit(account)) return false;
    const first = left[index];
    const second = right[index];
    if (first === undefined || second === undefined) throw new TypeError("Summary comparison requires actual dense rows.");
    if (!equal(account, first, second)) return false;
  }
  return true;
}

function compareNullable<Value>(account: DataflowAccount, left: Value | null, right: Value | null, equal: Equal<Value>): boolean {
  return left === null || right === null ? left === right : equal(account, left, right);
}

const scalarRows: Equal<readonly Scalar[]> = (account, left, right) => compareRows(account, left, right, scalar);
const node: Equal<NodeRef> = (account, left, right) => fields(account, left, right, "body", "node");
const item: Equal<ItemNodeRef> = (account, left, right) => fields(account, left, right, "owner", "node");
const local: Equal<LocalRef> = (account, left, right) => fields(account, left, right, "body", "local");
const point: Equal<MirPoint> = (account, left, right) => fields(account, left, right, "block", "statement");
const source: Equal<SourceNodeRef> = (account, left, right) => admit(account) && (left.kind === "body"
  ? right.kind === "body" && field(account, left, right, "value", node)
  : right.kind === "item" && field(account, left, right, "value", item));
const bindings: Equal<BindingVector> = (account, left, right) =>
  field(account, left, right, "classBindings", parameterBindings) && field(account, left, right, "methodBindings", parameterBindings)
  && field(account, left, right, "capturedBindings", parameterBindings) && field(account, left, right, "selfBindings", selfBindings);
const parameterBindingValue: Equal<BindingVector["classBindings"][number]> = (account, left, right) => fields(account, left, right, "kind", "parameter")
  && (left.kind !== "bound" || right.kind === "bound" && fields(account, left, right, "type"));
const parameterBindings: Equal<readonly BindingVector["classBindings"][number][]> = (account, left, right) => compareRows(account, left, right, parameterBindingValue);
const selfBindingValue: Equal<BindingVector["selfBindings"][number]> = (account, left, right) => fields(account, left, right, "kind", "owner")
  && (left.kind !== "bound" || right.kind === "bound" && fields(account, left, right, "type"));
const selfBindings: Equal<readonly BindingVector["selfBindings"][number][]> = (account, left, right) => compareRows(account, left, right, selfBindingValue);
const artifact: Equal<ArtifactBindings> = (account, left, right) => admit(account) && (left.kind === "parametric"
  ? right.kind === "parametric" : right.kind === "instantiated" && field(account, left, right, "bindings", bindings));
const instance: Equal<BodyInstance> = (account, left, right) => fields(account, left, right, "body") && field(account, left, right, "bindings", artifact);
const reachedClass: Equal<ReachedClass> = (account, left, right) => fields(account, left, right, "type") && field(account, left, right, "bindings", bindings);
const reachedClassOrNull: Equal<ReachedClass | null> = (account, left, right) => compareNullable(account, left, right, reachedClass);
const environment = (account: DataflowAccount, left: Execution["environment"], right: Execution["environment"]): boolean =>
  left === undefined || right === undefined ? left === right
    : field(account, left, right, "receiver", reachedClassOrNull) && field(account, left, right, "formals", reachedFormals);
const reachedFormalValue: Equal<NonNullable<Execution["environment"]>["formals"][number]> = (account, left, right) =>
  fields(account, left, right, "formal") && admit(account) && (left.kind === "class" ? right.kind === "class" && field(account, left, right, "reached", reachedClass)
    : right.kind === "code" && field(account, left, right, "reached", reachedCode));
const reachedFormals: Equal<readonly NonNullable<Execution["environment"]>["formals"][number][]> = (account, left, right) => compareRows(account, left, right, reachedFormalValue);
const reachedCode: Equal<Extract<NonNullable<Execution["environment"]>["formals"][number], { readonly kind: "code" }>["reached"]> =
  (account, left, right) => field(account, left, right, "instance", instance) && fields(account, left, right, "signature");
const execution: Equal<Execution> = (account, left, right) => field(account, left, right, "instance", instance)
  && fields(account, left, right, "provided") && field(account, left, right, "environment", environment);
const request: Equal<DeclaredExecution["request"]> = (account, left, right) =>
  fields(account, left, right, "definition", "endpoint", "ordinal") && field(account, left, right, "bindings", artifact);
const declared: Equal<DeclaredExecution> = (account, left, right) => field(account, left, right, "request", request) && fields(account, left, right, "provided");
const key: Equal<SummaryKey> = (account, left, right) => admit(account) && (left.kind === "body"
  ? right.kind === "body" && field(account, left, right, "execution", execution)
  : right.kind === "declared" && field(account, left, right, "execution", declared));
const owner: Equal<RelationalOwner> = (account, left, right) => admit(account) && (left.kind === "body"
  ? right.kind === "body" && field(account, left, right, "execution", execution)
  : right.kind === "summary" && field(account, left, right, "key", key));
const libraryModule: Equal<LibraryExportIdentity["module"]> = (account, left, right) =>
  fields(account, left, right, "providerId", "providerVersion", "packageName", "moduleSpecifier", "providerModuleId");
const libraryExport: Equal<LibraryExportIdentity> = (account, left, right) => field(account, left, right, "module", libraryModule)
  && fields(account, left, right, "exportId", "memberId", "signatureId");
const site: Equal<RelationalSite> = (account, left, right) => admit(account) && (left.kind === "node"
  ? right.kind === "node" && field(account, left, right, "node", source)
  : right.kind === "declared" && field(account, left, right, "identity", libraryExport) && fields(account, left, right, "site"));
const position: Equal<SummaryPosition> = (account, left, right) => admit(account) && (left.kind === "body"
  ? right.kind === "body" && field(account, left, right, "execution", execution) && field(account, left, right, "point", point) && fields(account, left, right, "edge")
  : right.kind === "declared" && field(account, left, right, "execution", declared) && field(account, left, right, "source", source));
const boundRef: Equal<BoundProducerRef> = (account, left, right) => field(account, left, right, "owner", owner) && fields(account, left, right, "producer");
const slot: Equal<FieldInputSubject> = (account, left, right) => admit(account) && (left.kind === "receiver"
  ? right.kind === "receiver" : right.kind === left.kind && fields(account, left, right, "index"));

const rational: Equal<Extract<MemberKey, { readonly kind: "number" }>["value"]> =
  (account, left, right) => fields(account, left, right, "numerator", "denominator", "negativeZero");
const memberKey: Equal<MemberKey> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "text": return right.kind === "text" && fields(account, left, right, "value");
    case "number": return right.kind === "number" && field(account, left, right, "value", rational);
    case "symbol": return right.kind === "symbol" && fields(account, left, right, "declaration");
  }
};
const memberOriginValue: Equal<MemberOrigin> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "declared": return right.kind === "declared" && fields(account, left, right, "declaration");
    case "class-prototype": return right.kind === "class-prototype" && fields(account, left, right, "owner");
    case "intrinsic": return right.kind === "intrinsic" && fields(account, left, right, "symbol");
    case "source-member": return right.kind === "source-member" && field(account, left, right, "occurrence", node);
    case "mapped": return right.kind === "mapped" && field(account, left, right, "owner", source) && field(account, left, right, "key", memberKey);
  }
};
const memberOrigins: Equal<readonly MemberOrigin[]> = (account, left, right) => compareRows(account, left, right, memberOriginValue);
const memberStorage: Equal<MemberStorageSelection> = (account, left, right) => field(account, left, right, "key", memberKey)
  && field(account, left, right, "origins", memberOrigins) && field(account, left, right, "selectedDeclarations", scalarRows)
  && fields(account, left, right, "primary") && field(account, left, right, "bindings", bindings);
const endpointValue: Equal<HirCallableEndpoint> = (account, left, right) => fields(account, left, right, "declaration", "role", "signature", "body");
const endpoint: Equal<HirCallableEndpoint | null> = (account, left, right) => compareNullable(account, left, right, endpointValue);
const location: Equal<AccessLocation> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "data": return right.kind === "data" && field(account, left, right, "check", extentCheck) && fields(account, left, right, "receiver");
    case "static": return right.kind === "static" && field(account, left, right, "field", item) && fields(account, left, right, "qualifier");
    case "method": return right.kind === "method" && field(account, left, right, "call", node);
    default: return left.kind === right.kind;
  }
};
const extentCheck: Equal<Extract<AccessLocation, { readonly kind: "data" }>["check"]> =
  (account, left, right) => admit(account) && (left.kind === "required" ? right.kind === "required" && fields(account, left, right, "failure") : left.kind === right.kind);
const memberDecision: Equal<MemberSelection["decision"]> = (account, left, right) => memberStorage(account, left, right)
  && fields(account, left, right, "read", "write") && field(account, left, right, "getter", endpoint) && field(account, left, right, "setter", endpoint)
  && field(account, left, right, "location", location);
const accessorValue: Equal<NonNullable<MemberSelection["getter"]>> = (account, left, right) =>
  fields(account, left, right, "signature") && field(account, left, right, "bindings", bindings);
const accessor: Equal<NonNullable<MemberSelection["getter"]> | null> = (account, left, right) => compareNullable(account, left, right, accessorValue);
const member: Equal<MemberSelection> = (account, left, right) => field(account, left, right, "decision", memberDecision)
  && field(account, left, right, "getter", accessor) && field(account, left, right, "setter", accessor);
const projection: Equal<Projection> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "field": case "method-value": return right.kind === left.kind && field(account, left, right, "member", member);
    case "index": return right.kind === "index" && fields(account, left, right, "constant");
    case "element": case "deref": return right.kind === left.kind;
  }
};

const declaration: Equal<Extract<StableReference, { readonly kind: "static" }>["declaration"]> =
  (account, left, right) => fields(account, left, right, "definition") && field(account, left, right, "bindings", artifact);
const createdAnchor: Equal<Extract<LogicalCell, { readonly kind: "created" }>["anchor"]> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "local": return right.kind === "local" && fields(account, left, right, "local");
    case "parameter": case "capture": return right.kind === left.kind && fields(account, left, right, "index");
    case "static": return right.kind === "static" && field(account, left, right, "declaration", declaration);
    case "receiver": case "result": return right.kind === left.kind;
  }
};
const createdSlot: Equal<CreatedSlot> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "local": return right.kind === "local" && field(account, left, right, "local", local);
    case "capture": return right.kind === "capture" && fields(account, left, right, "path", "index");
    case "field": return right.kind === "field" && field(account, left, right, "member", memberStorage);
    case "entity": return right.kind === "entity";
  }
};
const projectedAnchor: Equal<Extract<LogicalCell, { readonly kind: "projected" }>["anchor"]> = (account, left, right) =>
  admit(account) && (left.kind === "held" ? right.kind === "held" && fields(account, left, right, "producer")
    : right.kind === "completion" && fields(account, left, right, "exit", "value"));
const cell: Equal<LogicalCell> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "created": return right.kind === "created" && field(account, left, right, "anchor", createdAnchor) && field(account, left, right, "slot", createdSlot);
    case "projected": return right.kind === "projected" && field(account, left, right, "anchor", projectedAnchor) && fields(account, left, right, "path");
    case "detached": return right.kind === "detached";
    case "local": return right.kind === "local" && fields(account, left, right, "local");
    case "parameter": case "capture": return right.kind === left.kind && fields(account, left, right, "index");
    case "static": return right.kind === "static" && field(account, left, right, "declaration", declaration);
  }
};
const projectedSource: Equal<Extract<LogicalCellOccurrence, { readonly kind: "projected" }>["source"]> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "write": return right.kind === "write" && fields(account, left, right, "place");
    case "initializer": return right.kind === "initializer" && fields(account, left, right, "place") && field(account, left, right, "summary", key);
    case "application": return right.kind === "application" && field(account, left, right, "summary", key) && fields(account, left, right, "cell");
  }
};
const occurrence: Equal<LogicalCellOccurrence> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "declared": return right.kind === "declared" && field(account, left, right, "at", site);
    case "entry": return right.kind === "entry" && field(account, left, right, "execution", execution) && fields(account, left, right, "local");
    case "statement": return right.kind === "statement" && field(account, left, right, "execution", execution) && field(account, left, right, "point", point);
    case "projected": return right.kind === "projected" && field(account, left, right, "execution", execution)
      && field(account, left, right, "point", point) && field(account, left, right, "source", projectedSource);
  }
};
const lifetimeValue: Equal<RelationalArena["cells"][number]["lifetimes"][number]> = (account, left, right) => fields(account, left, right, "kind")
  && field(account, left, right, "execution", execution) && field(account, left, right, "point", point) && fields(account, left, right, "local");
const lifetimes: Equal<readonly RelationalArena["cells"][number]["lifetimes"][number][]> = (account, left, right) => compareRows(account, left, right, lifetimeValue);
const cellValue: Equal<RelationalArena["cells"][number]> = (account, left, right) => fields(account, left, right, "id")
  && field(account, left, right, "role", cell) && field(account, left, right, "occurrence", occurrence) && field(account, left, right, "lifetimes", lifetimes);
const cells: Equal<readonly RelationalArena["cells"][number][]> = (account, left, right) => compareRows(account, left, right, cellValue);
const projectionValue: Equal<RelationalArena["projections"][number]> = (account, left, right) =>
  fields(account, left, right, "id", "parent") && field(account, left, right, "projection", projection);
const projections: Equal<readonly RelationalArena["projections"][number][]> = (account, left, right) => compareRows(account, left, right, projectionValue);
const iteratorRole: Equal<Extract<CallResultOrigin["callee"], { readonly kind: "iterator" }>["role"]> = (account, left, right) =>
  typeof left === "string" || typeof right === "string"
    ? typeof left === "string" && typeof right === "string" && scalar(account, left, right) : fields(account, left, right, "arm", "member");
const call: Equal<CallResultOrigin["callee"]> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "direct": return right.kind === "direct" && fields(account, left, right, "definition");
    case "indirect": return right.kind === "indirect";
    case "accessor": return right.kind === "accessor" && fields(account, left, right, "role", "definition", "block");
    case "iterator": return right.kind === "iterator" && field(account, left, right, "role", iteratorRole) && fields(account, left, right, "definition", "block");
  }
};
const producerValue: Equal<RelationalArena["producers"][number]> = (account, left, right) => {
  if (!fields(account, left, right, "id", "path") || !admit(account)) return false;
  switch (left.kind) {
    case "allocation": return right.kind === "allocation" && field(account, left, right, "at", site);
    case "code-value": return right.kind === "code-value" && field(account, left, right, "at", node) && fields(account, left, right, "block", "statement", "creator");
    case "immutable-string": return right.kind === "immutable-string" && fields(account, left, right, "text");
    case "immutable-operation-result": case "handle-formation":
      return right.kind === left.kind && field(account, left, right, "at", node) && fields(account, left, right, "block");
    case "returned-handle": return right.kind === "returned-handle" && field(account, left, right, "at", node) && fields(account, left, right, "block", "source");
    case "parameter": case "capture": return right.kind === left.kind && fields(account, left, right, "index");
    case "receiver": return right.kind === "receiver";
    case "local": return right.kind === "local" && field(account, left, right, "local", local);
    case "shared": return right.kind === "shared" && fields(account, left, right, "definition");
    case "cell-content": return right.kind === "cell-content" && fields(account, left, right, "cell", "phase");
    case "suspension-input": return right.kind === "suspension-input" && field(account, left, right, "at", node) && fields(account, left, right, "block", "channel");
    case "created-call-result": case "immutable-call-result": case "open-call-result":
      return right.kind === left.kind && field(account, left, right, "at", node) && fields(account, left, right, "exit") && field(account, left, right, "callee", call);
  }
};
const producers: Equal<readonly RelationalArena["producers"][number][]> = (account, left, right) => compareRows(account, left, right, producerValue);
const arguments_Value: Equal<RelationalArena["contexts"][number]["arguments"][number]> = (account, left, right) => admit(account) &&
  (left.kind === "omitted" ? right.kind === "omitted" : right.kind === "provided" && fields(account, left, right, "origins"));
const arguments_: Equal<readonly RelationalArena["contexts"][number]["arguments"][number][]> = (account, left, right) => compareRows(account, left, right, arguments_Value);
const captureValue: Equal<RelationalArena["contexts"][number]["captures"][number]> = (account, left, right) =>
  admit(account) && ("origins" in left ? "origins" in right && fields(account, left, right, "index", "origins")
    : !("origins" in right) && fields(account, left, right, "index", "location", "cell"));
const captures: Equal<readonly RelationalArena["contexts"][number]["captures"][number][]> = (account, left, right) => compareRows(account, left, right, captureValue);
const contextValue: Equal<RelationalArena["contexts"][number]> = (account, left, right) => fields(account, left, right, "id", "receiver")
  && field(account, left, right, "arguments", arguments_) && field(account, left, right, "captures", captures);
const contexts: Equal<readonly RelationalArena["contexts"][number][]> = (account, left, right) => compareRows(account, left, right, contextValue);
const boundProducerValue: Equal<RelationalArena["boundProducers"][number]> = (account, left, right) =>
  fields(account, left, right, "id", "producer") && field(account, left, right, "bindings", bindings) && fields(account, left, right, "context");
const boundProducers: Equal<readonly RelationalArena["boundProducers"][number][]> = (account, left, right) => compareRows(account, left, right, boundProducerValue);
const originValue: Equal<RelationalArena["origins"][number]> = (account, left, right) => fields(account, left, right, "id", "includesAbsence")
  && field(account, left, right, "producers", scalarRows) && admit(account) && (left.kind === "complete"
    ? right.kind === "complete" : right.kind === "open" && field(account, left, right, "boundaries", scalarRows));
const origins: Equal<readonly RelationalArena["origins"][number][]> = (account, left, right) => compareRows(account, left, right, originValue);
const boundarieValue: Equal<RelationalArena["boundaries"][number]> = (account, left, right) => fields(account, left, right, "kind", "id")
  && field(account, left, right, "at", site) && fields(account, left, right, "subject", "owner") && field(account, left, right, "bindings", bindings)
  && fields(account, left, right, "context", "detail");
const boundaries: Equal<readonly RelationalArena["boundaries"][number][]> = (account, left, right) => compareRows(account, left, right, boundarieValue);
const arena: Equal<RelationalArena> = (account, left, right) => field(account, left, right, "cells", cells) && field(account, left, right, "projections", projections)
  && field(account, left, right, "producers", producers) && field(account, left, right, "contexts", contexts) && field(account, left, right, "boundProducers", boundProducers)
  && field(account, left, right, "origins", origins) && field(account, left, right, "boundaries", boundaries);

const viaRow: Equal<InitializationWitness["via"][number]> = (account, left, right) => field(account, left, right, "key", key) && fields(account, left, right, "row");
const via: Equal<readonly InitializationWitness["via"][number][]> = (account, left, right) => compareRows(account, left, right, viaRow);
const witness: Equal<InitializationWitness> = (account, left, right) => field(account, left, right, "read", source) && field(account, left, right, "via", via);
const pointValue: Equal<InitializationPoint> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "return": case "unwind": return right.kind === left.kind;
    case "need": return right.kind === "need" && field(account, left, right, "at", position) && fields(account, left, right, "cell")
      && field(account, left, right, "witness", witness);
    case "field-need": return right.kind === "field-need" && field(account, left, right, "at", position) && field(account, left, right, "subject", slot)
      && fields(account, left, right, "path", "place") && field(account, left, right, "witness", witness);
    case "before": return right.kind === "before" && field(account, left, right, "at", position) && field(account, left, right, "subject", boundRef);
    case "drive-cell-need": return right.kind === "drive-cell-need" && field(account, left, right, "handle", boundRef)
      && fields(account, left, right, "row", "cell") && field(account, left, right, "read", source);
    case "drive-field-need": return right.kind === "drive-field-need" && field(account, left, right, "handle", boundRef)
      && fields(account, left, right, "row") && field(account, left, right, "input", slot) && fields(account, left, right, "path") && field(account, left, right, "read", source);
    case "completed": return right.kind === "completed" && field(account, left, right, "handle", boundRef)
      && field(account, left, right, "computation", execution) && fields(account, left, right, "exit");
  }
};
const points: Equal<readonly InitializationPoint[]> = (account, left, right) => compareRows(account, left, right, pointValue);
const eventValue: Equal<InitializationTable["events"][number]> = (account, left, right) => fields(account, left, right, "kind")
  && field(account, left, right, "subject", boundRef) && fields(account, left, right, "exit");
const events: Equal<readonly InitializationTable["events"][number][]> = (account, left, right) => compareRows(account, left, right, eventValue);
const alternatives: Equal<readonly (readonly Scalar[])[]> = (account, left, right) => compareRows(account, left, right, scalarRows);
const conditionValue: Equal<InitializationTable["conditions"][number]> = (account, left, right) => field(account, left, right, "alternatives", alternatives);
const conditions: Equal<readonly InitializationTable["conditions"][number][]> = (account, left, right) => compareRows(account, left, right, conditionValue);
const initializationRowValue: Equal<InitializationTable["rows"][number]> = (account, left, right) => fields(account, left, right, "point", "cell", "condition");
const initializationRows: Equal<readonly InitializationTable["rows"][number][]> = (account, left, right) => compareRows(account, left, right, initializationRowValue);
const initialization: Equal<InitializationTable> = (account, left, right) => field(account, left, right, "cells", scalarRows)
  && field(account, left, right, "events", events) && field(account, left, right, "conditions", conditions) && field(account, left, right, "points", points)
  && field(account, left, right, "rows", initializationRows);

const inputValue: Equal<SummaryCallback["inputs"][number]> = (account, left, right) => fields(account, left, right, "kind", "parameterIndex")
  && (left.kind !== "argument-element" || right.kind === "argument-element" && fields(account, left, right, "sourceParameterIndex"));
const inputs: Equal<readonly SummaryCallback["inputs"][number][]> = (account, left, right) => compareRows(account, left, right, inputValue);
const constraintValue: Equal<SummaryCallback> = (account, left, right) => fields(account, left, right, "parameterIndex", "timing", "rejection")
  && field(account, left, right, "inputs", inputs);
const constraint: Equal<SummaryCallback | null> = (account, left, right) => compareNullable(account, left, right, constraintValue);
const writeValue: Equal<SummaryWrite> = (account, left, right) => fields(account, left, right, "target", "value");
const writes: Equal<readonly SummaryWrite[]> = (account, left, right) => compareRows(account, left, right, writeValue);
const boundary: Equal<Extract<CallbackExchange, { readonly kind: "unknown" }>["boundary"]> =
  (account, left, right) => field(account, left, right, "owner", owner) && fields(account, left, right, "boundary");
const handle: Equal<BoundProducerRef | null> = (account, left, right) => compareNullable(account, left, right, boundRef);
const callbackValue: Equal<CallbackExchange> = (account, left, right) => field(account, left, right, "subject", boundRef) && admit(account) && (left.kind === "unknown"
  ? right.kind === "unknown" && field(account, left, right, "boundary", boundary) && field(account, left, right, "signatures", scalarRows)
    && field(account, left, right, "constraint", constraint) && fields(account, left, right, "invocationOnly")
  : right.kind === "known" && field(account, left, right, "at", position) && fields(account, left, right, "signature", "provided", "context", "result", "thrown")
    && field(account, left, right, "handle", handle) && fields(account, left, right, "timing") && field(account, left, right, "shared", writes));
const callbacks: Equal<readonly CallbackExchange[]> = (account, left, right) => compareRows(account, left, right, callbackValue);
const target: Equal<EscapeTarget> = (account, left, right) => {
  if (!admit(account)) return false;
  switch (left.kind) {
    case "return": case "throw": return right.kind === left.kind;
    case "shared": return right.kind === "shared" && fields(account, left, right, "definition", "path");
    case "parameter": case "capture": return right.kind === left.kind && fields(account, left, right, "index", "path");
    case "receiver": return right.kind === "receiver" && fields(account, left, right, "path");
    case "callback": case "suspension": return right.kind === left.kind && field(account, left, right, "at", site);
    case "external": return right.kind === "external" && fields(account, left, right, "boundary");
  }
};
const retentionValue: Equal<Summary["retention"][number]> = (account, left, right) =>
  fields(account, left, right, "source") && field(account, left, right, "at", position) && field(account, left, right, "into", target);
const retention: Equal<readonly Summary["retention"][number][]> = (account, left, right) => compareRows(account, left, right, retentionValue);
const effects: Equal<EffectPaths> = (account, left, right) => field(account, left, right, "paths", scalarRows)
  && admit(account) && (left.kind === "complete" ? right.kind === "complete" : right.kind === "open" && field(account, left, right, "boundaries", scalarRows));
const parameterEffectValue: Equal<Summary["parameters"][number]> = (account, left, right) =>
  field(account, left, right, "slot", slot) && field(account, left, right, "reads", effects) && field(account, left, right, "writes", effects);
const parameterEffects: Equal<readonly Summary["parameters"][number][]> = (account, left, right) => compareRows(account, left, right, parameterEffectValue);
const captureEffectValue: Equal<Summary["captures"][number]> = (account, left, right) =>
  fields(account, left, right, "index") && field(account, left, right, "reads", effects) && field(account, left, right, "writes", effects);
const captureEffects: Equal<readonly Summary["captures"][number][]> = (account, left, right) => compareRows(account, left, right, captureEffectValue);
const completionValue: Equal<Summary["completionCells"][number]> = (account, left, right) => fields(account, left, right, "exit", "value", "cell", "path");
const completions: Equal<readonly Summary["completionCells"][number][]> = (account, left, right) => compareRows(account, left, right, completionValue);
const operation: Equal<SummaryBacking["operation"]> =
  (account, left, right) => fields(account, left, right, "family", "operation") && field(account, left, right, "at", node);
const use: Equal<SummaryBacking["use"]> = (account, left, right) =>
  admit(account) && (left.kind === "return" ? right.kind === "return" : right.kind === "argument"
    && field(account, left, right, "callee", key) && field(account, left, right, "slot", slot) && fields(account, left, right, "passing"));
const backingValue: Equal<SummaryBacking> = (account, left, right) => field(account, left, right, "at", position)
  && field(account, left, right, "operation", operation) && fields(account, left, right, "pointer", "cell") && field(account, left, right, "use", use);
const backing: Equal<readonly SummaryBacking[]> = (account, left, right) => compareRows(account, left, right, backingValue);
const summary: Equal<Summary> = (account, left, right) => field(account, left, right, "key", key) && fields(account, left, right, "signature")
  && field(account, left, right, "arena", arena) && field(account, left, right, "parameters", parameterEffects) && field(account, left, right, "captures", captureEffects)
  && fields(account, left, right, "result", "thrown") && field(account, left, right, "writes", writes) && field(account, left, right, "retention", retention)
  && field(account, left, right, "callbacks", callbacks) && fields(account, left, right, "suspends", "bindingDependent")
  && field(account, left, right, "concurrentWrites", writes) && field(account, left, right, "contentsOnReturn", writes)
  && field(account, left, right, "contentsOnUnwind", writes) && fields(account, left, right, "returns", "unwinds")
  && field(account, left, right, "initialization", initialization) && field(account, left, right, "completionCells", completions) && field(account, left, right, "backing", backing);

export function summaryEquals(left: Summary, right: Summary, account: DataflowAccount): DataflowResult<boolean> {
  const stop = chargeWork(account, 1);
  if (stop !== null) return stop;
  const value = summary(account, left, right);
  return accountFailure(account) ?? { kind: "complete", value };
}

export function initializationEquals(left: InitializationTable, right: InitializationTable, account: DataflowAccount): DataflowResult<boolean> {
  const stop = chargeWork(account, 1);
  if (stop !== null) return stop;
  const value = initialization(account, left, right);
  return accountFailure(account) ?? { kind: "complete", value };
}
