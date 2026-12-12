import type { NodeRef, Origin, TyId } from "../ids/contract.js";
import type { Result } from "../diag/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import { visitCheckedChoice } from "../ir-hir/index.js";
import type { HirBinaryOperator, HirUnaryOperator } from "../ir-hir/contract.js";
import type { OperationDecision, OperationIdentity, OperatorQualification, RuleWork } from "../ir-infer/contract.js";
import type { CheckFailure, NativeIntegerOperation, NativeIntegerPrimitive, NativeOverflow, NativePrimitive, TypeEvidence, TypePublicationStop, TypeTerm } from "../ir-types/contract.js";
import { admitTypePublicationStep, internType, isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive,
  nativeAbsenceComparisonOf, nativeCarrierOf, nativeFloatingArithmeticOf, nativeFloatingOperandsOf, nativeMixedIntegerComparisonOf, nativeStringConcatenationOf, nativeStringUnionBaseOf, optionalValueDomainOf, readType, refuseTypeConstruction, viewTypes } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";
import { selectSumEquality } from "./sums.js";
import { at, callerDefect, notDecidedYet, termName } from "./frontier.js";

function floatingCandidate(term: TypeTerm | undefined): boolean {
  return term?.kind === "primitive" && isNativeBinaryFloatPrimitive(term.primitive)
    || term?.kind === "literal" && term.value.kind === "number";
}

type OperatorFailure = "lossy-floating-widening" | "mixed-native-scalar" | "runtime-category";

export function refuseOperator(reason: OperatorFailure, origin: () => Origin, work: RuleWork): Result<never> {
  const retained = admitTypePublicationStep(work.typeWork, 1, 8);
  if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin(), work.unit);
  const code = hostDiagnosticCode(reason === "runtime-category" ? "TSONIC_RUNTIME_CATEGORY"
    : reason === "mixed-native-scalar" ? "TSONIC_NATIVE_STRING_OPERANDS" : "TSONIC_LOSSY_NATIVE_FLOATING_OPERAND");
  return { kind: "refused", diagnostics: [{ code: { kind: "host", name: code, rendered: code }, severity: "error",
    site: { kind: "source", origin: origin() }, source: "rules", evidence: [], arguments: [], related: [], fix: null,
    message: reason === "runtime-category" ? "The operand of typeof has no selected native representation with a closed runtime category."
      : reason === "mixed-native-scalar" ? "Native string addition requires two string operands. Convert the non-string operand explicitly."
      : "The whole native integer domain does not fit the selected floating arithmetic operand." }] };
}

