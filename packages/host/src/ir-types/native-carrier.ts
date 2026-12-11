import type { DefId, TyId } from "../ids/contract.js";
import type { LiteralCompatibilityReader, LiteralTypeValuesEqual, NativeAbsenceComparisonOf, NativeCarrierOf, NativeCoalescingResultOf, NativeLiteralTypeOf, NativeStringConcatenationOf, NativeStringUnionBaseOf, OptionalValueDomainOf,
  NativeCallableAbiFlow, NativeSignatureAbiFlow, VerifyDirectNativeSignature } from "./contract.js";
import type { CategoryEvidence, LiteralTypeValue, Signature, SignatureParameter, TypeBinding, TypeTable, TypeTerm } from "./data.js";
import { isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive } from "./native-facts.js";

function sameSignatureSite(left: Signature["owner"], right: Signature["owner"]): boolean {
  if (left === null || right === null || left.value.node !== right.value.node) return false;
  if (left.kind === "item") return right.kind === "item" && left.value.owner === right.value.owner;
  return right.kind === "body" && left.value.body === right.value.body;
}

export const nativeCallableAbiFlow: NativeCallableAbiFlow = (table, from, to, relation, admit) => {
  const pick = admit(2);
  if (pick !== null) return pick;
  const source = table.terms[from];
  let target = table.terms[to];
  if (target?.kind === "optional" && relation === "present") {
    const payload = admit(1);
    if (payload !== null) return payload;
    target = table.terms[target.value];
  }
  if (source?.kind !== "callable" || target?.kind !== "callable" || source.calls.length !== 1 || target.calls.length !== 1
    || source.constructs.length !== 0 || target.constructs.length !== 0) return false;
  const read = admit(4);
  if (read !== null) return read;
  const original = source.calls[0];
  const selected = target.calls[0];
  if (original === undefined || selected === undefined) return false;
  return nativeSignatureAbiFlow(table, table.signatures[original], table.signatures[selected], admit);
};

export const nativeStringUnionBaseOf: NativeStringUnionBaseOf = (term, member, typeOf, admit) => {
  if (term.kind !== "union" || term.members.length < 2) return null;
  return stringChoiceBase(term.members, member, typeOf, () => admit(2, 0), () => admit(1, 0), null);
};

function stringChoiceBase(members: readonly TyId[], member: TyId | null, typeOf: NativeLiteralTypeOf,
  beforeMember: () => boolean, beforeBase: () => boolean, firstBase: TyId | null): TyId | null | "resource-stop" {
  let base = firstBase;
  let found = member === null;
  for (let index = firstBase === null ? 0 : 1; index < members.length; ++index) {
    if (!beforeMember()) return "resource-stop";
    const alternative = members[index];
    const literal = alternative === undefined ? undefined : typeOf(alternative);
    if (literal === null) return "resource-stop";
    if (literal?.kind !== "literal" || literal.value.kind !== "string" || base !== null && literal.base !== base) return null;
    found ||= alternative === member;
    base = literal.base;
  }
  if (!found || base === null) return null;
  if (!beforeBase()) return "resource-stop";
  const storage = typeOf(base);
  return storage === null ? "resource-stop" : storage?.kind === "string" ? base : null;
}

function nativeSlotFlow<Stop extends object>(table: TypeTable, offered: TyId, accepted: TyId,
  admit: (work: number) => Stop | null): boolean | Stop {
  if (offered === accepted) return true;
  let stop: Stop | null = null;
  const base = readLiteralBase(table, offered, type => {
    stop = admit(1);
    return stop === null ? table.terms[type] : null;
  }, null);
  if (stop !== null) return stop;
  if (base.kind !== "type") return false;
  if (base.term.kind === "union") {
    const selected = nativeStringUnionBaseOf(base.term, null, type => table.terms[type], work => (stop = admit(work)) === null);
    return stop ?? (selected === accepted);
  }
  return base.type === accepted && (base.term.kind === "primitive" || base.term.kind === "string");
}

