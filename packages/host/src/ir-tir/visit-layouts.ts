import { orderPragmaArguments } from "../ir-hir/index.js";
import { throwInvariant } from "../diag/index.js";
import type { HirNode, NodeHeader, PragmaArgument, PragmaArguments } from "../ir-hir/contract.js";
import type { MemberSelection, TirBody, TirFormal, TirNode, TirTypedSyntax } from "./contract.js";
import type { ConstructionPartDecision } from "../ir-infer/contract.js";
import type { BindingVector, TypeEvidence } from "../ir-types/contract.js";
import type { DefId, LocalId, LocalRef, NodeId, NodeRef, SigId, SourceNodeRef, TyId } from "../ids/contract.js";

export type TirOrdinaryNode = Exclude<TirNode, TirFormal>;


export interface TirVisitPlans {
  readonly bodyWork: (body: TirBody) => TirTypedRecordWork;
  readonly nodeWork: (node: TirOrdinaryNode) => TirTypedRecordWork;
  readonly roleWork: (node: Exclude<TirTypedSyntax, { readonly kind: "ordinary" }>) => TirTypedRecordWork;
}

export interface TirValuePath {
  readonly parent: TirValuePath | null;
  readonly field: string | number;
}

export const tirPathText = (path: TirValuePath | null, root: string): string => {
  const parts: string[] = [];
  for (let current = path; current !== null; current = current.parent) {
    parts.push(typeof current.field === "number" ? `[${current.field}]` : `[${JSON.stringify(current.field)}]`);
  }
  return root + parts.reverse().join("");
};

export const enterTirInline = (active: Set<object>, value: object, path: TirValuePath | null, root: string): void => {
  if (active.has(value)) throw new TypeError(`ir-tir: inline cycle at ${tirPathText(path, root)}`);
  active.add(value);
};

export type TirScalarValue = string | number | bigint | boolean | null;

export type TirRecordAssociation =
  | { readonly kind: "binding"; readonly value: BindingVector }
  | { readonly kind: "evidence"; readonly value: TypeEvidence }
  | { readonly kind: "node-reference"; readonly value: NodeRef }
  | { readonly kind: "source-reference"; readonly value: SourceNodeRef }
  | { readonly kind: "local-reference"; readonly value: LocalRef }
  | { readonly kind: "member-selection"; readonly value: MemberSelection }
  | { readonly kind: "construction-part"; readonly value: ConstructionPartDecision };

export interface TirTypedFieldWork { readonly name: string; readonly work: TirTypedWork }
export type TirReference =
  | { readonly prefix: "def"; readonly value: DefId }
  | { readonly prefix: "n"; readonly value: NodeId }
  | { readonly prefix: "l"; readonly value: LocalId }
  | { readonly prefix: "t"; readonly value: TyId }
  | { readonly prefix: "sig"; readonly value: SigId };
export interface TirTypedRecordWork {
  readonly kind: "record";
  readonly type: string;
  readonly label: string;
  readonly value: object;
  readonly syntax: TirOrdinaryNode | null;
  readonly association: TirRecordAssociation | null;
  readonly bindingOwner?: DefId | null;
  readonly fields: () => readonly TirTypedFieldWork[];
}

export const withBindingOwner = (work: TirTypedRecordWork, owner: DefId | null): TirTypedRecordWork =>
  ({ ...work, bindingOwner: owner });
export type TirTypedWork = TirTypedRecordWork
  | { readonly kind: "scalar"; readonly type: string; readonly value: TirScalarValue; readonly reference: TirReference | null }
  | { readonly kind: "sequence"; readonly type: string; readonly value: object; readonly length: number; readonly element: (position: number) => TirTypedWork | null }
  | { readonly kind: "node"; readonly type: string; readonly value: TirOrdinaryNode }
  | { readonly kind: "role-node"; readonly type: string; readonly value: Exclude<TirTypedSyntax, { readonly kind: "ordinary" }> }
  | { readonly kind: "checked-node"; readonly type: string; readonly value: HirNode };