function typeQuery(deps: RulesDeps, operand: TypeEvidence, storage: TypeTerm, qualification: OperatorQualification | null, work: RuleWork):
  OperationDecision | TypePublicationStop | { readonly kind: "operator-refusal"; readonly reason: OperatorFailure } {
  const paid = admitTypePublicationStep(work.typeWork, 3);
  if (paid !== null) return paid;
  const term = storage.kind === "optional" ? readType(deps.types, storage.value) : storage;
  const bases = qualification?.kind === "numeric-category" ? qualification.bases : [];
  let stop: TypePublicationStop | null = null;
  const admit = (steps: number, records: number) => (stop ??= admitTypePublicationStep(work.typeWork, steps, records)) === null;
  const baseOf = (primitive: NativePrimitive) => {
    let base: "number" | "bigint" | null = null;
    for (let index = 0; index < bases.length; index += 1) {
      if (!admit(2, 0)) return null;
      const row = bases[index];
      if (row?.primitive !== primitive) continue;
      if (base !== null && base !== row.base) return null;
      base = row.base;
    }
    return base;
  };
  let numericBases: Extract<OperationIdentity, { readonly kind: "runtime-category"; readonly present: "union" }>["numericBases"] = bases;
  let present: Extract<OperationIdentity, { kind: "runtime-category" }>["present"] | null = null;
  if (term.kind === "string") present = "string";
  else if (term.kind === "callable") present = "function";
  else if (term.kind === "primitive") {
    if (term.primitive === "bool") present = "boolean";
    else if (isNativeIntegerPrimitive(term.primitive) || isNativeBinaryFloatPrimitive(term.primitive))
      present = bases.length === 1 ? bases[0]?.base ?? null : baseOf(term.primitive);
  } else if (term.kind === "literal") {
    const kind = term.value.kind;
    if (kind !== "unique-symbol") present = kind === "absence" ? "object" : kind;
  } else if (term.kind === "intrinsic") {
    if (term.intrinsic === "absence" || term.intrinsic === "void") present = "object";
    else if (term.intrinsic === "bigint") present = "bigint";
  } else if (term.kind === "array" || term.kind === "fixed-array" || term.kind === "tuple"
    || term.kind === "declared" && term.facet === "instance"
    || term.kind === "shape" && term.calls.length === 0 && term.constructs.length === 0) present = "object";
  else if (term.kind === "union") {
    if (storage.kind === "optional") {
      const domain = optionalValueDomainOf(storage, id => id === storage.value ? term
        : admit(1, 0) ? readType(deps.types, id) : null, admit);
      if (domain.kind === "optional-value" && (domain.payload === "boolean" || domain.payload === "string"))
        present = domain.payload;
    } else if (typeof nativeStringUnionBaseOf(term, null, id => readType(deps.types, id), admit) === "number") present = "string";
    if (stop !== null) return stop;
    if (present === null) {
      const category = visitCheckedChoice(term, bases, id => readType(deps.types, id), admit, (_member, arm, family) => {
        if (arm.kind === "primitive" && (family === "number" || family === "bigint") && bases.length === 1
          && bases[0]?.primitive !== arm.primitive) {
          if (!admit(1, 2)) return "resource-stop";
          numericBases = [{ primitive: arm.primitive, base: family }];
        }
        return "continue";
      });
      if (stop !== null) return stop;
      if (category === "primitive-sum" || category === "reference-sum") present = "union";
    }
  }
  if (stop !== null) return stop;
  if (present === null) return { kind: "operator-refusal", reason: "runtime-category" };
  const retained = admitTypePublicationStep(work.typeWork, 3, 4);
  if (retained !== null) return retained;
  const testAbsence = present === "string" || present === "function"
    || storage.kind === "optional" && (present === "boolean" || present === "number" || present === "bigint");
  const operation: OperationIdentity = present === "union"
    ? { kind: "runtime-category", present, numericBases }
    : { kind: "runtime-category", present, testAbsence };
  return { kind: "selected", operation, operands: [operand.type],
    result: internType(deps.types, { kind: "string" }), execution: { kind: "pure" } };
}

function forms(operator: HirUnaryOperator | HirBinaryOperator): { readonly unary: boolean; readonly binary: boolean } {
  switch (operator) {
    case "+": case "-": return { unary: true, binary: true };
    case "!": case "~": case "++": case "--": case "typeof": case "void": case "delete": return { unary: true, binary: false };
    case "*": case "/": case "%": case "**": case "&": case "|": case "^": case "<<": case ">>": case ">>>":
    case "<": case "<=": case ">": case ">=": case "==": case "!=": case "===": case "!==": case "in": case "instanceof":
      return { unary: false, binary: true };
  }
}

function requireOverflowLaw(deps: RulesDeps, carrier: NativePrimitive, family: NativeIntegerOperation,
  named: string, occurrence: NodeRef, origin: Origin | null): NativeOverflow {
  const overflow = deps.selectedNativeFacts.integerOverflow.find(row => row.carrier === carrier && row.operation === family);
  if (overflow === undefined) {
    const action = family === "add" ? "addition" : family === "subtract" ? "subtraction" : family === "multiply" ? "multiplication"
      : family === "negate" ? "negation" : family === "left-shift" ? "left-shift overflow" : family;
    return notDecidedYet(`the actual selected native ${action} law for ${named} at ${at(occurrence)}`, origin);
  }
  return overflow;
}

function arithmeticSelection(deps: RulesDeps, carrier: NativePrimitive, type: TyId, result: NativeIntegerPrimitive,
  failure: CheckFailure | null): Pick<OperationDecision, "result" | "execution"> {
  return { result: result === carrier ? type : internType(deps.types, { kind: "primitive", primitive: result }),
    execution: failure === null ? { kind: "pure" } : { kind: "invocation", writesStorage: false, failure } };
}