export const nativeSignatureAbiFlow: NativeSignatureAbiFlow = (table, left, right, admit) => {
  if (left?.kind !== "call" || right?.kind !== "call" || left.receiver !== null || right.receiver !== null
    || left.typeParameters.length !== 0 || right.typeParameters.length !== 0 || left.composition !== null || right.composition !== null
    || left.parameters.length !== right.parameters.length) return false;
  const result = nativeSlotFlow(table, left.result, right.result, admit);
  if (result !== true) return result;
  for (let position = 0; position < left.parameters.length; ++position) {
    const row = admit(2);
    if (row !== null) return row;
    const from = left.parameters[position], to = right.parameters[position];
    if (from?.kind !== "required" || to?.kind !== "required" || from.passing !== "by-value" || to.passing !== "by-value"
      || from.initializer !== null || to.initializer !== null || from.acceptsOmission || to.acceptsOmission) return false;
    const accepted = nativeSlotFlow(table, to.type, from.type, admit);
    if (accepted !== true) return accepted;
  }
  return true;
};

function sameFormal(left: SignatureParameter, right: SignatureParameter): boolean {
  return left.declaration === right.declaration && left.kind === right.kind && left.passing === right.passing
    && left.acceptsOmission === right.acceptsOmission && left.initializer === right.initializer;
}

function siteWidth(site: Signature["owner"]): number {
  return site === null ? 0 : site.kind === "item" ? site.value.owner.length : site.value.body.length;
}

function checkedBindingCarrier<Stop extends object>(table: TypeTable, erased: TyId, native: TyId,
  admit: (work: number, entries: number) => Stop | null): boolean | Stop {
  let checker = erased;
  let selected = native;
  for (let depth = 0; checker !== selected; depth += 1) {
    const read = admit(2, 0);
    if (read !== null) return read;
    const from = table.terms[checker], to = table.terms[selected];
    if (from?.kind !== "fixed-array" || to?.kind !== "fixed-array")
      return from?.kind === "primitive" && from.primitive === "float64"
        && to?.kind === "primitive" && isNativeIntegerPrimitive(to.primitive);
    if (depth >= table.terms.length) return false;
    const bounds = admit(6, 0);
    if (bounds !== null) return bounds;
    const original = from.extent, actual = to.extent;
    if (original.runtimeBase !== actual.runtimeBase) return false;
    const left = original.length, right = actual.length;
    if (left < 0n || right < 0n) return false;
    for (let width = 8; ; width = Math.min(Number.MAX_SAFE_INTEGER, width * 2)) {
      const first = admit(width, 0);
      if (first !== null) return first;
      const leftFits = BigInt.asUintN(width, left) === left;
      const second = admit(width, 0);
      if (second !== null) return second;
      const rightFits = BigInt.asUintN(width, right) === right;
      if (leftFits !== rightFits) return false;
      if (leftFits) {
        if (left !== right) return false;
        break;
      }
    }
    const elements = admit(2, 0);
    if (elements !== null) return elements;
    checker = from.element;
    selected = to.element;
  }
  return true;
}

function booleanPairBase(payload: TypeTerm | undefined, expected: TyId | null,
  memberOf: (members: readonly TyId[], position: number) => TypeTerm | null | undefined): TyId | null | undefined {
  if (payload?.kind !== "union" || payload.members.length !== 2) return undefined;
  const left = memberOf(payload.members, 0);
  if (left === null) return null;
  if (left?.kind !== "literal" || left.value.kind !== "boolean" || expected !== null && left.base !== expected) return undefined;
  const right = memberOf(payload.members, 1);
  if (right === null) return null;
  return right?.kind === "literal" && right.value.kind === "boolean" && right.base === left.base
    && right.value.value !== left.value.value ? left.base : undefined;
}