interface TirTypedField<Value> {
  readonly name: string;
  readonly read: (value: Value) => TirTypedWork;
}

export const scalarWork = (type: string, value: TirScalarValue): TirTypedWork => ({ kind: "scalar", type, value, reference: null });
export const referenceWork = (...[type, value]: ["n", NodeId] | ["l", LocalId] | ["t", TyId] | ["sig", SigId] | ["def", DefId]): TirTypedWork => {
  switch (type) {
    case "def": return { kind: "scalar", type, value, reference: { prefix: type, value } };
    case "n": return { kind: "scalar", type, value, reference: { prefix: type, value } };
    case "l": return { kind: "scalar", type, value, reference: { prefix: type, value } };
    case "t": return { kind: "scalar", type, value, reference: { prefix: type, value } };
    case "sig": return { kind: "scalar", type, value, reference: { prefix: type, value } };
  }
};
export const syntaxReference = (type: string, value: TirNode): TirTypedWork =>
  value.kind === "Parameter"
    ? throwInvariant({ owner: "ir-tir", query: null, origin: value.origin,
      message: "A Typed formal cannot be used as an ordinary syntax reference." })
    : { kind: "node", type, value };
export const roleSyntaxReference = (type: string, value: Exclude<TirTypedSyntax, { readonly kind: "ordinary" }>): TirTypedWork =>
  ({ kind: "role-node", type, value });
export const checkedSyntaxReference = (type: string, value: HirNode): TirTypedWork => ({ kind: "checked-node", type, value });
export const nullableWork = <T>(value: T | null, read: (value: T) => TirTypedWork): TirTypedWork =>
  value === null ? scalarWork("null", null) : read(value);
export const sequenceWork = <T>(type: string, value: readonly T[], read: (value: T) => TirTypedWork): TirTypedWork =>
  ({ kind: "sequence", type, value, length: value.length, element: position => {
    const actual = value[position];
    return actual === undefined ? null : read(actual);
  } });

export interface TirRecordVisitPlan<Value> {
  readonly write: (value: Value) => TirTypedRecordWork;
}

type TirSyntaxHeader = NodeHeader & { readonly kind: string };

export interface TirRecordFields<Value> {
  readonly field: (name: string, read: (value: Value) => TirTypedWork) => TirRecordFields<Value>;
  readonly finish: () => TirRecordVisitPlan<Value>;
}

export interface TirSyntaxFields<Value extends TirSyntaxHeader> {
  readonly syntaxHeader: (origin: TirRecordVisitPlan<TirNode["origin"]>, loc: TirRecordVisitPlan<TirNode["loc"]>) => TirSyntaxFields<Value>;
  readonly field: (name: string, read: (value: Value) => TirTypedWork) => TirSyntaxFields<Value>;
  readonly finish: () => (value: Value) => TirTypedRecordWork;
}

export interface TirVisitKernel {
  readonly defineRecord: <Value extends object>(label: string, selected: string | ((value: Value) => string),
    syntax: ((value: Value) => TirOrdinaryNode) | null, association: ((value: Value) => TirRecordAssociation) | null,
    fields: (value: TirRecordFields<Value>) => TirRecordVisitPlan<Value>) => TirRecordVisitPlan<Value>;
  readonly defineSyntaxRecord: <Value extends TirNode>(label: string, selected: string | ((value: Value) => string),
    syntax: (value: Value) => TirOrdinaryNode, association: ((value: Value) => TirRecordAssociation) | null,
    fields: (value: TirSyntaxFields<Value>) => (value: Value) => TirTypedRecordWork) => (value: Value) => TirTypedRecordWork;
  readonly defineRoleRecord: <Value extends TirSyntaxHeader>(label: "TirModuleRoot" | "TirReadyCallable" | "TirFormal",
    fields: (value: TirSyntaxFields<Value>) => (value: Value) => TirTypedRecordWork) => (value: Value) => TirTypedRecordWork;
  readonly pragmaArguments: (read: (value: PragmaArgument) => TirTypedWork) => TirRecordVisitPlan<PragmaArguments>;
}