function overflowSelection(deps: RulesDeps, carrier: NativePrimitive, type: TyId, family: NativeIntegerOperation,
  named: string, occurrence: NodeRef, origin: Origin | null): Pick<OperationDecision, "result" | "execution"> {
  const overflow = requireOverflowLaw(deps, carrier, family, named, occurrence, origin);
  const result = overflow.result;
  if ((family === "increment" || family === "decrement") && result !== carrier)
    return notDecidedYet(`the selected write conversion for native ${family} over ${named} at ${at(occurrence)}`, origin);
  const law = overflow.law;
  return arithmeticSelection(deps, carrier, type, result, law === "wrap" ? null : law);
}

export function decideOperator(deps: RulesDeps, operator: HirUnaryOperator | HirBinaryOperator, operands: readonly TypeEvidence[],
  occurrence: NodeRef, origin: Origin | null, qualification: OperatorQualification | null,
  work: RuleWork): OperationDecision | TypePublicationStop | { readonly kind: "operator-refusal"; readonly reason: OperatorFailure } {
  const prior = admitTypePublicationStep(work.typeWork, 0);
  if (prior !== null) return prior;
  if (qualification?.kind === "class-test" && operator !== "instanceof")
    return callerDefect("only its authored class test can use a native class qualifier", origin);
  const terms = operands.map(operand => readType(deps.types, operand.type));
  const named = terms.map(termName).join(" and ");
  if (terms.some(term => term.kind === "open")) return callerDefect(`the operator ${operator} over ${named} at ${at(occurrence)}: an operand is an unsolved variable`, origin);
  const form = forms(operator);
  if (terms.length === 1 && form.unary) {
    const operand = operands[0];
    const term = terms[0];
    if (operator === "typeof" && operand !== undefined && term !== undefined) return typeQuery(deps, operand, term, qualification, work);
    if (operator === "void" && operand !== undefined && term !== undefined) {
      if (term.kind === "intrinsic" && term.intrinsic === "never")
        return notDecidedYet("a void operator without an actual operand value", origin);
      return { kind: "selected", operation: { kind: "discard" }, operands: [operand.type],
        result: internType(deps.types, { kind: "intrinsic", intrinsic: "absence" }), execution: { kind: "pure" } };
    }
    if (operand === undefined || operator !== "!" && operator !== "+" && operator !== "-" && operator !== "~" && operator !== "++" && operator !== "--")
      return notDecidedYet(`the unary operator ${operator} over ${named} at ${at(occurrence)}`, origin);
    const table = viewTypes(deps.types);
    const carrier = nativeCarrierOf(table, operand.type, type => table.terms[type]);
    if (carrier.kind !== "primitive")
      return notDecidedYet(`the unary operator ${operator} over ${named} at ${at(occurrence)}`, origin);
    if ((operator === "++" || operator === "--") && isNativeBinaryFloatPrimitive(carrier.primitive)) {
      const arithmetic = operator === "++" ? "+" : "-";
      const selected = nativeFloatingArithmeticOf(carrier.primitive, arithmetic, deps.selectedNativeFacts,
        units => admitTypePublicationStep(work.typeWork, units));
      if (selected.kind === "resource-stop") return selected.stop;
      if (selected.law === null)
        return notDecidedYet(`the actual selected floating arithmetic law for ${operator} over ${named} at ${at(occurrence)}`, origin);
      return { kind: "selected", operation: { kind: "floating-arithmetic", operator: arithmetic, carrier: carrier.primitive,
        widening: null, law: selected.law }, operands: [operand.type], result: carrier.type, execution: { kind: "pure" } };
    }
    const floatingUnary = isNativeBinaryFloatPrimitive(carrier.primitive) && (operator === "+" || operator === "-");
    if (floatingUnary) {
      if (!deps.selectedNativeFacts.floatingFormats.some(format => format.carrier === carrier.primitive))
        return notDecidedYet(`the actual selected native floating format for unary ${operator} over ${named} at ${at(occurrence)}`, origin);
    } else if (operator === "!" ? carrier.primitive !== "bool" : !isNativeIntegerPrimitive(carrier.primitive))
      return notDecidedYet(`the unary operator ${operator} over ${named} at ${at(occurrence)}`, origin);
    const overflow = operator === "++" ? "increment" : operator === "--" ? "decrement" : operator === "-" && !floatingUnary ? "negate" : null;
    const selection: Pick<OperationDecision, "result" | "execution"> = overflow !== null
      ? overflowSelection(deps, carrier.primitive, carrier.type, overflow, named, occurrence, origin)
      : { result: carrier.type, execution: { kind: "pure" } };
    return { kind: "selected", operation: { kind: "native-operator", operator, carrier: carrier.primitive },
      operands: [operand.type], ...selection };
  }
  const left = operands[0];
  const right = operands[1];
  const carrier = terms[0];
  if (terms.length !== 2 || !form.binary || left === undefined || right === undefined || carrier === undefined)
    return callerDefect(`the operator ${operator} with ${terms.length} operands at ${at(occurrence)}`, origin);
  if (operator === "instanceof") {
    if (qualification?.kind !== "class-test")
      return notDecidedYet(`the actual native class target of instanceof at ${at(occurrence)}`, origin);
    const { source } = qualification;
    const target = terms[1];
    if (left.component.kind !== "body" || left.component.value.body !== occurrence.body || left.component.value.node !== source.operand
      || right.component.kind !== "body" || right.component.value.body !== occurrence.body || right.component.value.node !== source.qualifier
      || target?.kind !== "declared" || target.facet !== "value" || target.definition !== source.target.owner)
      return callerDefect("a native class test requires its actual subject and class qualifier", origin);
    return { kind: "selected", operation: { kind: "class-test", target: source.target, qualifier: right.component.value },
      operands: [left.type], result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
  }
  const reference = qualification?.kind === "absence" ? qualification : null;
  const equality = operator === "==" || operator === "===" || operator === "!=" || operator === "!==";
  const presence = reference?.presence;
  if (reference !== null) {
    const operand = reference.operand === 0 ? left : right;
    if (!equality || reference.at.body !== occurrence.body || operand.type !== reference.presence.storage ||
      operand.component.kind !== "body" || operand.component.value.body !== reference.at.body || operand.component.value.node !== reference.at.node)
      return callerDefect("a reference absence comparison requires its actual checked operand", origin);
  }
  let absenceStop: TypePublicationStop | null = null;
  const absence = equality ? nativeAbsenceComparisonOf(carrier, terms[1], type => readType(deps.types, type), presence?.present ?? null,
    (steps, records) => (absenceStop ??= admitTypePublicationStep(work.typeWork, steps, records)) === null) : "unavailable";
  if (absenceStop !== null) return absenceStop;
  if (absence === "native-absence") {
    return { kind: "selected", operation: { kind: "absence-test", negated: operator === "!=" || operator === "!==" },
      operands: [left.type, right.type], result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
  }
  const nominal = qualification?.kind === "nominal-reference-equality" ? qualification : null;
  const rightTerm = terms[1];
  if (nominal !== null || equality && carrier.kind === "callable" && rightTerm?.kind === "callable") {
    const read = admitTypePublicationStep(work.typeWork);
    if (read !== null) return read;
    if (nominal !== null && (!equality || carrier !== nominal.left || rightTerm !== nominal.right
      || nominal.left.facet !== "instance" || nominal.right.facet !== "instance" || nominal.left.extent !== null || nominal.right.extent !== null))
      return callerDefect("a nominal reference comparison requires its actual declared instances", origin);
    const family = nominal === null ? "callable" : "nominal";
    const model = deps.selectedNativeFacts.nativeReferenceEquality;
    if (model !== family && model !== "callable-and-nominal")
      return notDecidedYet(`the selected native ${family} equality law at ${at(occurrence)}`, origin);
    return { kind: "selected", operation: { kind: "reference-identity", negated: operator === "!=" || operator === "!==" },
      operands: [left.type, right.type], result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
  }
  if (equality || operator === "<" || operator === ">" || operator === "<=" || operator === ">=") {
    const table = viewTypes(deps.types);
    let stopped: TypePublicationStop | null = null;
    const read = (type: TyId) => {
      if (type === left.type) return carrier;
      if (type === right.type) return terms[1];
      stopped = admitTypePublicationStep(work.typeWork, 1);
      return stopped === null ? table.terms[type] : null;
    };
    if (equality && (qualification?.kind === "sum-equality" || carrier.kind === "union" || rightTerm?.kind === "union")) {
      const selected = selectSumEquality(deps, left, right, operator === "!=" || operator === "!==", qualification, work);
      if (selected !== null) return selected;
    }
    if (equality && (carrier.kind === "optional" || rightTerm?.kind === "optional")) {
      const admit = (steps: number, records: number) => (stopped ??= admitTypePublicationStep(work.typeWork, steps, records)) === null;
      const present = (type: TyId, term: TypeTerm | undefined): TyId | null => {
        if (term?.kind === "union") {
          const storage = nativeStringUnionBaseOf(term, null, id => table.terms[id], admit);
          return typeof storage === "number" ? storage : null;
        }
        if (term?.kind !== "optional") return type;
        const domain = optionalValueDomainOf(term, id => read(id) ?? null, admit);
        return domain.kind !== "optional-value" || domain.payload === "pointer" || domain.payload === "callable" ? null
          : domain.payload === "string" ? domain.storage : domain.present;
      };
      const leftType = present(left.type, carrier);
      if (stopped !== null) return stopped;
      const rightType = present(right.type, rightTerm);
      if (stopped !== null) return stopped;
      if (leftType !== null && rightType !== null) {
        const first = nativeCarrierOf(table, leftType, read);
        if (stopped !== null) return stopped;
        const second = nativeCarrierOf(table, rightType, read);
        if (stopped !== null) return stopped;
        const scalars = first.kind === "primitive" && second.kind === "primitive" && first.type === second.type
          && (first.primitive === "bool" || isNativeIntegerPrimitive(first.primitive) || isNativeBinaryFloatPrimitive(first.primitive))
          ? first.primitive : first.kind === "needs-selected-association" && second.kind === "needs-selected-association"
            && table.terms[first.type]?.kind === "string" && table.terms[second.type]?.kind === "string" ? "string" : null;
        if (scalars !== null) {
          if (scalars !== "string" && isNativeBinaryFloatPrimitive(scalars)
            && !deps.selectedNativeFacts.floatingFormats.some(format => format.carrier === scalars))
            return notDecidedYet(`the actual selected native floating format for comparison over ${named} at ${at(occurrence)}`, origin);
          const retained = admitTypePublicationStep(work.typeWork, 1, 4);
          if (retained !== null) return retained;
          return { kind: "selected", operation: { kind: "optional-scalar-equality", carrier: scalars, negated: operator === "!=" || operator === "!==" },
            operands: [left.type, right.type], result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
        }
      }
      return notDecidedYet(`the common native optional equality carrier over ${named} at ${at(occurrence)}`, origin);
    }
    const leftCarrier = nativeCarrierOf(table, left.type, read);
    if (stopped !== null) return stopped;
    const rightCarrier = nativeCarrierOf(table, right.type, read);
    if (stopped !== null) return stopped;
    if (leftCarrier.kind === "primitive" && rightCarrier.kind === "primitive" && leftCarrier.type === rightCarrier.type) {
      const floating = isNativeBinaryFloatPrimitive(leftCarrier.primitive);
      if (floating && !deps.selectedNativeFacts.floatingFormats.some(format => format.carrier === leftCarrier.primitive))
        return notDecidedYet(`the actual selected native floating format for comparison over ${named} at ${at(occurrence)}`, origin);
      if (floating || isNativeIntegerPrimitive(leftCarrier.primitive))
        return { kind: "selected", operation: { kind: "native-operator", operator, carrier: leftCarrier.primitive },
          operands: [left.type, right.type], result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
    }
    const pair = nativeMixedIntegerComparisonOf(leftCarrier, rightCarrier, deps.selectedNativeFacts,
      amount => (stopped = admitTypePublicationStep(work.typeWork, amount)) === null);
    if (stopped !== null) return stopped;
    if (pair.kind === "selected") {
      const retain = admitTypePublicationStep(work.typeWork, 8, 4);
      if (retain !== null) return retain;
      return { kind: "selected", operation: { kind: "mixed-integer-comparison", operator, left: pair.left, right: pair.right },
        operands: [left.type, right.type], result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
    }
    const comparedStorage = (type: TyId) => {
      const term = table.terms[type];
      if (term?.kind !== "union") return type;
      const text = nativeStringUnionBaseOf(term, null, id => table.terms[id],
        steps => (stopped ??= admitTypePublicationStep(work.typeWork, steps)) === null);
      return typeof text === "number" ? text : type;
    };
    let common: TypeTerm | undefined;
    if (leftCarrier.kind === "needs-selected-association" && rightCarrier.kind === "needs-selected-association") {
      const first = comparedStorage(leftCarrier.type);
      if (stopped !== null) return stopped;
      const second = comparedStorage(rightCarrier.type);
      if (stopped !== null) return stopped;
      if (first === second) common = table.terms[first];
    }
    const comparison: OperationIdentity | null = equality && leftCarrier.kind === "primitive" && leftCarrier.primitive === "bool"
      && rightCarrier.kind === "primitive" && rightCarrier.primitive === "bool" ? { kind: "boolean-operator", operator }
      : common?.kind === "string" ? { kind: "string-operator", operator }
      : common?.kind === "intrinsic" && common.intrinsic === "bigint" ? { kind: "bigint-operator", operator } : null;
    if (comparison !== null)
      return { kind: "selected", operation: comparison, operands: [left.type, right.type],
        result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
  }
  const neighbor = terms[1];
  if (operator === "+" && (carrier.kind === "string" || carrier.kind === "literal" && carrier.value.kind === "string"
    || neighbor?.kind === "string" || neighbor?.kind === "literal" && neighbor.value.kind === "string")) {
    const table = viewTypes(deps.types);
    const retained = admitTypePublicationStep(work.typeWork, 1, 1);
    if (retained !== null) return retained;
    const types = [left.type, right.type];
    let stopped: TypePublicationStop | null = null;
    const admit = (workUnits: number, entries: number) => (stopped ??= admitTypePublicationStep(work.typeWork, workUnits, entries)) === null;
    const result = nativeStringConcatenationOf(table, types, type => type === left.type ? carrier : type === right.type ? neighbor
      : admit(1, 0) ? table.terms[type] : null, admit);
    if (stopped !== null) return stopped;
    if (result === "mixed-native-scalar") return { kind: "operator-refusal", reason: result };
    if (typeof result === "number") {
      const decision = admitTypePublicationStep(work.typeWork, 1, 3);
      if (decision !== null) return decision;
      return { kind: "selected", operation: { kind: "string-operator", operator }, operands: types, result,
        execution: { kind: "invocation", writesStorage: false, failure: deps.selectedNativeFacts.allocationFailure === "abort" ? "abort" : "unwind" } };
    }
  }
  if ((operator === "+" || operator === "-" || operator === "*" || operator === "/" || operator === "%")
    && (floatingCandidate(carrier) || floatingCandidate(neighbor))) {
    const table = viewTypes(deps.types);
    let stopped: TypePublicationStop | null = null;
    const read = (type: TyId) => {
      stopped ??= admitTypePublicationStep(work.typeWork, 1);
      return stopped === null ? table.terms[type] : null;
    };
    const selectedLeft = nativeCarrierOf(table, left.type, read);
    if (stopped !== null) return stopped;
    if (selectedLeft.kind === "primitive" && isNativeBinaryFloatPrimitive(selectedLeft.primitive) || floatingCandidate(neighbor)) {
      const selectedRight = nativeCarrierOf(table, right.type, read);
      if (stopped !== null) return stopped;
      const selected = nativeFloatingOperandsOf(selectedLeft, selectedRight, operator, deps.selectedNativeFacts, workUnits =>
        admitTypePublicationStep(work.typeWork, workUnits));
      if (selected.kind === "resource-stop") return selected.stop;
      if (selected.kind === "complete") {
        return { kind: "selected", operation: { kind: "floating-arithmetic", operator, carrier: selected.carrier, widening: selected.widening, law: selected.law },
          operands: [left.type, right.type], result: selected.type, execution: { kind: "pure" } };
      }
      if (selected.reason === "law")
        return notDecidedYet(`the actual selected floating arithmetic law for ${operator} over ${named} at ${at(occurrence)}`, origin);
      if (selected.reason === "width")
        return notDecidedYet(`the actual selected native integer width for ${operator} over ${named} at ${at(occurrence)}`, origin);
      if (selected.reason === "lossy") return { kind: "operator-refusal", reason: "lossy-floating-widening" };
      if (selected.reason !== "not-floating")
        return notDecidedYet(`the selected native floating operand association for ${operator} over ${named} at ${at(occurrence)}`, origin);
    }
  }
  const bitwise = operator === "&" || operator === "|" || operator === "^";
  const shift = operator === "<<" || operator === ">>" || operator === ">>>";
  if (operator !== "+" && operator !== "-" && operator !== "*" && operator !== "/" && operator !== "%" && !shift && !bitwise
    || carrier.kind !== "primitive" || left.type !== right.type)
    return notDecidedYet(`the binary operator ${operator} over ${named} at ${at(occurrence)}`, origin);
  if (operator === "/" || operator === "%" || shift || bitwise) {
    if (!isNativeIntegerPrimitive(carrier.primitive))
      return notDecidedYet(`the binary operator ${operator} over ${named} at ${at(occurrence)}`, origin);
    if (bitwise)
      return { kind: "selected", operation: { kind: "native-operator", operator, carrier: carrier.primitive },
        operands: [left.type, right.type], result: left.type, execution: { kind: "pure" } };
    if (shift) {
      const table = admitTypePublicationStep(work.typeWork);
      if (table !== null) return table;
      const rows = deps.selectedNativeFacts.invalidShiftCount;
      for (let position = 0; position < rows.length; position += 1) {
        const read = admitTypePublicationStep(work.typeWork, 2);
        if (read !== null) return read;
        const row = rows[position];
        if (row === undefined) return callerDefect("the selected native shift-count laws must be dense", origin);
        if (row.carrier !== carrier.primitive) continue;
        const retained = admitTypePublicationStep(work.typeWork, 3, 4);
        if (retained !== null) return retained;
        const count = row.law;
        const countFailure = count.kind === "fail" ? count.failure : null;
        if (operator !== "<<") return { kind: "selected", operation: { kind: "integer-shift", operator, carrier: carrier.primitive, count },
          operands: [left.type, right.type], ...arithmeticSelection(deps, carrier.primitive, left.type, carrier.primitive, countFailure) };
        const overflow = requireOverflowLaw(deps, carrier.primitive, "left-shift", named, occurrence, origin);
        const overflowFailure = overflow.law === "wrap" ? null : overflow.law;
        if (countFailure !== null && overflowFailure !== null && overflowFailure !== countFailure)
          return notDecidedYet("distinct native shift-count and left-shift overflow continuations", origin);
        return { kind: "selected", operation: { kind: "integer-shift", operator, carrier: carrier.primitive, count, overflow: overflow.law },
          operands: [left.type, right.type], ...arithmeticSelection(deps, carrier.primitive, left.type, overflow.result, countFailure ?? overflowFailure) };
      }
      return notDecidedYet(`the actual selected native shift-count law for ${named} at ${at(occurrence)}`, origin);
    }
    const tableAdmission = admitTypePublicationStep(work.typeWork);
    if (tableAdmission !== null) return tableAdmission;
    const laws = deps.selectedNativeFacts.integerDivision;
    for (let position = 0; position < laws.length; position += 1) {
      const candidate = admitTypePublicationStep(work.typeWork, 2);
      if (candidate !== null) return candidate;
      const law = laws[position];
      if (law === undefined) return callerDefect("the selected integer division laws must be dense", origin);
      if (law.operator !== operator) continue;
      const compare = admitTypePublicationStep(work.typeWork);
      if (compare !== null) return compare;
      if (law.carrier !== carrier.primitive) continue;
      const decision = admitTypePublicationStep(work.typeWork, 2, 4);
      if (decision !== null) return decision;
      const zero = law.zero;
      const overflow = law.signedOverflow;
      if ((overflow === "unwind" || overflow === "abort") && overflow !== zero)
        return notDecidedYet("distinct native zero-divisor and signed integer overflow continuations", origin);
      return { kind: "selected", operation: { kind: "integer-division", law }, operands: [left.type, right.type],
        result: left.type, execution: { kind: "invocation", writesStorage: false, failure: zero } };
    }
    return notDecidedYet(`the actual selected native integer ${operator === "/" ? "quotient" : "remainder"} law for ${named} at ${at(occurrence)}`, origin);
  }
  const selection = overflowSelection(deps, carrier.primitive, left.type, operator === "+" ? "add" : operator === "-" ? "subtract" : "multiply",
    named, occurrence, origin);
  return {
    kind: "selected",
    operation: { kind: "native-operator", operator, carrier: carrier.primitive },
    operands: [left.type, right.type],
    ...selection,
  };
}
