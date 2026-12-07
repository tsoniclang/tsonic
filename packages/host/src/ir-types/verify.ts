import type { TyId, SigId, SourceNodeRef } from "../ids/contract.js";
import { decodeDefId, encodeDefId } from "../ids/index.js";
import type { MessageArgument, Violation } from "../diag/contract.js";
import type { VerifyTypes, TypeRule, TypeSite, ExactRational, TypeTerm,
  MemberOrigin, TypeEvidence, TypeVerificationInput, TypeComponent, ConstructionDefinition, Signature,
  ComponentSelector, SumFamily, CategoryEvidence } from "./contract.js";
import { bindingChecks } from "./verify-bindings.js";
import { typeIdentifier, signatureIdentifier, compareText, compareIndexSignatures } from "./value.js";
import { typeMemberKey, typeMemberOriginKey, typeTermKey } from "./identity.js";

type Add = (rule: TypeRule, site: TypeSite, field: string, value?: number) => void;

function validReference(value: number, length: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0) && value < length;
}

function rationalNormalized(value: ExactRational): boolean {
  if (typeof value.numerator !== "bigint" || typeof value.denominator !== "bigint" || typeof value.negativeZero !== "boolean") return false;
  if (value.denominator <= 0n || value.negativeZero && value.numerator !== 0n) return false;
  let numerator = value.numerator < 0n ? -value.numerator : value.numerator;
  let denominator = value.denominator;
  while (denominator !== 0n) { const remainder = numerator % denominator; numerator = denominator; denominator = remainder; }
  return numerator === 1n && (value.numerator !== 0n || value.denominator === 1n);
}

interface Checks {
  readonly input: TypeVerificationInput | null;
  readonly add: Add;
  readonly type: (value: TyId, site: TypeSite) => void;
  readonly signature: (value: SigId, site: TypeSite) => void;
}

function vector<Value>(values: readonly Value[], rule: TypeRule, site: TypeSite, field: string, checks: Checks,
  inspect: (value: Value) => void): void {
  for (const [position, value] of values.entries()) {
    if (value === undefined) checks.add(rule, site, field, position);
    else inspect(value);
  }
}

function qualified(value: SourceNodeRef, rule: TypeRule, site: TypeSite, field: string, checks: Checks): void {
  if (checks.input !== null && !checks.input.nodeExists(value)) checks.add(rule, site, field);
}

function memberOrigin(value: MemberOrigin, site: TypeSite, checks: Checks): void {
  if (value.kind === "source-member")
    return qualified({ kind: "body", value: value.occurrence }, "cross-owner-qualified", site, "origin.occurrence", checks);
  if (value.kind !== "mapped") return;
  qualified(value.owner, "cross-owner-qualified", site, "origin.owner", checks);
  if (value.key.kind === "number" && !rationalNormalized(value.key.value)) checks.add("rational-normalized", site, "origin.key");
}

function construction(value: ConstructionDefinition, site: TypeSite, checks: Checks): void {
  qualified({ kind: "body", value: value.occurrence }, "construction-captures-qualified", site, "definition.occurrence", checks);
  for (const [position, capture] of value.captures.entries()) {
    if (capture === undefined || capture.body !== value.occurrence.body || checks.input !== null && !checks.input.localExists(capture))
      checks.add("construction-captures-qualified", site, "definition.captures", position);
  }
}

interface InlinePath { readonly parent: InlinePath | null; readonly part: string }
type ComponentValue = { readonly kind: "component"; readonly value: TypeComponent }
  | { readonly kind: "selector"; readonly value: ComponentSelector }
  | { readonly kind: "family"; readonly value: SumFamily };
type ComponentWork = { readonly kind: "enter"; readonly data: ComponentValue; readonly path: InlinePath }
  | { readonly kind: "leave"; readonly value: object } | { readonly kind: "missing"; readonly position: number };

function enterInline(onPath: Set<object>, value: object, path: InlinePath): void {
  if (onPath.has(value)) {
    const parts: string[] = [];
    for (let selected: InlinePath | null = path; selected !== null; selected = selected.parent) parts.push(selected.part);
    throw new TypeError(`Inline cycle at $${parts.reverse().join("")}`);
  }
  onPath.add(value);
}

