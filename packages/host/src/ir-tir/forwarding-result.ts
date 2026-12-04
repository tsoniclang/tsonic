import type { CheckedPhase, Expression, ReturnStatement } from "../ir-hir/contract.js";
import { bindingVectorKey, nativeSumPayloadOf } from "../ir-types/index.js";
import type { ForwardedFormalResult, ForwardedOverloadInput, ForwardedOverloadOf, ForwardingEvidenceInput, SameForwardedFormalResult,
  SynchronousForwardingOf, TirReadyReadAdmission, TypedPhase, TypedValue } from "./contract.js";

const preserves = (value: TypedValue, physical: TypedValue["type"]): boolean => value.type === physical
  && value.convertedType === physical && value.conversion.kind === "identity" && value.narrowing === null;

export const sameForwardedFormalResult: SameForwardedFormalResult = (left, right) =>
  left.formal === right.formal && left.physical === right.physical
  && left.local.body === right.local.body && left.local.local === right.local.local
  && left.read.body === right.read.body && left.read.node === right.read.node
  && left.returned.body === right.returned.body && left.returned.node === right.returned.node;

interface SynchronousReturn {
  readonly original: Expression<CheckedPhase>;
  readonly ready: Expression<TypedPhase>;
  readonly statement: ReturnStatement<CheckedPhase>;
}

function synchronousReturn<Stop extends object>(input: ForwardingEvidenceInput, admit: TirReadyReadAdmission<Stop>):
  { readonly kind: "complete"; readonly value: SynchronousReturn | null } | { readonly kind: "resource-stop"; readonly stop: Stop } {
  const begin = admit({ kind: "native-signature-proof", work: 4, records: 0 });
  if (begin !== null) return { kind: "resource-stop", stop: begin };
  const { checked, selected, placement, provided } = input;
  const noMatch = (): { readonly kind: "complete"; readonly value: null } => ({ kind: "complete", value: null });
  if (provided !== 1 || selected.bindings.kind !== "instantiated" || placement.kind !== "call") return noMatch();
  const admitted = admit({ kind: "source-declaration", definition: checked.owner })
    ?? admit({ kind: "native-signature-proof", work: 20 + checked.body.length + selected.body.length, records: 0 });
  if (admitted !== null) return { kind: "resource-stop", stop: admitted };
  const checkedRoot = checked.root;
  const readyRoot = selected.root;
  if (selected.body !== checked.body || selected.owner !== checked.owner || placement.declaration !== checked.owner
    || selected.signature !== placement.id || selected.completion !== placement.result || selected.yielded !== null || selected.sent !== null
    || checked.asynchronous || checked.generator || selected.asynchronous || selected.generator
    || checked.params.length !== 1 || selected.params.length !== 1 || placement.parameters.length !== 1
    || checkedRoot.kind !== "Block" || readyRoot.kind !== "Block" || checkedRoot.id !== readyRoot.id
    || checkedRoot.statements.nodes.length !== 1 || readyRoot.statements.nodes.length !== 1) return noMatch();
  const roles = admit({ kind: "native-signature-proof", work: 6, records: 0 });
  if (roles !== null) return { kind: "resource-stop", stop: roles };
  const originalReturn = checkedRoot.statements.nodes[0];
  const readyReturn = readyRoot.statements.nodes[0];
  if (originalReturn?.kind !== "ReturnStatement" || readyReturn?.kind !== "ReturnStatement"
    || originalReturn.id !== readyReturn.id || originalReturn.expression === null || readyReturn.expression === null) return noMatch();
  const retained = admit({ kind: "native-signature-proof", work: 1, records: 1 });
  return retained !== null ? { kind: "resource-stop", stop: retained }
    : { kind: "complete", value: { original: originalReturn.expression, ready: readyReturn.expression, statement: originalReturn } };
}