export const verifyDirectNativeSignature: VerifyDirectNativeSignature = (table, original, checked, selected, scope, bindings, admit) => {
  const setup = admit(1, 0);
  if (setup !== null) return setup;
  if (original.declaration === null || original.declaration !== checked.declaration || original.declaration !== selected.declaration
    || !sameSignatureSite(original.owner, checked.owner) || !sameSignatureSite(original.owner, selected.owner)
    || original.kind !== checked.kind || original.kind !== selected.kind || original.receiver !== null || checked.receiver !== null || selected.receiver !== null
    || original.composition !== null || checked.composition !== null || selected.composition !== null
    || checked.parameters.length !== original.parameters.length || selected.parameters.length !== original.parameters.length
    || checked.typeParameters.length !== 0 || selected.typeParameters.length !== 0
    || scope.methodParameters.length !== original.typeParameters.length || bindings.methodBindings.length !== scope.methodParameters.length
    || bindings.classBindings.length !== scope.classParameters.length || bindings.capturedBindings.length !== scope.capturedParameters.length
    || bindings.selfBindings.length !== scope.selfOwners.length) return false;
  const reserve = admit(1, 1);
  if (reserve !== null) return reserve;
  const actual = new Map<DefId, TyId | null>();
  const collect = (parameters: readonly DefId[], values: readonly TypeBinding[], method: boolean) => {
    for (let position = 0; position < values.length; position += 1) {
      const row = admit(1, 0);
      if (row !== null) return row;
      const binder = parameters[position];
      const binding = values[position];
      if (binder === undefined || binding?.parameter !== binder
        || method && (binding.kind !== "bound" || original.typeParameters[position]?.declaration !== binder)) return false;
      const retain = admit(1 + binder.length, 1);
      if (retain !== null) return retain;
      if (actual.has(binder)) return false;
      actual.set(binder, binding.kind === "bound" ? binding.type : null);
    }
    return true;
  };
  const classes = collect(scope.classParameters, bindings.classBindings, false);
  if (classes !== true) return classes;
  const methods = collect(scope.methodParameters, bindings.methodBindings, true);
  if (methods !== true) return methods;
  const captures = collect(scope.capturedParameters, bindings.capturedBindings, false);
  if (captures !== true) return captures;
  let self: Map<DefId, TyId | null> | null = null;
  if (bindings.selfBindings.length !== 0) {
    const ready = admit(1, 1);
    if (ready !== null) return ready;
    self = new Map();
    for (let position = 0; position < bindings.selfBindings.length; position += 1) {
      const row = admit(1, 0);
      if (row !== null) return row;
      const owner = scope.selfOwners[position];
      const binding = bindings.selfBindings[position];
      if (owner === undefined || binding?.owner !== owner) return false;
      const retain = admit(1 + owner.length, 1);
      if (retain !== null) return retain;
      if (self.has(owner)) return false;
      self.set(owner, binding.kind === "bound" ? binding.type : null);
    }
  }
  const slot = (authored: TyId, erased: TyId, native: TyId,
    role: "formal" | "optional" | "rest" | "operand" | "optional-operand"): boolean | NonNullable<ReturnType<typeof admit>> => {
    const read = admit(1, 0);
    if (read !== null) return read;
    const term = table.terms[authored];
    if (term === undefined) return false;
    if (role === "optional" && term.kind === "optional" && (authored !== native || erased !== native)) {
      const checker = admit(1, 0);
      if (checker !== null) return checker;
      const checkedOptional = table.terms[erased];
      if (checkedOptional?.kind !== "optional") return false;
      const selection = admit(1, 0);
      if (selection !== null) return selection;
      const nativeOptional = table.terms[native];
      if (nativeOptional?.kind !== "optional") return false;
      const operands = admit(3, 0);
      return operands ?? slot(term.value, checkedOptional.value, nativeOptional.value, "optional-operand");
    }
    if (role === "rest" && term.kind === "array" && (authored !== native || erased !== native)) {
      const pair = admit(2, 0);
      if (pair !== null) return pair;
      const checkedArray = table.terms[erased];
      const nativeArray = table.terms[native];
      if (checkedArray?.kind !== "array" || nativeArray?.kind !== "array"
        || checkedArray.readonly !== term.readonly || nativeArray.readonly !== term.readonly) return false;
      const elements = admit(3, 0);
      return elements ?? slot(term.element, checkedArray.element, nativeArray.element, "operand");
    }
    if (role === "formal" && term.kind === "callable" && (authored !== native || erased !== native)) {
      const pair = admit(2, 0);
      if (pair !== null) return pair;
      const checkedCallable = table.terms[erased], nativeCallable = table.terms[native];
      if (checkedCallable?.kind !== "callable" || nativeCallable?.kind !== "callable"
        || term.calls.length !== 1 || checkedCallable.calls.length !== 1 || nativeCallable.calls.length !== 1
        || term.constructs.length !== 0 || checkedCallable.constructs.length !== 0 || nativeCallable.constructs.length !== 0)
        return false;
      const rows = admit(6, 0);
      if (rows !== null) return rows;
      const templateId = term.calls[0], checkedId = checkedCallable.calls[0], nativeId = nativeCallable.calls[0];
      if (templateId === undefined || checkedId === undefined || nativeId === undefined) return false;
      const template = table.signatures[templateId], checkedCall = table.signatures[checkedId], nativeCall = table.signatures[nativeId];
      if (template?.kind !== "call" || checkedCall?.kind !== "call" || nativeCall?.kind !== "call"
        || template.receiver !== null || checkedCall.receiver !== null || nativeCall.receiver !== null
        || template.composition !== null || checkedCall.composition !== null || nativeCall.composition !== null
        || template.typeParameters.length !== 0 || checkedCall.typeParameters.length !== 0 || nativeCall.typeParameters.length !== 0
        || template.parameters.length !== checkedCall.parameters.length || template.parameters.length !== nativeCall.parameters.length
        || template.declaration === null || checkedCall.declaration === null || nativeCall.declaration === null) return false;
      const origins = admit(template.declaration.length * 2 + checkedCall.declaration.length + nativeCall.declaration.length
        + siteWidth(template.owner) * 2 + siteWidth(checkedCall.owner) + siteWidth(nativeCall.owner), 0);
      if (origins !== null) return origins;
      if (template.declaration !== checkedCall.declaration || template.declaration !== nativeCall.declaration
        || !sameSignatureSite(template.owner, checkedCall.owner) || !sameSignatureSite(template.owner, nativeCall.owner)) return false;
      for (let position = 0; position < template.parameters.length; ++position) {
        const read = admit(3, 0);
        if (read !== null) return read;
        const source = template.parameters[position], checker = checkedCall.parameters[position], selected = nativeCall.parameters[position];
        if (source?.kind !== "required" || source.passing !== "by-value" || source.acceptsOmission || source.initializer !== null
          || source.declaration === null || checker?.declaration == null || selected?.declaration == null) return false;
        const identities = admit(source.declaration.length * 2 + checker.declaration.length + selected.declaration.length, 0);
        if (identities !== null) return identities;
        if (!sameFormal(source, checker) || !sameFormal(source, selected)) return false;
        const agreement = slot(source.type, checker.type, selected.type, "operand");
        if (agreement !== true) return agreement;
      }
      const result = admit(3, 0);
      return result ?? slot(template.result, checkedCall.result, nativeCall.result, "operand");
    }
    if (role !== "operand" && role !== "optional-operand" && term.kind === "declared" && (authored !== native || erased !== native)) {
      const pair = admit(2, 0);
      if (pair !== null) return pair;
      const checkedApplication = table.terms[erased];
      const nativeApplication = table.terms[native];
      if (term.facet !== "instance" || term.extent !== null
        || checkedApplication?.kind !== "declared" || checkedApplication.facet !== term.facet || checkedApplication.extent !== null
        || nativeApplication?.kind !== "declared" || nativeApplication.facet !== term.facet || nativeApplication.extent !== null)
        return false;
      const identities = admit(term.definition.length * 2 + checkedApplication.definition.length + nativeApplication.definition.length, 0);
      if (identities !== null) return identities;
      if (term.definition !== checkedApplication.definition || term.definition !== nativeApplication.definition
        || checkedApplication.arguments.length !== term.arguments.length || nativeApplication.arguments.length !== term.arguments.length)
        return false;
      for (let position = 0; position < term.arguments.length; position += 1) {
        const reached = admit(3, 0);
        if (reached !== null) return reached;
        const source = term.arguments[position];
        const checker = checkedApplication.arguments[position];
        const selected = nativeApplication.arguments[position];
        if (source === undefined || checker === undefined || selected === undefined) return false;
        const agreement = slot(source, checker, selected, "operand");
        if (agreement !== true) return agreement;
      }
      return true;
    }
    if (role === "optional-operand" && term.kind !== "param") return false;
    let expected: TyId | undefined = authored;
    if (term.kind === "param" || term.kind === "self") {
      const operand = term.kind === "param" ? term.parameter : term.owner;
      const key = admit(operand.length, 0);
      if (key !== null) return key;
      const binding = term.kind === "param" ? actual.get(operand) : self?.get(operand);
      expected = binding === null ? authored : binding;
    }
    if (expected !== native) return false;
    if (erased === native) return true;
    if (role === "optional-operand") {
      const checker = admit(1, 0);
      if (checker !== null) return checker;
      let stop: ReturnType<typeof admit> = null;
      const base = booleanPairBase(table.terms[erased], native, (members, position) => {
        stop = admit(1, 0);
        if (stop !== null) return null;
        const member = members[position];
        if (member === undefined) return undefined;
        stop = admit(1, 0);
        return stop === null ? table.terms[member] : null;
      });
      if (stop !== null) return stop;
      if (base == null) return false;
      const selection = admit(1, 0);
      if (selection !== null) return selection;
      const selectedType = table.terms[base];
      return selectedType?.kind === "primitive" && selectedType.primitive === "bool";
    }
    return checkedBindingCarrier(table, erased, native, admit);
  };
  for (let position = 0; position < original.parameters.length; position += 1) {
    const step = admit(3, 0);
    if (step !== null) return step;
    const source = original.parameters[position];
    const erased = checked.parameters[position];
    const native = selected.parameters[position];
    if (source === undefined || erased === undefined || native === undefined || !sameFormal(source, erased) || !sameFormal(source, native))
      return false;
    const role = source.kind === "optional" && source.acceptsOmission && source.initializer === null ? "optional"
      : source.kind === "rest" && source.passing === "by-value" && position === original.parameters.length - 1 ? "rest" : "formal";
    const agreement = slot(source.type, erased.type, native.type, role);
    if (agreement !== true) return agreement;
  }
  const result = admit(3, 0);
  return result ?? slot(original.result, checked.result, selected.result, "formal");
};

