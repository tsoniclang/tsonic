import type { DefId, SigId, TyId } from "../ids/contract.js";
import type { Signature, TypeTable, TypeTerm } from "../ir-types/contract.js";
import type { CheckedExecutionChannelsOf, CheckedPromiseCompletionOf, HirExecutionChannel } from "./contract.js";

type Application = Extract<TypeTerm, { readonly kind: "declared" | "merged-interface" }>;

function nominalApplication(term: TypeTerm | undefined): term is Application {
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

export function checkedExecutionChannelOf<Stop extends object>(channel: HirExecutionChannel, original: SigId, applied: Signature,
  types: TypeTable, admit: (work: number) => Stop | null):
  { readonly kind: "complete"; readonly value: TyId | null } | { readonly kind: "resource-stop"; readonly stop: Stop } {
  const header = admit(8);
  if (header !== null) return { kind: "resource-stop", stop: header };
  const path = channel.component.path;
  const first = path[0];
  const source = types.signatures[original];
  if (path.length < 2 || first?.kind !== "result" || first.signature !== original || source?.kind !== "call"
    || applied.kind !== "call" || types.signatures[applied.id] !== applied)
    return { kind: "complete", value: null };
  const declaration = source.declaration;
  const owner = applied.declaration;
  if (declaration === null || owner === null) return { kind: "complete", value: null };
  const matches = sameDefinition(declaration, owner, admit);
  if (matches !== true) return matches === false ? { kind: "complete", value: null } : { kind: "resource-stop", stop: matches };
  let prior = source.result;
  let actual = applied.result;
  for (let position = 1; position < path.length; position++) {
    const read = admit(6);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const select = path[position];
    if (select?.kind !== "argument-place") return { kind: "complete", value: null };
    const index = select.index;
    if (!Number.isSafeInteger(index) || index < 0 || Object.is(index, -0)) return { kind: "complete", value: null };
    const from = types.terms[prior];
    if (!nominalApplication(from)) return { kind: "complete", value: null };
    let to = from;
    if (prior !== actual) {
      const next = types.terms[actual];
      if (!nominalApplication(next)) return { kind: "complete", value: null };
      to = next;
      const equal = sameFamily(from, to, admit);
      if (equal !== true) return equal === false ? { kind: "complete", value: null } : { kind: "resource-stop", stop: equal };
    }
    const indexed = admit(4);
    if (indexed !== null) return { kind: "resource-stop", stop: indexed };
    const argumentsFrom = from.arguments;
    const argumentsTo = from === to ? argumentsFrom : to.arguments;
    if (argumentsFrom.length !== argumentsTo.length || index >= argumentsFrom.length) return { kind: "complete", value: null };
    const written = argumentsFrom[index];
    const selected = argumentsFrom === argumentsTo ? written : argumentsTo[index];
    if (written === undefined || selected === undefined) return { kind: "complete", value: null };
    prior = written;
    actual = selected;
  }
  const terminal = admit(2);
  if (terminal !== null) return { kind: "resource-stop", stop: terminal };
  return { kind: "complete", value: prior === channel.type && types.terms[actual] !== undefined ? actual : null };
}

export const checkedExecutionChannelsOf: CheckedExecutionChannelsOf = (suspension, original, applied, types, admit) => {
  const work = (count: number) => admit(count, 0);
  const channel = (read: () => typeof suspension.completion) => {
    const paid = admit(2, 0);
    if (paid !== null) return { kind: "resource-stop", stop: paid } satisfies { kind: "resource-stop"; stop: typeof paid };
    const captured = read();
    return captured.kind === "unavailable" ? captured : checkedExecutionChannelOf(captured.value, original, applied, types, work);
  };
  const done = channel(() => suspension.completion);
  if (done.kind !== "complete") return done;
  if (done.value === null) return { kind: "wrong-channel" };
  const mode = admit(1, 0);
  if (mode !== null) return { kind: "resource-stop", stop: mode };
  let yielded: TyId | null = null;
  let sent: TyId | null = null;
  if (suspension.kind !== "async") {
    const output = channel(() => suspension.yielded);
    if (output.kind !== "complete") return output;
    if (output.value === null) return { kind: "wrong-channel" };
    yielded = output.value;
    const input = channel(() => suspension.sent);
    if (input.kind !== "complete") return input;
    if (input.value === null) return { kind: "wrong-channel" };
    sent = input.value;
  }
  const retained = admit(1, 2);
  if (retained !== null) return { kind: "resource-stop", stop: retained };
  return { kind: "complete", value: { signature: applied.id, completion: done.value, yielded, sent } };
};

export const checkedPromiseCompletionOf: CheckedPromiseCompletionOf = (route, operand, types, admit) => {
  const header = admit(3);
  if (header !== null) return { kind: "resource-stop", stop: header };
  const { handle, depth } = route;
  const terms = types.terms;
  if (!Number.isSafeInteger(depth) || depth < 1 || depth > terms.length) return { kind: "complete", value: null };
  const seed = admit(4);
  if (seed !== null) return { kind: "resource-stop", stop: seed };
  const family = terms[handle];
  if (!nominalApplication(family)) return { kind: "complete", value: null };
  let actual = operand;
  for (let position = 0; position < depth; position++) {
    const read = admit(4);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const applied = terms[actual];
    if (!nominalApplication(applied)) return { kind: "complete", value: null };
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
