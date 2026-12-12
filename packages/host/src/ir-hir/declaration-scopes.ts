import type { InvariantFailure } from "../diag/contract.js";
import { requirePresent, throwInvariant } from "../diag/index.js";
import type { DefId, NodeId } from "../ids/contract.js";
import type { BindingScope, NominalDefinition } from "../ir-types/contract.js";
import type { CheckedPhase, ClassDeclaration, ClassExpression, DeriveDeclarationScopes, HirNode, InterfaceDeclaration, ModifierList,
  NodeList, ParameterDeclaration, Phase, ReadSyntaxBindingScope, SyntaxBindingPath, SyntaxNode, TypeParameterDeclaration } from "./contract.js";

interface Inherited {
  readonly available: readonly DefId[];
  readonly selfs: readonly DefId[];
  readonly members: { readonly owner: DefId; readonly node: NodeId; readonly params: readonly DefId[] } | null;
}

const NONE: Inherited = { available: [], selfs: [], members: null };
const EMPTY_SCOPE: BindingScope = { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] };
const PARENT_FIRST: InvariantFailure = { owner: "ir-hir", query: null, origin: null, message: "a node's parent is not before it in the node table" };

type ScopeDefinition<P extends Phase> = TypeParameterDeclaration<P> | ClassDeclaration<P> | ClassExpression<P> | InterfaceDeclaration<P>;
type ScopeAdmission = (work: number, records: number) => boolean;

const checkedScopeAdmission: ScopeAdmission = () => true;

function without(list: readonly DefId[], removed: readonly DefId[]): readonly DefId[] {
  const excluded = new Set(removed);
  return list.filter(parameter => !excluded.has(parameter));
}

function ownParameters<P extends Phase>(read: () => NodeList<TypeParameterDeclaration<P>> | null,
  definitionOf: (node: ScopeDefinition<P>) => DefId, admit: ScopeAdmission): readonly DefId[] | null {
  if (!admit(1, 1)) return null;
  const list = read();
  if (list === null) return [];
  if (!admit(1, 0)) return null;
  const nodes = list.nodes;
  const parameters: DefId[] = [];
  for (let position = 0; position < nodes.length; ++position) {
    if (!admit(1, 1)) return null;
    const node = requirePresent(nodes[position], PARENT_FIRST);
    parameters.push(definitionOf(node));
  }
  return parameters;
}

function staticMember<P extends Phase>(read: () => ModifierList<P> | null, admit: ScopeAdmission): boolean | null {
  if (!admit(1, 0)) return null;
  const modifiers = read();
  if (modifiers === null) return false;
  if (!admit(1, 0)) return null;
  const nodes = modifiers.nodes;
  for (let position = 0; position < nodes.length; ++position) {
    if (!admit(2, 0)) return null;
    if (nodes[position]?.kind === "StaticKeyword") return true;
  }
  return false;
}

function explicitThis<P extends Phase>(read: () => NodeList<ParameterDeclaration<P>>, admit: ScopeAdmission): boolean | null {
  if (!admit(3, 0)) return null;
  const first = read().nodes[0];
  if (first === undefined) return false;
  if (!admit(2, 0)) return null;
  const name = first.name;
  if (name.kind !== "Identifier") return false;
  if (!admit(1, 0)) return null;
  return name.text === "this";
}

function binder(inherited: Inherited, classFamily: readonly DefId[], own: readonly DefId[], selfs: readonly DefId[],
  available: readonly DefId[] = inherited.available): readonly [BindingScope, Inherited] {
  return [{ classParameters: classFamily, methodParameters: own, capturedParameters: without(available, classFamily), selfOwners: selfs },
    { available: [...available, ...own], selfs, members: null }];
}

function member(inherited: Inherited, isStatic: boolean, own: readonly DefId[], ownThis: boolean,
  context: NonNullable<Inherited["members"]>): readonly [BindingScope, Inherited] {
  const available = isStatic ? without(inherited.available, context.params) : inherited.available;
  const selfs = ownThis ? [] : isStatic ? inherited.selfs.filter(owner => owner !== context.owner) : inherited.selfs;
  return binder(inherited, isStatic ? [] : context.params, own, selfs, available);
}