type BaseResult =
  | { readonly kind: "type"; readonly type: TyId; readonly term: Exclude<TypeTerm, { readonly kind: "literal" }> }
  | { readonly kind: "malformed-type"; readonly type: TyId; readonly reason: "domain" | "row" }
  | { readonly kind: "resource-stop" };
type LiteralCheck = { readonly value: LiteralTypeValue; readonly admit: LiteralCompatibilityReader["admit"] };

export const literalTypeValuesEqual: LiteralTypeValuesEqual = (left, right) => {
  switch (left.kind) {
    case "absence": return right.kind === "absence";
    case "boolean": return right.kind === "boolean" && left.value === right.value;
    case "string": return right.kind === "string" && left.value === right.value;
    case "unique-symbol": return right.kind === "unique-symbol" && left.declaration === right.declaration;
    case "bigint": return right.kind === "bigint" && left.value === right.value;
    case "number": return right.kind === "number" && left.value.numerator === right.value.numerator
      && left.value.denominator === right.value.denominator && left.value.negativeZero === right.value.negativeZero;
  }
};

export function readLiteralBase(table: TypeTable, type: TyId, typeOf: LiteralCompatibilityReader["typeOf"], check: null): BaseResult;
export function readLiteralBase(table: TypeTable, type: TyId, typeOf: LiteralCompatibilityReader["typeOf"], check: LiteralCheck): BaseResult | { readonly kind: "incompatible" };
export function readLiteralBase(table: TypeTable, type: TyId, typeOf: LiteralCompatibilityReader["typeOf"],
  check: LiteralCheck | null): BaseResult | { readonly kind: "incompatible" } {
  let selected = type;
  let remaining = table.terms.length;
  for (;;) {
    if (!Number.isSafeInteger(selected) || selected < 0 || Object.is(selected, -0) || selected >= table.terms.length)
      return { kind: "malformed-type", type: selected, reason: "domain" };
    if (remaining === 0) throw new TypeError("A native carrier literal-base relation must be acyclic");
    const term = typeOf(selected);
    if (term === null) return { kind: "resource-stop" };
    if (term === undefined) return { kind: "malformed-type", type: selected, reason: "row" };
    remaining -= 1;
    if (term.kind !== "literal") return { kind: "type", type: selected, term };
    if (check !== null) {
      const actual = check.value;
      const expected = term.value;
      const work = actual.kind === "string" ? actual.value.length : actual.kind === "unique-symbol" ? actual.declaration.length : 1;
      const other = expected.kind === "string" ? expected.value.length : expected.kind === "unique-symbol" ? expected.declaration.length : 1;
      if (!check.admit(1 + work + other, 0)) return { kind: "resource-stop" };
      if (!literalTypeValuesEqual(actual, expected)) return { kind: "incompatible" };
    }
    selected = term.base;
  }
}