function component(root: TypeComponent, site: TypeSite, checks: Checks, path: InlinePath): void {
  const work: ComponentWork[] = [{ kind: "enter", data: { kind: "component", value: root }, path }];
  const onPath = new Set<object>();
  let selected: ComponentWork | undefined;
  while ((selected = work.pop()) !== undefined) {
    if (selected.kind === "leave") { onPath.delete(selected.value); continue; }
    if (selected.kind === "missing") { checks.add("projection-owner", site, "component.path", selected.position); continue; }
    const { data, path } = selected;
    enterInline(onPath, data.value, path);
    work.push({ kind: "leave", value: data.value });
    if (data.kind === "component") {
      qualified(data.value.root, "projection-owner", site, "component.root", checks);
      for (let position = data.value.path.length - 1; position >= 0; position -= 1) {
        const value = data.value.path[position];
        if (value === undefined) work.push({ kind: "missing", position });
        else work.push({ kind: "enter", data: { kind: "selector", value },
          path: { parent: path, part: `.path[${position}]` } });
      }
    } else if (data.kind === "selector") {
      const selector = data.value;
      switch (selector.kind) {
        case "parameter": case "receiver": case "signature-tail": case "result": checks.signature(selector.signature, site); break;
        case "construction-argument": construction(selector.definition, site, checks); break;
        case "member": memberOrigin(selector.origin, site, checks); break;
        case "index-key": case "index-value":
          qualified(selector.origin, "projection-owner", site, "component.path.origin", checks);
          checks.type(selector.key, site); break;
        case "sum-arm": work.push({ kind: "enter", data: { kind: "family", value: selector.family },
          path: { parent: path, part: ".family" } }); break;
      }
    } else {
      const family = data.value;
      const identities = new Set<string>();
      for (const [index, parameter] of family.parameters.entries()) {
        if (parameter === undefined) { checks.add("parameter-identity", site, "family.parameters", index); continue; }
        if (typeof parameter !== "string" || identities.has(parameter))
          checks.add("parameter-identity", site, "family.parameters", index);
        identities.add(parameter);
      }
      for (const [index, role] of family.roles.entries()) {
        if (role === undefined) { checks.add("sum-arm-order", site, "family.roles", index); continue; }
        if (!Object.is(role.authoredIndex, index)) checks.add("sum-arm-order", site, "family.roles.authoredIndex", role.authoredIndex);
        qualified(role.component, "cross-owner-qualified", site, "family.roles.component", checks);
        checks.type(role.member, site);
      }
      work.push({ kind: "enter", data: { kind: "component", value: family.component }, path: { parent: path, part: ".component" } });
    }
  }
}

function category(root: CategoryEvidence, site: TypeSite, checks: Checks, path: InlinePath): void {
  type Work = { readonly kind: "enter"; readonly value: CategoryEvidence; readonly path: InlinePath }
    | { readonly kind: "leave"; readonly value: object } | { readonly kind: "missing"; readonly position: number };
  const work: Work[] = [{ kind: "enter", value: root, path }];
  const onPath = new Set<object>();
  let selected: Work | undefined;
  while ((selected = work.pop()) !== undefined) {
    if (selected.kind === "leave") { onPath.delete(selected.value); continue; }
    if (selected.kind === "missing") { checks.add("evidence-type", site, "category.alternatives", selected.position); continue; }
    enterInline(onPath, selected.value, selected.path);
    work.push({ kind: "leave", value: selected.value });
    if (selected.value.kind === "choice") for (let position = selected.value.alternatives.length - 1; position >= 0; position -= 1) {
      const value = selected.value.alternatives[position];
      if (value === undefined) work.push({ kind: "missing", position });
      else work.push({ kind: "enter", value, path: { parent: selected.path, part: `.alternatives[${position}]` } });
    }
  }
}