function environmentAt<P extends Phase>(node: SyntaxNode<P>, inherited: Inherited, parent: BindingScope,
  definitionOf: (node: ScopeDefinition<P>) => DefId, admit: ScopeAdmission): readonly [BindingScope, Inherited] | null {
  if (!admit(2, 0)) return null;
  const context = inherited.members !== null && node.parent === inherited.members.node ? inherited.members : null;
  switch (node.kind) {
    case "SourceFile":
      return [EMPTY_SCOPE, NONE];
    case "ClassDeclaration": case "ClassExpression": case "InterfaceDeclaration": {
      const own = ownParameters<P>(() => node.typeParameters, definitionOf, admit);
      if (own === null || !admit(1 + inherited.available.length + own.length + inherited.selfs.length,
        6 + inherited.available.length + own.length + inherited.selfs.length)) return null;
      const owner = definitionOf(node);
      const selfs = [...inherited.selfs, owner];
      return [{ classParameters: own, methodParameters: [], capturedParameters: inherited.available, selfOwners: selfs },
        { available: [...inherited.available, ...own], selfs, members: { owner, node: node.id, params: own } }];
    }
    case "TypeAliasDeclaration": {
      const own = ownParameters<P>(() => node.typeParameters, definitionOf, admit);
      if (own === null || !admit(inherited.available.length + own.length, 6 + inherited.available.length + own.length)) return null;
      return [{ classParameters: own, methodParameters: [], capturedParameters: inherited.available, selfOwners: [] },
        { available: [...inherited.available, ...own], selfs: [], members: null }];
    }
    case "MethodDeclaration": case "Constructor": case "GetAccessor": case "SetAccessor": case "MethodSignature": case "CallSignature":
    case "ConstructSignature": case "IndexSignature": {
      const own = ownParameters<P>(() => node.typeParameters, definitionOf, admit);
      if (own === null) return null;
      if (context !== null) {
        const ownThis = explicitThis<P>(() => node.parameters, admit);
        if (ownThis === null) return null;
        const isStatic = node.kind !== "CallSignature" && node.kind !== "ConstructSignature"
          && staticMember<P>(() => node.modifiers, admit);
        if (isStatic === null || !admitMember(inherited, context, own.length, isStatic, admit)) return null;
        return member(inherited, isStatic, own, ownThis, context);
      }
      if (!admitBinder(inherited, own.length, admit)) return null;
      return binder(inherited, [], own, []);
    }
    case "PropertyDeclaration": case "PropertySignature": case "ClassStaticBlockDeclaration": {
      if (context === null) return [parent, inherited];
      const isStatic = node.kind === "ClassStaticBlockDeclaration" || staticMember<P>(() => node.modifiers, admit);
      if (isStatic === null || !admitMember(inherited, context, 0, isStatic, admit)) return null;
      return member(inherited, isStatic, [], false, context);
    }
    case "ArrowFunction": case "FunctionDeclaration": case "FunctionExpression": case "FunctionType": case "ConstructorType": {
      const own = ownParameters<P>(() => node.typeParameters, definitionOf, admit);
      if (own === null || !admitBinder(inherited, own.length, admit)) return null;
      return binder(inherited, [], own, node.kind === "ArrowFunction" ? inherited.selfs : []);
    }
    default:
      return [parent, inherited];
  }
}

function admitBinder(inherited: Inherited, own: number, admit: ScopeAdmission): boolean {
  return admit(2 * inherited.available.length + own, 8 + 2 * inherited.available.length + own);
}

function admitMember(inherited: Inherited, context: NonNullable<Inherited["members"]>,
  own: number, isStatic: boolean, admit: ScopeAdmission): boolean {
  const extra = context.params.length + (isStatic ? inherited.available.length + inherited.selfs.length : 0);
  return admit(extra, extra + (isStatic ? 3 : 0)) && admitBinder(inherited, own, admit);
}

export const readSyntaxBindingScope: ReadSyntaxBindingScope = <P extends Phase, Stop extends object>(path: SyntaxBindingPath<P>,
  admit: (work: number, records: number) => Stop | null) => {
  let stop: Stop | null = null;
  const pay: ScopeAdmission = (work, records) => (stop ??= admit(work, records)) === null;
  let previous: NodeId | null = null;
  let inherited = NONE;
  let scope = EMPTY_SCOPE;
  for (let position = 0; position < path.length; ++position) {
    if (!pay(3, 1)) break;
    const node = requirePresent(path.nodeAt(position), PARENT_FIRST);
    if (node.parent !== previous || position === 0 && node.kind !== "SourceFile") return throwInvariant(PARENT_FIRST);
    const reached = environmentAt<P>(node, inherited, scope, definition => path.definitionOf(definition.id), pay);
    if (reached === null) break;
    [scope, inherited] = reached;
    previous = node.id;
  }
  return stop === null ? { kind: "complete", value: scope } : { kind: "resource-stop", stop };
};

function environments(nodes: readonly HirNode[]): readonly BindingScope[] {
  const scopes: BindingScope[] = [];
  const passed: Inherited[] = [];
  const definitionOf = (node: ScopeDefinition<CheckedPhase>): DefId =>
    node.kind === "TypeParameter" ? node.tsonic.parameter.declaration : node.tsonic.definition;
  for (const node of nodes) {
    const parentScope = node.parent === null ? EMPTY_SCOPE : requirePresent(scopes[node.parent], PARENT_FIRST);
    const parentInherited = node.parent === null ? NONE : requirePresent(passed[node.parent], PARENT_FIRST);
    const [scope, below] = requirePresent(environmentAt<CheckedPhase>(node, parentInherited, parentScope,
      definitionOf, checkedScopeAdmission) ?? undefined, PARENT_FIRST);
    scopes.push(scope);
    passed.push(below);
  }
  return scopes;
}

const CLASS_FACETS: NominalDefinition = { kind: "declared", facets: ["instance", "value"] };
const INTERFACE_INSTANCE: NominalDefinition = { kind: "declared", facets: ["instance"] };
const ENUM_INSTANCE: NominalDefinition = { kind: "enum", facets: ["instance"] };

export const deriveDeclarationScopes: DeriveDeclarationScopes = (module, nodes) => {
  if (nodes[0] !== module.tree)
    return throwInvariant({ owner: "ir-hir", query: null, origin: null, message: "the node table given with the module is not the module's own" });
  const scopes = environments(nodes);
  const declarations = new Map<DefId, NodeId>([[module.tree.tsonic.definition, module.tree.id]]);
  for (const item of module.items) declarations.set(item.definition, item.node);
  return {
    module,
    bindingScopeOf: definition => {
      const node = declarations.get(definition);
      return node === undefined ? null : scopes[node] ?? null;
    },
    nominalOf: definition => {
      const node = declarations.get(definition);
      const selected = node === undefined ? undefined : nodes[node];
      if (selected?.kind === "ClassDeclaration" || selected?.kind === "ClassExpression")
        return selected.tsonic.definition === definition ? CLASS_FACETS : null;
      return selected?.kind === "InterfaceDeclaration" ? INTERFACE_INSTANCE : selected?.kind === "EnumDeclaration" ? ENUM_INSTANCE
        : selected?.kind === "TypeAliasDeclaration" ? { kind: "alias", parameterCount: selected.typeParameters?.nodes.length ?? 0 } : null;
    },
  };
};