export const nativeCarrierOf: NativeCarrierOf = (table, type, typeOf) => {
  const result = readLiteralBase(table, type, typeOf, null);
  switch (result.kind) {
    case "type": return result.term.kind === "primitive"
      ? { kind: "primitive", type: result.type, primitive: result.term.primitive }
      : { kind: "needs-selected-association", type: result.type };
    case "resource-stop": return result;
    case "malformed-type": throw new TypeError(result.reason === "domain"
      ? "A native carrier requires its actual ready type domain" : "A native carrier requires a complete ready type row");
  }
};

export const nativeStringConcatenationOf: NativeStringConcatenationOf = (table, operands, typeOf, admit) => {
  if (operands.length !== 2) return "unavailable";
  const operandCarrier = (type: TyId | undefined) => {
    if (type === undefined || !Number.isSafeInteger(type) || type < 0 || Object.is(type, -0) || type >= table.terms.length) return "unavailable";
    const term = typeOf(type);
    if (term === null) return "resource-stop";
    if (term?.kind === "string") return type;
    if (term?.kind === "primitive") return "scalar";
    if (term?.kind !== "literal") return "unavailable";
    const value = term.value;
    const base = readLiteralBase(table, term.base, typeOf, { value, admit });
    if (base.kind !== "type") return base.kind === "resource-stop" ? "resource-stop" : "unavailable";
    if (value.kind === "string") return base.term.kind === "string" ? base.type : "unavailable";
    return base.term.kind === "primitive" ? "scalar" : "unavailable";
  };
  if (!admit(1, 0)) return "resource-stop";
  const first = operands[0];
  const result = operandCarrier(first);
  if (result === "resource-stop" || result === "unavailable") return result;
  if (!admit(1, 0)) return "resource-stop";
  const second = operands[1];
  const right = second === first ? result : operandCarrier(second);
  if (right === "resource-stop" || right === "unavailable") return right;
  if (result === "scalar" || right === "scalar") return result === right ? "unavailable" : "mixed-native-scalar";
  return right === result ? result : "unavailable";
};