function termReferences(value: TypeTerm, site: TypeSite, checks: Checks, path: InlinePath): void {
  const types = (values: readonly TyId[], field: string): void => vector(values, "type-reference", site, field, checks, type => checks.type(type, site));
  const signatures = (values: readonly SigId[], field: string): void => vector(values, "signature-reference", site, field, checks, signature => checks.signature(signature, site));
  switch (value.kind) {
    case "primitive": case "string": case "intrinsic": case "enum": case "param": case "merged-parameter":
    case "self": case "open": case "error": break;
    case "literal": checks.type(value.base, site); break;
    case "union": case "intersection": types(value.members, "members"); break;
    case "optional": checks.type(value.value, site); break;
    case "template-literal":
      if (typeof value.head !== "string" || !Array.isArray(value.spans) || value.spans.length === 0) {
        checks.add("type-reference", site, typeof value.head !== "string" ? "head" : "spans"); break;
      }
      vector(value.spans, "type-reference", site, "spans", checks, span => {
        if (typeof span.tail !== "string") checks.add("type-reference", site, "spans.tail");
        checks.type(span.type, site);
      });
      break;
    case "array": case "fixed-array": checks.type(value.element, site); break;
    case "tuple":
      for (const element of value.elements) if (element !== undefined) checks.type(element.type, site);
      break;
    case "source-environment":
      for (const member of value.members) if (member !== undefined)
        for (const origins of [member.origins, member.readOrigins, member.writeOrigins])
          vector(origins, "member-origins", site, "members.origins", checks, origin => memberOrigin(origin, site, checks));
      break;
    case "shape":
      for (const member of value.members) if (member !== undefined) {
        if (member.read !== null) checks.type(member.read, site);
        if (member.write !== null) checks.type(member.write, site);
        for (const origins of [member.origins, member.readOrigins, member.writeOrigins])
          vector(origins, "member-origins", site, "members.origins", checks, origin => memberOrigin(origin, site, checks));
      }
      for (const index of value.indexes) if (index !== undefined) {
        qualified(index.origin, "projection-owner", site, "indexes.origin", checks);
        checks.type(index.key, site); checks.type(index.read, site);
        if (index.write !== null) checks.type(index.write, site);
      }
      signatures(value.calls, "calls"); signatures(value.constructs, "constructs"); break;
    case "callable": signatures(value.calls, "calls"); signatures(value.constructs, "constructs"); break;
    case "declared": case "merged-interface": case "alias-application": types(value.arguments, "arguments"); break;
    case "construction-reference": types(value.arguments, "arguments"); construction(value.definition, site, checks); break;
    case "projection":
      checks.type(value.source, site);
      if (value.projection.kind === "component") component(value.projection.component, site, checks,
        { parent: path, part: ".projection.component" });
      else if (value.projection.kind === "indexed") checks.type(value.projection.index, site);
      else if (value.projection.kind === "substitution") checks.type(value.projection.constraint, site);
      else if (value.projection.kind === "mapped") {
        const selected = value.projection;
        if (typeof selected.parameter !== "string" || decodeDefId(selected.parameter).kind !== "decoded")
          checks.add("projection-owner", site, "projection.parameter");
        if (selected.remap !== null) checks.type(selected.remap, site);
        checks.type(selected.value, site);
        const fields: readonly ("readonly" | "optional")[] = ["readonly", "optional"];
        for (const field of fields) {
          const mode = selected[field];
          if (mode !== "preserve" && mode !== "add" && mode !== "remove") checks.add("projection-owner", site, "projection." + field);
        }
      }
      else if (value.projection.kind === "conditional") {
        checks.type(value.projection.extends, site);
        checks.type(value.projection.whenTrue, site);
        checks.type(value.projection.whenFalse, site);
        const binders = value.projection.inferParameters;
        if (!Array.isArray(binders) || new Set(binders).size !== binders.length)
          checks.add("projection-owner", site, "projection.inferParameters");
        else vector(binders, "projection-owner", site, "projection.inferParameters", checks, binder => {
          if (typeof binder !== "string" || decodeDefId(binder).kind !== "decoded")
            checks.add("projection-owner", site, "projection.inferParameters");
        });
      }
      break;
    default: throw new TypeError("Types verification requires an actual canonical type term");
  }
}

function signatureReferences(value: Signature, site: TypeSite, checks: Checks): void {
  if (value.owner !== null) qualified(value.owner, "cross-owner-qualified", site, "owner", checks);
  if (value.composition !== null) vector(value.composition.signatures, "signature-reference", site, "composition.signatures", checks,
    signature => checks.signature(signature, site));
  for (const parameter of value.typeParameters) if (parameter !== undefined) {
    if (parameter.constraint !== null) checks.type(parameter.constraint, site);
    if (parameter.default !== null) checks.type(parameter.default, site);
  }
  if (value.receiver !== null) checks.type(value.receiver, site);
  for (const parameter of value.parameters) if (parameter !== undefined) checks.type(parameter.type, site);
  checks.type(value.result, site);
}

