import type { DefId, TyId } from "../ids/contract.js";
import type { Signature, TypeBinding } from "../ir-types/contract.js";
import { isNativeIntegerPrimitive } from "../ir-types/index.js";
import type { NativeCallArgumentsOf } from "./contract.js";

interface BinderInput {
  readonly explicit: boolean;
  readonly erased: TyId;
  native: TyId | null | undefined;
}

export const nativeCallArgumentsOf: NativeCallArgumentsOf = (input, admit) => {
  const entry = admit(6, 1);
  if (entry !== null) return { kind: "resource-stop", stop: entry };
  const { at, call, candidate, original, table, checkedLexicalOf, operandTypeOf } = input;
  const owner = original.owner;
  const bindings = candidate.bindings;
  const unavailable = (): { readonly kind: "complete"; readonly value: null } => ({ kind: "complete", value: null });
  if (call.kind !== "call" || call.resolvedSignature.kind !== "available"
    || candidate.appliedSignature.kind !== "available" || candidate.appliedSignature.value !== call.resolvedSignature.value
    || candidate.declaration !== original.declaration || original.kind !== "call" || owner?.kind !== "item"
    || owner.value.owner !== candidate.declaration || bindings.kind !== "available"
    || bindings.value.methodBindings.length !== original.typeParameters.length || call.typeArguments.length > original.typeParameters.length)
    return unavailable();
  const rows = new Map<DefId, BinderInput>();
  for (let position = 0; position < original.typeParameters.length; ++position) {
    const read = admit(3, 2);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const originalBinder = original.typeParameters[position];
    const erased = bindings.value.methodBindings[position];
    if (originalBinder === undefined || erased?.kind !== "bound" || erased.parameter !== originalBinder.declaration) return unavailable();
    const parameter = originalBinder.declaration;
    const key = admit(1 + parameter.length, 0);
    if (key !== null) return { kind: "resource-stop", stop: key };
    const explicit = position < call.typeArguments.length;
    const type = explicit ? call.typeArguments[position] : undefined;
    if (rows.has(parameter) || explicit && type !== erased.type) return unavailable();
    rows.set(parameter, { explicit, erased: erased.type, native: type });
  }
  let lexical: Signature | null = null;
  for (let position = 0; position < candidate.contributions.length; ++position) {
    const read = admit(1, 0);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const contribution = candidate.contributions[position];
    if (contribution === undefined) return unavailable();
    const key = admit(1 + contribution.parameter.length, 0);
    if (key !== null) return { kind: "resource-stop", stop: key };
    const row = rows.get(contribution.parameter);
    if (row === undefined || row.explicit || row.native === null) continue;
    const fields = admit(7, 0);
    if (fields !== null) return { kind: "resource-stop", stop: fields };
    const { type, role, source, component } = contribution;
    const selector = component.path[0];
    if (type.kind !== "available" || role !== "argument" && type.value !== row.erased || source.kind !== "body" || source.value.body !== at.body
      || component.root.kind !== "item" || component.root.value.owner !== owner.value.owner || component.root.value.node !== owner.value.node
      || selector?.kind !== "parameter" && selector?.kind !== "result") { row.native = null; continue; }
    if (lexical === null && (selector.signature !== original.id || component.path.length > 1)) {
      const selected = checkedLexicalOf();
      if (selected.kind === "resource-stop") return selected;
      lexical = selected.value;
      if (lexical === null) return unavailable();
    }
    if (selector.signature !== original.id && selector.signature !== lexical?.id) { row.native = null; continue; }
    if (role === "context" && source.value.node === at.node && component.path.length === 1 && selector.kind === "result") continue;
    if (role !== "argument" || selector.kind !== "parameter" || !Number.isSafeInteger(selector.index)
      || selector.index < 0 || Object.is(selector.index, -0)) { row.native = null; continue; }
    const argumentRead = admit(4, 0);
    if (argumentRead !== null) return { kind: "resource-stop", stop: argumentRead };
    const argument = call.arguments[selector.index];
    const formal = original.parameters[selector.index];
    if (argument?.kind !== "value" || argument.expression !== source.value.node || formal?.kind !== "required"
      || formal.passing !== "by-value") { row.native = null; continue; }
    let binder = formal.type;
    let actual = operandTypeOf(selector.index, source.value);
    if (actual === null) { row.native = null; continue; }
    if (component.path.length === 2) {
      const more = admit(7, 0);
      if (more !== null) return { kind: "resource-stop", stop: more };
      const result = component.path[1];
      const seen = lexical?.parameters[selector.index];
      const from = table.terms[actual];
      const to = table.terms[binder];
      const checked = seen === undefined ? null : table.terms[seen.type];
      if (result?.kind !== "result" || selector.signature !== lexical?.id || checked?.kind !== "callable"
        || checked.calls.length !== 1 || checked.calls[0] !== result.signature || to?.kind !== "callable" || to.calls.length !== 1
        || from?.kind !== "callable" || from.calls.length !== 1 || to.calls[0] === undefined || from.calls[0] === undefined) {
        row.native = null;
        continue;
      }
      const originalReturn = table.signatures[to.calls[0]]?.result;
      const selectedReturn = table.signatures[from.calls[0]]?.result;
      if (originalReturn === undefined || selectedReturn === undefined) { row.native = null; continue; }
      binder = originalReturn;
      actual = selectedReturn;
    } else if (component.path.length !== 1) { row.native = null; continue; }
    const types = admit(3 + (type.value === row.erased ? 0 : 1), 0);
    if (types !== null) return { kind: "resource-stop", stop: types };
    const term = table.terms[binder];
    const erased = table.terms[row.erased];
    const selected = table.terms[actual];
    const offered = type.value === row.erased ? erased : table.terms[type.value];
    const numericLiteral = erased?.kind === "literal" && erased.value.kind === "number";
    const baseRead = numericLiteral ? admit(1, 0) : null;
    if (baseRead !== null) return { kind: "resource-stop", stop: baseRead };
    const base = numericLiteral ? table.terms[erased.base] : erased;
    const matches = type.value === row.erased || offered?.kind === "literal" && offered.base === row.erased;
    const scalar = erased?.kind === "string" || erased?.kind === "primitive" && erased.primitive === "bool";
    if (scalar && selected?.kind === "literal" && selected.base === row.erased
      && (type.value === row.erased || type.value === actual)) actual = row.erased;
    const proved = matches && term?.kind === "param" && term.parameter === contribution.parameter && (actual === row.erased
      || base?.kind === "primitive" && base.primitive === "float64" && selected?.kind === "primitive"
      && (selected.primitive === "float64" || isNativeIntegerPrimitive(selected.primitive)));
    row.native = proved && (row.native === undefined || row.native === actual) ? actual : null;
  }
  const output = admit(1 + rows.size, 1 + rows.size);
  if (output !== null) return { kind: "resource-stop", stop: output };
  const selected: TypeBinding[] = [];
  for (const [parameter, row] of rows) {
    if (row.native == null) return unavailable();
    selected.push({ kind: "bound", parameter, type: row.native });
  }
  return { kind: "complete", value: selected };
};