const booleanOrAbsence: CategoryEvidence = { kind: "choice",
  alternatives: [{ kind: "known", category: "boolean" }, { kind: "known", category: "absence" }] };
const numberOrAbsence: CategoryEvidence = { kind: "choice",
  alternatives: [{ kind: "known", category: "number" }, { kind: "known", category: "absence" }] };
const stringOrAbsence: CategoryEvidence = { kind: "choice",
  alternatives: [{ kind: "known", category: "string" }, { kind: "known", category: "absence" }] };
const callableOrAbsence: CategoryEvidence = { kind: "choice",
  alternatives: [{ kind: "known", category: "callable" }, { kind: "known", category: "absence" }] };

export const optionalValueDomainOf: OptionalValueDomainOf = (term, typeOf, admit) => {
  if (term.kind !== "optional") return { kind: "not-optional-value" };
  const payload = typeOf(term.value);
  if (payload === null) return { kind: "resource-stop" };
  if (payload.kind === "pointer")
    return { kind: "optional-value", payload: "pointer", present: term.value, category: { kind: "dynamic" } };
  if (payload.kind === "string")
    return { kind: "optional-value", payload: "string", present: term.value, storage: term.value, category: stringOrAbsence };
  if (payload.kind === "literal" && payload.value.kind === "string") {
    const base = typeOf(payload.base);
    if (base === null) return { kind: "resource-stop" };
    if (base.kind === "string")
      return { kind: "optional-value", payload: "string", present: term.value, storage: payload.base, category: stringOrAbsence };
  }
  if (payload.kind === "callable")
    return { kind: "optional-value", payload: "callable", present: term.value, category: callableOrAbsence };
  if (payload.kind === "primitive" && payload.primitive === "bool")
    return { kind: "optional-value", payload: "boolean", present: term.value, category: booleanOrAbsence };
  if (payload.kind === "primitive" && (payload.primitive === "float64" || isNativeIntegerPrimitive(payload.primitive)))
    return { kind: "optional-value", payload: payload.primitive, present: term.value, category: numberOrAbsence };
  if (payload.kind !== "union" || payload.members.length < 2) return { kind: "not-optional-value" };
  if (!admit(1, 0)) return { kind: "resource-stop" };
  const first = payload.members[0];
  if (first === undefined) return { kind: "not-optional-value" };
  const leading = typeOf(first);
  if (leading === null) return { kind: "resource-stop" };
  if (leading.kind === "literal" && leading.value.kind === "string") {
    const storage = stringChoiceBase(payload.members, null, typeOf, () => admit(1, 0), () => admit(1, 0), leading.base);
    if (storage === "resource-stop") return { kind: "resource-stop" };
    if (storage !== null) return { kind: "optional-value", payload: "string", present: term.value, storage, category: stringOrAbsence };
    return { kind: "not-optional-value" };
  }
  const present = booleanPairBase(payload, null, (members, position) => {
    if (position === 0) return leading;
    if (!admit(1, 0)) return null;
    const member = members[position];
    return member === undefined ? undefined : typeOf(member);
  });
  if (present === null) return { kind: "resource-stop" };
  if (present === undefined) return { kind: "not-optional-value" };
  const base = typeOf(present);
  if (base === null) return { kind: "resource-stop" };
  return base.kind === "primitive" && base.primitive === "bool"
    ? { kind: "optional-value", payload: "boolean", present, category: booleanOrAbsence }
    : { kind: "not-optional-value" };
};