function increasing(values: readonly number[]): boolean {
  let previous = -1;
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0) || value <= previous) return false;
    previous = value;
  }
  return true;
}

function originsValid(origins: readonly MemberOrigin[], read: readonly MemberOrigin[], write: readonly MemberOrigin[]): boolean {
  const keys = new Set(origins.map(value => typeMemberOriginKey(value)));
  const readKeys = read.map(value => typeMemberOriginKey(value));
  const writeKeys = write.map(value => typeMemberOriginKey(value));
  return keys.size > 0 && keys.size === origins.length
    && new Set(readKeys).size === read.length && new Set(writeKeys).size === write.length
    && readKeys.every(origin => keys.has(origin)) && writeKeys.every(origin => keys.has(origin));
}


function verifyEvidence(evidence: readonly TypeEvidence[], terms: readonly TypeTerm[], checks: Checks): void {
  const { add } = checks;
  for (const [position, value] of evidence.entries()) {
    if (value === undefined) {
      add("evidence-type", { kind: "evidence", position, source: null }, "evidence", position);
      continue;
    }
    const site: TypeSite = { kind: "evidence", position, source: value.component };
    const path: InlinePath = { parent: null, part: `.evidence[${position}]` };
    category(value.category, site, checks, { parent: path, part: ".category" });
    qualified(value.component, "cross-owner-qualified", site, "component", checks);
    const reference = (type: TyId, field: string): void => {
      if (!validReference(type, terms.length)) add("type-reference", site, field, type);
    };
    reference(value.type, "type");
    const term = validReference(value.type, terms.length) ? terms[value.type] : undefined;
    if (value.nominal !== null && term !== undefined
      && (term.kind !== "declared" && term.kind !== "enum" || value.nominal !== term.definition))
      add("evidence-type", site, "nominal");
    if (value.numeric !== null) {
      category(value.numeric.category, site, checks, { parent: path, part: ".numeric.category" });
      qualified({ kind: "body", value: value.numeric.producer }, "cross-owner-qualified", site, "numeric.producer", checks);
      if (value.numeric.kind === "literal" && value.numeric.authored === null) add("evidence-type", site, "numeric.authored");
      if (value.numeric.category.kind === "known" && value.category.kind === "known"
        && value.numeric.category.category !== value.category.category) add("evidence-type", site, "numeric.category");
      const authored = value.numeric.authored;
      if (authored !== null && authored.kind !== "number" && authored.kind !== "bigint") add("evidence-type", site, "numeric.authored.kind");
      if (authored?.kind === "number" && !rationalNormalized(authored.value)) add("rational-normalized", site, "numeric.authored.value");
      if (authored !== null && term?.kind === "literal" && typeTermKey({ kind: "literal", value: authored, base: term.base }) !== typeTermKey(term))
        add("literal-value-exact", site, "numeric.authored.value");
    }
    if (value.pointer?.kind === "typed-location") reference(value.pointer.pointee, "pointer.pointee");
    else if (value.pointer?.kind === "function-pointer") {
      vector(value.pointer.parameters, "type-reference", site, "pointer.parameters", checks, parameter => reference(parameter, "pointer.parameters"));
      reference(value.pointer.result, "pointer.result");
    }
    const sum = value.sum;
    if (sum !== null) {
      qualified(sum.component, "cross-owner-qualified", site, "sum.component", checks);
      let index = 0;
      for (const arm of sum.arms) {
        if (arm === undefined) { add("sum-arm-order", site, "sum.arms", index); index += 1; continue; }
        qualified(arm.component, "cross-owner-qualified", site, "sum.arms.component", checks);
        if (!Object.is(arm.authoredIndex, index)) add("sum-arm-order", site, "sum.arms.authoredIndex", arm.authoredIndex);
        reference(arm.member, "sum.arms.member");
        index += 1;
      }
    }
  }
}