export const unionRecord = <Value>(read: (value: Value) => TirTypedRecordWork): TirRecordVisitPlan<Value> => ({ write: read });

export const lazyRecord = <Value>(read: () => TirRecordVisitPlan<Value>): TirRecordVisitPlan<Value> => ({ write: value => read().write(value) });

const project = <Value extends object>(type: string, selected: string | ((value: Value) => string),
  syntax: ((value: Value) => TirOrdinaryNode) | null, association: ((value: Value) => TirRecordAssociation) | null,
  fields: readonly TirTypedField<Value>[]): ((value: Value) => TirTypedRecordWork) => value => ({
  kind: "record", type, value, label: typeof selected === "string" ? selected : selected(value),
  syntax: syntax === null ? null : syntax(value), association: association === null ? null : association(value),
  fields: () => fields.map(field => ({ name: field.name, work: field.read(value) })),
});

export const createTirVisitKernel = (): TirVisitKernel => {
  const defineRecord = <Value extends object>(label: string, selected: string | ((value: Value) => string),
    syntax: ((value: Value) => TirOrdinaryNode) | null, association: ((value: Value) => TirRecordAssociation) | null,
    fields: (value: TirRecordFields<Value>) => TirRecordVisitPlan<Value>): TirRecordVisitPlan<Value> => {
    const build = (prior: readonly TirTypedField<Value>[]): TirRecordFields<Value> => ({
      field: (name, read) => build([...prior, { name, read }]),
      finish: () => ({ write: project(label, selected, syntax, association, prior) }),
    });
    return fields(build([]));
  };
  const defineSyntax = <Value extends TirSyntaxHeader>(label: string, selected: string | ((value: Value) => string),
    syntax: ((value: Value) => TirOrdinaryNode) | null, association: ((value: Value) => TirRecordAssociation) | null,
    fields: (value: TirSyntaxFields<Value>) => (value: Value) => TirTypedRecordWork): ((value: Value) => TirTypedRecordWork) => {
    const build = (prior: readonly TirTypedField<Value>[]): TirSyntaxFields<Value> => {
      const finish = () => project(label, selected, syntax, association, prior);
      return {
        syntaxHeader: (origin, loc) => build([...prior,
          { name: "id", read: value => referenceWork("n", value.id) },
          { name: "origin", read: value => origin.write(value.origin) },
          { name: "parent", read: value => nullableWork(value.parent, actual => referenceWork("n", actual)) },
          { name: "flags", read: value => sequenceWork("[SyntaxFlag]", value.flags, actual => scalarWork("SyntaxFlag", actual)) },
          { name: "loc", read: value => loc.write(value.loc) },
        ]),
        field: (name, read) => build([...prior, { name, read }]),
        finish,
      };
    };
    return fields(build([]));
  };
  const defineSyntaxRecord: TirVisitKernel["defineSyntaxRecord"] = defineSyntax;
  const defineRoleRecord: TirVisitKernel["defineRoleRecord"] = (label, fields) => defineSyntax(label, label, null, null, fields);
  const pragmaArguments: TirVisitKernel["pragmaArguments"] = read => ({
    write: value => ({ kind: "record", type: "PragmaArguments", label: "PragmaArguments", value, syntax: null,
      association: null, fields: () => orderPragmaArguments(value).map(field => ({ name: field.name, work: read(field.value) })) }),
  });
  return { defineRecord, defineSyntaxRecord, defineRoleRecord, pragmaArguments };
};

export const finishTirVisitPlans = (bodyWork: TirRecordVisitPlan<TirBody>,
  nodeWork: (node: TirOrdinaryNode) => TirTypedRecordWork, roleWork: TirVisitPlans["roleWork"]): TirVisitPlans =>
  ({ bodyWork: bodyWork.write, nodeWork, roleWork });
