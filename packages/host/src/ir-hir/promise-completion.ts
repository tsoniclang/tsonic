import type { DefId } from "../ids/contract.js";
import type { TypeTerm } from "../ir-types/contract.js";
import type { CheckedPromiseCompletionOf } from "./contract.js";

type Application = Extract<TypeTerm, { readonly kind: "declared" | "merged-interface" }>;

function promiseApplication(term: TypeTerm | undefined): term is Application {
  return term?.kind === "merged-interface" || term?.kind === "declared" && term.facet === "instance" && term.extent === null;
}

function sameDefinition<Stop extends object>(first: DefId, second: DefId, admit: (work: number) => Stop | null): Stop | boolean {
  const stop = admit(first.length + second.length);
  return stop ?? (first === second);
}

function sameFamily<Stop extends object>(first: Application, second: Application, admit: (work: number) => Stop | null): Stop | boolean {
  if (first.kind === "declared") return second.kind === "declared" && sameDefinition(first.definition, second.definition, admit);
  if (second.kind !== "merged-interface") return false;
  const declarations = first.definitions;
  const others = second.definitions;
  if (declarations.length === 0 || declarations.length !== others.length) return false;
  for (let position = 0; position < declarations.length; position++) {
    const stop = admit(2);
    if (stop !== null) return stop;
    const left = declarations[position];
    const right = others[position];
    if (left === undefined || right === undefined) return false;
    const equal = sameDefinition(left, right, admit);
    if (equal !== true) return equal;
  }
  return true;
}

export const checkedPromiseCompletionOf: CheckedPromiseCompletionOf = (route, operand, types, admit) => {
  const header = admit(3);
  if (header !== null) return { kind: "resource-stop", stop: header };
  const { handle, depth } = route;
  const terms = types.terms;
  if (!Number.isSafeInteger(depth) || depth < 1 || depth > terms.length) return { kind: "complete", value: null };
  const seed = admit(4);
  if (seed !== null) return { kind: "resource-stop", stop: seed };
  const family = terms[handle];
  if (!promiseApplication(family)) return { kind: "complete", value: null };
  let actual = operand;
  for (let position = 0; position < depth; position++) {
    const read = admit(4);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const applied = terms[actual];
    if (!promiseApplication(applied)) return { kind: "complete", value: null };
    const identity = admit(2);
    if (identity !== null) return { kind: "resource-stop", stop: identity };
    const matches = sameFamily(family, applied, admit);
    if (matches !== true) return matches === false ? { kind: "complete", value: null } : { kind: "resource-stop", stop: matches };
    const shape = admit(2);
    if (shape !== null) return { kind: "resource-stop", stop: shape };
    const inputs = applied.arguments;
    if (inputs.length !== 1) return { kind: "complete", value: null };
    const slot = admit(1);
    if (slot !== null) return { kind: "resource-stop", stop: slot };
    const argument = inputs[0];
    if (argument === undefined) return { kind: "complete", value: null };
    actual = argument;
  }
  const terminal = admit(1);
  if (terminal !== null) return { kind: "resource-stop", stop: terminal };
  return { kind: "complete", value: terms[actual] === undefined ? null : actual };
};