export const nativeCoalescingResultOf: NativeCoalescingResultOf = (left, right, typeOf, admit) => {
  const selected = typeOf(left);
  if (selected === null) return { kind: "resource-stop" };
  if (selected?.kind === "intrinsic" && selected.intrinsic === "absence" || selected?.kind === "literal" && selected.value.kind === "absence")
    return { kind: "selected", result: right, disposition: "right" };
  if (selected?.kind === "literal" && selected.value.kind !== "string" || selected?.kind === "primitive"
    && (selected.primitive === "bool" || isNativeBinaryFloatPrimitive(selected.primitive) || isNativeIntegerPrimitive(selected.primitive)))
    return { kind: "selected", result: left, disposition: "left" };
  let present = left;
  let textStorage: TyId | null = null;
  let literal: "string" | "boolean" | null = "string";
  const leftLiteral = selected?.kind === "literal";
  if (leftLiteral) {
    present = selected.base;
    const base = typeOf(present);
    if (base === null) return { kind: "resource-stop" };
    if (base?.kind !== "string") return { kind: "unavailable" };
  } else if (selected?.kind !== "string") {
    if (selected?.kind !== "optional") return { kind: "unavailable" };
    let missing = false;
    const domain = optionalValueDomainOf(selected, type => {
      const term = typeOf(type);
      if (term === undefined) missing = true;
      return term ?? null;
    }, admit);
    if (domain.kind === "resource-stop") return { kind: missing ? "unavailable" : "resource-stop" };
    if (domain.kind !== "optional-value") return { kind: "unavailable" };
    present = domain.present;
    if (domain.payload === "string") textStorage = domain.storage;
    literal = domain.payload === "string" || domain.payload === "boolean" ? domain.payload : null;
  }
  if (right === left) return { kind: "selected", result: right, disposition: "dynamic" };
  if (right === present) return leftLiteral ? { kind: "literal-fit", result: present, disposition: "dynamic", inputs: "left" }
    : { kind: "selected", result: right, disposition: "dynamic" };
  if (right === textStorage) return { kind: "selected", result: right, disposition: "dynamic" };
  if (literal === null) return { kind: "unavailable" };
  const fallback = typeOf(right);
  if (fallback === null) return { kind: "resource-stop" };
  const storage = textStorage ?? present;
  return fallback?.kind === "literal" && fallback.base === storage && fallback.value.kind === literal
    ? { kind: "literal-fit", result: storage, disposition: "dynamic", inputs: leftLiteral ? "both" : "right" } : { kind: "unavailable" };
};

export const nativeAbsenceComparisonOf: NativeAbsenceComparisonOf = (left, right, typeOf, qualifiedPresent, admit) => {
  if (left === undefined || right === undefined) return "unavailable";
  const leftIsAbsence = left.kind === "intrinsic" && left.intrinsic === "absence";
  const rightIsAbsence = right.kind === "intrinsic" && right.intrinsic === "absence";
  if (leftIsAbsence && rightIsAbsence) return "native-absence";
  if (!leftIsAbsence && !rightIsAbsence) return "unavailable";
  const optional = leftIsAbsence ? right : left;
  if (qualifiedPresent !== null && optional.kind === "optional" && optional.value === qualifiedPresent) return "native-absence";
  const domain = optionalValueDomainOf(optional, typeOf, admit);
  return domain.kind === "optional-value" ? "native-absence" : domain.kind === "resource-stop" ? "resource-stop" : "unavailable";
};