function forwardReturn<Stop extends object>(input: ForwardingEvidenceInput, returned: SynchronousReturn, admit: TirReadyReadAdmission<Stop>):
  { readonly kind: "complete"; readonly value: ForwardedFormalResult | null } | { readonly kind: "resource-stop"; readonly stop: Stop } {
  const { checked, selected, placement } = input;
  const noMatch = (): { readonly kind: "complete"; readonly value: null } => ({ kind: "complete", value: null });
  const roles = admit({ kind: "native-signature-proof", work: 15, records: 0 });
  if (roles !== null) return { kind: "resource-stop", stop: roles };
  const originalFormal = checked.params[0];
  const typedFormal = selected.params[0];
  const placedFormal = placement.parameters[0];
  const physical = placement.result;
  if (originalFormal?.role !== "required" || originalFormal.passing !== "by-value" || originalFormal.initializer !== null
    || typedFormal === undefined || typedFormal.name.kind !== "Identifier" || typedFormal.initializer.kind !== "none"
    || placedFormal?.kind !== "required" || placedFormal.passing !== "by-value" || placedFormal.acceptsOmission
    || placedFormal.initializer !== null || placedFormal.type !== physical) return noMatch();
  const formalRead = admit({ kind: "source-declaration", definition: originalFormal.declaration });
  if (formalRead !== null) return { kind: "resource-stop", stop: formalRead };
  const local = typedFormal.tsonic.local;
  if (typedFormal.tsonic.role !== "required" || typedFormal.tsonic.passing !== "by-value"
    || typedFormal.tsonic.initializer !== null || typedFormal.tsonic.storage !== physical
    || typedFormal.tsonic.declaration !== originalFormal.declaration || placedFormal.declaration !== originalFormal.declaration
    || local === null || local.body !== checked.body || local.local !== originalFormal.local) return noMatch();
  let { original, ready } = returned;
  for (;;) {
    const read = admit({ kind: "native-signature-proof", work: 6, records: 0 });
    if (read !== null) return { kind: "resource-stop", stop: read };
    if (original.id !== ready.id || original.kind !== ready.kind) return noMatch();
    if (original.kind === "ParenthesizedExpression" && ready.kind === "ParenthesizedExpression") {
      const value = ready.tsonic;
      if ("role" in value || !preserves(value, physical)) return noMatch();
      original = original.expression;
      ready = ready.expression;
      continue;
    }
    if (original.kind !== "Identifier" || ready.kind !== "Identifier") return noMatch();
    const authored = original.tsonic;
    const result = ready.tsonic;
    if (authored.role !== "value" || authored.resolution.kind !== "local" || result.role !== "value" || result.resolution.kind !== "local"
      || authored.resolution.local.body !== local.body || authored.resolution.local.local !== local.local
      || result.resolution.local.body !== local.body || result.resolution.local.local !== local.local
      || !preserves(result, physical)) return noMatch();
    const retained = admit({ kind: "native-signature-proof", work: 1, records: 3 });
    if (retained !== null) return { kind: "resource-stop", stop: retained };
    return { kind: "complete", value: { formal: originalFormal.declaration, local, physical,
      read: { body: checked.body, node: original.id }, returned: { body: checked.body, node: returned.statement.id } } };
  }
}

export const synchronousForwardingOf: SynchronousForwardingOf = (input, admit) => {
  const returned = synchronousReturn(input, admit);
  if (returned.kind !== "complete") return returned;
  return returned.value === null ? { kind: "complete", value: null } : forwardReturn(input, returned.value, admit);
};