export function verifyTypeRows(table: TypeVerificationInput["table"], input: TypeVerificationInput | null):
  readonly Violation<TypeRule, TypeSite>[] {
  const violations: Violation<TypeRule, TypeSite>[] = [];
  const add: Add = (rule, site, field, value) => {
    const detail: MessageArgument[] = [{ kind: "text", value: field }];
    if (value !== undefined) detail.push({ kind: "number", value });
    violations.push(({ rule, site: (site), detail: (detail.map(argument => (argument))) }));
  };
  const typeOf = (value: TyId, site: TypeSite): TyId => {
    if (!validReference(value, table.terms.length)) add("type-reference", site, "reference", value);
    return value;
  };
  const signatureOf = (value: SigId, site: TypeSite): SigId => {
    if (!validReference(value, table.signatures.length)) add("signature-reference", site, "reference", value);
    return value;
  };
  const checks: Checks = { input, add, type: typeOf, signature: signatureOf };
  for (const [position, value] of table.terms.entries()) {
    const site: TypeSite = { kind: "type", type: typeIdentifier(position) };
    if (value === undefined) { add("type-reference", site, "terms", position); continue; }
    termReferences(value, site, checks, { parent: null, part: `.table.terms[${position}]` });
    if (input !== null && (value.kind === "declared" || value.kind === "enum")) {
      const nominal = input.nominalOf(value.definition);
      if (nominal === null || nominal.kind !== value.kind || value.kind === "declared" && !nominal.facets.includes(value.facet))
        add("nominal-definition", site, "definition");
    }
    if (value.kind === "alias-application") {
      if (typeof value.declaration !== "string" || decodeDefId(value.declaration).kind !== "decoded")
        add("nominal-definition", site, "declaration");
      else if (input !== null) {
        const declaration = input.nominalOf(value.declaration);
        if (declaration?.kind !== "alias") add("nominal-definition", site, "declaration");
        else if (declaration.parameterCount !== value.arguments.length) add("nominal-definition", site, "arguments");
      }
    }
    if (value.kind === "merged-interface") {
      const { definitions, arguments: arguments_ } = value;
      if (definitions.length < 2 || new Set(definitions).size !== definitions.length
        || definitions.some(definition => typeof definition !== "string"))
        add("nominal-definition", site, "definitions");
      else if (input !== null) {
        let group: ReturnType<typeof input.nominalOf> = null;
        for (const [index, definition] of definitions.entries()) {
          const nominal = input.nominalOf(definition);
          if (nominal?.kind !== "merged-interface" || (group === null
            ? nominal.definitions.length !== definitions.length
              || nominal.definitions.some((fragment, position) => fragment !== definitions[position])
            : nominal !== group)) {
            add("nominal-definition", site, "definitions", index);
            break;
          }
          if (group !== null) continue;
          if (nominal.slots.length !== arguments_.length) {
            add("nominal-definition", site, "arguments");
            break;
          }
          group = nominal;
        }
      }
    }
    if (value.kind === "param" && typeof value.parameter !== "string")
      add("parameter-identity", site, "parameter");
    if (value.kind === "merged-parameter") {
      if (!Array.isArray(value.parameters) || value.parameters.length < 2
        || new Set(value.parameters).size !== value.parameters.length)
        add("parameter-identity", site, "parameters");
      else {
        let group: ReturnType<TypeVerificationInput["nominalOf"]> = null;
        for (let index = 0; index < value.parameters.length; ++index) {
          const parameter = value.parameters[index];
          const path = typeof parameter === "string" ? decodeDefId(parameter) : null;
          if (path?.kind !== "decoded" || path.value.segments.length < 2) {
            add("parameter-identity", site, "parameters", index);
            break;
          }
          if (input === null) continue;
          const owner = encodeDefId({ module: path.value.module, segments: path.value.segments.slice(0, -1) });
          const nominal = input.nominalOf(owner);
          if (nominal?.kind !== "merged-interface" || (group === null
            ? !nominal.slots.some(slot => slot.scope === "local" && slot.parameters.length === value.parameters.length
              && slot.parameters.every((member, position) => member === value.parameters[position]))
            : nominal !== group)) {
            add("parameter-identity", site, "parameters", index);
            break;
          }
          group = nominal;
        }
      }
    }
    if (value.kind === "union" || value.kind === "intersection") {
      if (value.members.length < 2 || !increasing(value.members)
        || value.members.some(member => table.terms[member]?.kind === value.kind))
        add(value.kind === "union" ? "union-order" : "intersection-order", site, "members");
    } else if (value.kind === "tuple") {
      let rest = false;
      let optional = false;
      for (const [index, element] of value.elements.entries()) {
        if (element === undefined) { add("tuple-rest-order", site, "elements", index); continue; }
        if (rest || element.kind === "required" && optional) add("tuple-rest-order", site, "elements", index);
        if (element.kind === "rest") rest = true;
        else if (element.kind === "optional") optional = true;
      }
    } else if (value.kind === "literal") {
      if (value.value.kind === "number" && !rationalNormalized(value.value.value)) add("rational-normalized", site, "value");
    } else if (value.kind === "shape" || value.kind === "source-environment") {
      let previous: string | null = null;
      for (const [index, member] of value.members.entries()) {
        if (member === undefined) { add("member-order", site, "members", index); continue; }
        const key = typeMemberKey(member.key);
        if (previous !== null && compareText(previous, key) >= 0) add("member-order", site, "members", index);
        previous = key;
        if (!originsValid(member.origins, member.readOrigins, member.writeOrigins)) add("member-origins", site, "members.origins", index);
        if (value.kind === "source-environment" && (member.key.kind !== "text" || member.kind !== "property"
          || member.readOrigins.length === 0 || member.readonly !== (member.writeOrigins.length === 0)
          || member.origins.some(origin => origin.kind !== "declared" && origin.kind !== "intrinsic")
          || member.origins.some(origin => origin.kind === "intrinsic" && (member.origins.length !== 1
            || member.key.kind !== "text" || member.key.value !== (origin.symbol === "global-this" ? "globalThis" : "undefined")))))
          add("member-origins", site, "members.origins", index);
        if (member.key.kind === "number" && !rationalNormalized(member.key.value)) add("rational-normalized", site, "members.key", index);
      }
      if (value.kind === "source-environment") continue;
      let previousIndex: typeof value.indexes[number] | null = null;
      for (const [index, entry] of value.indexes.entries()) {
        if (entry === undefined) { add("index-order", site, "indexes", index); continue; }
        if (previousIndex !== null && compareIndexSignatures(previousIndex, entry) >= 0) add("index-order", site, "indexes", index);
        previousIndex = entry;
      }
    }
    if (value.kind === "fixed-array" || value.kind === "declared" && value.extent !== null) {
      if (value.extent !== null && value.extent.length < 0n) add("extent-exact", site, "extent.length");
    }
    if (value.kind === "shape" || value.kind === "callable") {
      if (!increasing(value.calls) || value.calls.some(signature => table.signatures[signature]?.kind === "construct"))
        add("signature-order", site, "calls");
      if (!increasing(value.constructs) || value.constructs.some(signature => table.signatures[signature]?.kind === "call"))
        add("signature-order", site, "constructs");
    }
  }
  for (const [position, value] of table.signatures.entries()) {
    const site: TypeSite = { kind: "signature", signature: signatureIdentifier(position) };
    if (value === undefined) { add("signature-reference", site, "signatures", position); continue; }
    if (!Object.is(value.id, position)) add("signature-order", site, "id", value.id);
    if (value.composition !== null && !increasing(value.composition.signatures)) add("signature-order", site, "composition.signatures");
    signatureReferences(value, site, checks);
    const declarations = new Set<string>();
    for (const [index, parameter] of value.typeParameters.entries()) {
      if (parameter === undefined) { add("parameter-identity", site, "typeParameters", index); continue; }
      if (typeof parameter.declaration !== "string" || declarations.has(parameter.declaration))
        add("parameter-identity", site, "typeParameters", index);
      declarations.add(parameter.declaration);
    }
    let rest = false;
    let optional = false;
    for (const [index, parameter] of value.parameters.entries()) {
      if (parameter === undefined) { add("parameter-order", site, "parameters", index); continue; }
      if (rest || parameter.kind === "required" && optional || (parameter.kind === "default") !== (parameter.initializer !== null) ||
        typeof parameter.acceptsOmission !== "boolean")
        add("parameter-order", site, "parameters", index);
      if (parameter.kind === "rest") rest = true;
      if (parameter.kind === "optional") optional = true;
    }
  }
  if (input !== null) {
    for (const step of bindingChecks(input.bindings, table.terms.length)) {
      if (step.kind === "violation") violations.push(step.violation);
    }
    verifyEvidence(input.evidence, table.terms, checks);
  }
  return (violations);
}

export const verifyTypes: VerifyTypes = input => verifyTypeRows(input.table, input);