export const forwardedOverloadOf: ForwardedOverloadOf = <Stop extends object>(input: ForwardedOverloadInput, admit: TirReadyReadAdmission<Stop>) => {
  const start = admit({ kind: "native-signature-proof", work: 3, records: 0 });
  if (start !== null) return { kind: "resource-stop", stop: start };
  const { selection, advertised, implementation } = input;
  const noMatch = (): { readonly kind: "complete"; readonly value: null } => ({ kind: "complete", value: null });
  const headers = admit({ kind: "native-signature-proof", work: 16, records: 0 });
  if (headers !== null) return { kind: "resource-stop", stop: headers };
  const { api, completion } = selection;
  const { selected, checked, placement } = implementation;
  if (advertised.kind !== "call" || advertised.receiver !== null || placement.kind !== "call" || placement.receiver !== null
    || selection.advertised.role !== "advertised" || selection.advertised.signature !== advertised.id
    || api.role !== "api-body" || api.body === null || api.signature !== placement.id || completion.signature !== api.signature
    || completion.completion !== placement.result || completion.yielded !== null || completion.sent !== null
    || advertised.result === placement.result || selection.activation !== null || selected.bindings.kind !== "instantiated") return noMatch();
  const identities = admit({ kind: "source-declaration", definition: api.declaration })
    ?? admit({ kind: "source-declaration", definition: selection.advertised.declaration })
    ?? admit({ kind: "native-signature-proof", work: 5 + api.body.length, records: 0 });
  if (identities !== null) return { kind: "resource-stop", stop: identities };
  if (advertised.declaration !== selection.advertised.declaration || placement.declaration !== api.declaration
    || checked.owner !== api.declaration || checked.body !== api.body || selected.body !== api.body) return noMatch();
  const bindings = admit({ kind: "bindings", bindings: selection.implementationBindings })
    ?? admit({ kind: "bindings", bindings: selected.bindings.bindings });
  if (bindings !== null) return { kind: "resource-stop", stop: bindings };
  if (bindingVectorKey(selection.implementationBindings) !== bindingVectorKey(selected.bindings.bindings)) return noMatch();
  const operands = admit({ kind: "native-signature-proof", work: 9, records: 0 });
  if (operands !== null) return { kind: "resource-stop", stop: operands };
  const [mapping] = selection.parameters;
  const [formal] = advertised.parameters;
  if (selection.parameters.length !== 1 || advertised.parameters.length !== 1 || formal?.kind !== "required"
    || formal.passing !== "by-value" || formal.acceptsOmission || formal.initializer !== null
    || formal.type !== advertised.result || mapping?.kind !== "sum-argument" || mapping.parameter !== 0
    || mapping.argument !== 0 || mapping.component !== null || mapping.injection.to !== placement.result
    || mapping.injection.alternative !== advertised.result) return noMatch();
  const returned = synchronousReturn(implementation, admit);
  if (returned.kind !== "complete" || returned.value === null) return returned.kind === "resource-stop" ? returned : noMatch();
  const forwarded = forwardReturn(implementation, returned.value, admit);
  if (forwarded.kind !== "complete") return forwarded;
  if (forwarded.value === null) {
    const inspected = admit({ kind: "native-signature-proof", work: 8, records: 0 });
    if (inspected !== null) return { kind: "resource-stop", stop: inspected };
    const { original, ready, statement } = returned.value;
    if (original.kind === "StringLiteral" && ready.kind === "StringLiteral" && original.id === ready.id && original.text === ready.text
      && original.tsonic.role === "value" && ready.tsonic.role === "value") {
      const value = ready.tsonic;
      const conversion = value.conversion;
      if (conversion.kind === "convert" && conversion.role === "return"
        && conversion.operation.decision.execution.kind === "pure" && value.convertedType === placement.result) {
        const operation = conversion.operation.decision.operation;
        const embedding = operation.embedding;
        const term = input.types.terms[value.type];
        if (embedding.kind === "native-sum" && operation.from === value.type && operation.to === placement.result
          && term?.kind === "literal" && term.value.kind === "string" && term.value.value === original.text) {
          let stop: Stop | null = null;
          const result = nativeSumPayloadOf(input.types, { source: operation.from, storage: operation.to, advertised: null }, input.native,
            (work, records) => (stop ??= admit({ kind: "native-signature-proof", work, records })) === null);
          if (stop !== null) return { kind: "resource-stop", stop };
          if (result.kind === "selected" && result.injection.alternative === embedding.injection.alternative
            && result.injection.fit === embedding.injection.fit && result.injection.alternative !== advertised.result) {
            const retained = admit({ kind: "native-signature-proof", work: 1, records: 2 });
            return retained !== null ? { kind: "resource-stop", stop: retained }
              : { kind: "incompatible", returned: { body: checked.body, node: statement.id } };
          }
        }
      }
    }
    return noMatch();
  }
  const retain = admit({ kind: "native-signature-proof", work: 1, records: 1 });
  return retain !== null ? { kind: "resource-stop", stop: retain }
    : { kind: "complete", value: { evidence: forwarded.value, result: advertised.result } };
};
