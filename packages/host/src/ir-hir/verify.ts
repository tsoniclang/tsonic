import type { Violation } from "../diag/contract.js";
import type { BodyId, DefId, ItemNodeRef, ModuleId, NodeId, SigId, SourceNodeRef, TyId } from "../ids/contract.js";
import type { ExactRational, LiteralTypeValue, LiteralValue } from "../ir-types/contract.js";
import { encodeDefId, encodeKey } from "../ids/index.js";
import { bindingVectorKey, memberStorageData } from "../ir-types/index.js";
import type { ArrowFunction, AwaitExpression, BinaryOperatorOf, CapturedFact, CheckedFieldSelector, CheckedPhase, CompoundAssignmentOperatorOf, DeclarationKind, ForInStatement, ForOfStatement, HirApplication, HirBinaryOperator, HirBody, HirCandidateList, HirModule, HirNode, HirRule, HirSite, HirUnaryOperator, HirVerificationContext, PrefixOperatorOf, ShortCircuitOperatorOf, SpreadElement, TypeNode, VerifyHir, YieldExpression } from "./contract.js";
import type { HirDataRoot, HirInventory, HirNodeEntry, HirReport } from "./verify-syntax.js";
import { walkHirData } from "./verify-syntax.js";
import { checkedPromiseCompletionOf } from "./promise-completion.js";
import { hirBodyData, hirDiagnosticsData, hirItemsData, hirModuleBindingData, hirModuleExportData, hirNodeData, hirObligationsData } from "./text-data.js";
import { createHirIdentityPaths, hirLexicalBodyRanges, localSourceEntry, localSourceNode, sourceNodeExists, sourceNodeData, validHirIndex, verifyBindingVectors, verifyHirReferences } from "./verify-bindings.js";
import type { HirBindingRequest, HirIdentityPaths } from "./verify-bindings.js";
import { createHirSchema, verifyHirCaptures, verifyHirPlaces } from "./verify-captures.js";
import type { HirCaptureReaders } from "./verify-captures.js";
import { syntaxChildEdges } from "./children.js";
import { checkedParameterHeadersOf, hasOverloadEndpoints, readCallableTypeSignature, selectedEndpointRoleFaults } from "./endpoints.js";
import { verifyExportBindings } from "./verify-export-bindings.js";
import { hirChildPath, hirDataPathText, unparenthesizedExpression } from "./walk.js";
import type { HirDataPath } from "./walk.js";
import type { HirIteration, HirIterationAtom, HirIteratorCall, HirIteratorExecution, HirIteratorRead, InferredStorageBound, InferredStorageCandidate } from "./contract.js";
import { collectInferredStorageSources } from "./storage-inputs.js";
import { checkedIterationOwnerOf } from "./storage.js";
import { checkedLayoutConstructionOf, checkedLayoutGeometryOf, readLayoutSelector } from "./layout.js";

type NodeFrame = (
  | { readonly kind: "enter"; readonly node: HirNode; readonly parent: HirNodeEntry | null; readonly path: HirDataPath; readonly member: boolean }
  | { readonly kind: "leave"; readonly node: HirNode; readonly entry: HirNodeEntry | null }
) & { readonly next: NodeFrame | null };

export function createHirInventory(module: HirModule): HirInventory {
  const nodes: HirNode[] = [];
  const entries: HirNodeEntry[] = [];
  const entriesByNode = new Map<HirNode, HirNodeEntry>();
  const nodesById = new Map<number, HirNode>();
  const entriesById = new Map<number, HirNodeEntry>();
  const receivers: { readonly access: HirNodeEntry; readonly expression: HirNodeEntry }[] = [];
  const recordReceiver = (parent: HirNodeEntry | null, child: HirNodeEntry): void => {
    if (parent !== null && (parent.node.kind === "PropertyAccessExpression" || parent.node.kind === "ElementAccessExpression") &&
      parent.node.expression === child.node) receivers.push({ access: parent, expression: child });
  };
  const starts = new Map<HirNode, number>();
  const ends = new Map<HirNode, number>();
  const parents = new Map<HirNode, HirNode | null>();
  const owners = new Map<HirNode, HirBody>();
  const itemOwners = new Map<HirNode, DefId>();
  const itemDefinitions = new Map<NodeId, DefId>();
  for (const item of module.items) if (!itemDefinitions.has(item.node)) itemDefinitions.set(item.node, item.definition);
  const definitionAt = (node: NodeId): DefId | undefined => itemDefinitions.get(node);
  const bodies = new Map<BodyId, HirBody>();
  const roots = new Map<HirNode, HirBody>();
  const headerOwners = new Map<HirNode, HirBody>();
  const bodyParents = new Map<HirBody, HirBody | null>();
  const repeated: HirNodeEntry[] = [];
  const active = new Set<HirNode>();
  const outside = new Set<HirNode>();
  for (const body of module.bodies) {
    if (!bodies.has(body.body)) bodies.set(body.body, body);
    if (!roots.has(body.root)) roots.set(body.root, body);
  }
  const bodyRoots = module.bodies.reduceRight<NodeFrame | null>((next, body, index) => ({
    kind: "enter", node: body.root, parent: null, member: false,
    path: hirChildPath({ parent: null, field: "bodies" }, [index, "root"]), next,
  }), null);
  let pending: NodeFrame | null = { kind: "enter", node: module.tree, parent: null, member: true,
    path: { parent: null, field: "tree" }, next: bodyRoots };
  while (pending !== null) {
    const frame: NodeFrame = pending;
    pending = pending.next;
    if (frame.kind === "leave") {
      active.delete(frame.node);
      if (frame.entry === null) continue;
      frame.entry.end = nodes.length;
      ends.set(frame.entry.node, nodes.length);
      const parent = frame.entry.parent;
      if (parent !== null && parent.sourceBody === frame.entry.sourceBody) {
        parent.required[0] += frame.entry.required[0];
        parent.required[1] += frame.entry.required[1];
        parent.required[2] += frame.entry.required[2];
      }
      continue;
    }
    if (active.has(frame.node)) throw new TypeError(`Syntax child cycle at ${hirDataPathText(frame.path)}`);
    const previous = entriesByNode.get(frame.node);
    if (previous !== undefined) {
      if (frame.member) { repeated.push(previous); recordReceiver(frame.parent, previous); }
      continue;
    }
    if (!frame.member) {
      if (outside.has(frame.node)) continue;
      outside.add(frame.node);
      active.add(frame.node);
      pending = syntaxChildEdges(frame.node).reduceRight<NodeFrame | null>((next, child) => ({
        kind: "enter", node: child.node, parent: null, member: false,
        path: hirChildPath(frame.path, child.fields), next,
      }), { kind: "leave", node: frame.node, entry: null, next: pending });
      continue;
    }
    const declaredBody = roots.get(frame.node);
    const inheritedBody = frame.parent === null ? null : frame.parent.body;
    const body = declaredBody ?? inheritedBody;
    const sourceBody = declaredBody ?? headerOwners.get(frame.node) ?? frame.parent?.sourceBody ?? null;
    const item = itemDefinitions.get(frame.node.id) ?? (frame.parent === null ? module.tree.tsonic.definition : frame.parent.item);
    if (declaredBody !== undefined) bodyParents.set(declaredBody, inheritedBody);
    const entry: HirNodeEntry = { node: frame.node, ordinal: nodes.length, parent: frame.parent, body, sourceBody, item,
      source: sourceBody === null ? { kind: "item", value: { owner: item, node: frame.node.id } } :
        { kind: "body", value: { body: sourceBody.body, node: frame.node.id } }, end: nodes.length,
      required: [Number(writeFitOf(frame.node) !== null), Number(operationOf(frame.node) !== null),
        Number(frame.node.kind === "ElementAccessExpression")] };
    entriesByNode.set(frame.node, entry);
    active.add(frame.node);
    entries.push(entry);
    recordReceiver(frame.parent, entry);
    starts.set(frame.node, nodes.length);
    parents.set(frame.node, frame.parent === null ? null : frame.parent.node);
    itemOwners.set(frame.node, item);
    nodes.push(frame.node);
    if (!nodesById.has(frame.node.id)) {
      nodesById.set(frame.node.id, frame.node);
      entriesById.set(frame.node.id, entry);
    }
    if (body !== null) owners.set(frame.node, body);
    const annotation = frame.node.tsonic;
    if (annotation !== null && "body" in annotation && annotation.body !== null) {
      const execution = bodies.get(annotation.body);
      if (execution !== undefined && execution.params.length !== 0) {
        const headers = checkedParameterHeadersOf(frame.node, execution, definitionAt);
        if (headers !== null) for (const header of headers) headerOwners.set(header, execution);
      }
    }
    const following: NodeFrame = { kind: "leave", node: frame.node, entry, next: pending };
    pending = syntaxChildEdges(frame.node).reduceRight<NodeFrame | null>((next, child) => ({
      kind: "enter", node: child.node, parent: entry, member: true, path: hirChildPath(frame.path, child.fields), next,
    }), following);
  }
  return { nodes: (nodes), entries: (entries), nodesById, entriesById, receivers: (receivers),
    starts, ends, parents, owners, itemOwners, bodies, bodyParents,
    repeated: (repeated) };
}

function containsHirNode(outer: HirNodeEntry, inner: HirNodeEntry): boolean {
  return inner.ordinal >= outer.ordinal && inner.ordinal < outer.end;
}


function validRange(start: number, end: number): boolean {
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 &&
    !Object.is(start, -0) && !Object.is(end, -0) && end >= start;
}

function syntaxViolations(module: HirModule, inventory: HirInventory, context: HirVerificationContext, report: HirReport): void {
  inventory.entries.forEach(entry => {
    const { node, ordinal, parent, body } = entry;
    const site: HirSite = { kind: "node", node: entry.source };
    if (!Object.is(node.id, ordinal)) report("node-dense-preorder", site, "id must equal module preorder position");
    if (!Object.is(node.parent, parent === null ? null : parent.node.id)) report("lexical-parent", site, "parent must be the actual syntactic parent");
    if (node.origin.module !== module.module) report("module-owner", site, "origin must name this module");
    if (!validRange(node.loc.pos, node.loc.end)) report("origin-range", site, "invalid syntax range");
    if (!validHirIndex(node.origin.length) || !validRange(node.origin.start, node.origin.start + node.origin.length))
      report("origin-range", site, "invalid origin range");
    if (body !== null && (node.loc.pos < body.root.loc.pos || node.loc.end > body.root.loc.end))
      report("node-in-body-range", site, "syntax must remain inside its body root range");
    if (node.kind === "LiteralType" && node.literal.kind === "PrefixUnaryExpression" &&
      ((node.literal.operator !== "PlusToken" && node.literal.operator !== "MinusToken") ||
        (node.literal.operand.kind !== "NumericLiteral" && node.literal.operand.kind !== "BigIntLiteral")))
      report("literal-type-child", site, "literal unary child requires a numeric literal and unary plus or minus");
    if (node.kind === "ExpressionWithTypeArguments" && parent?.node.kind === "HeritageClause") {
      const owner = parent.parent?.node;
      if ((owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression" && owner?.kind !== "InterfaceDeclaration")
        || node.tsonic.role !== "heritage") {
        report("definition-reference", site, "a heritage occurrence must belong to its actual checked declaration and clause");
        return;
      }
      const { type, declarations } = node.tsonic;
      if (type.kind !== declarations.kind) {
        report("definition-reference", site, "a heritage occurrence must retain both actual checked facts");
        return;
      }
      const source = context.nodeOf(entry.source);
      const original = source?.kind === "ExpressionWithTypeArguments" && source.tsonic.role === "heritage" ? source.tsonic.type : null;
      const errored = (fact: typeof type) => fact.kind === "unavailable" && fact.reason === "checker-error";
      if (errored(type) || original !== null && errored(original)) {
        const matches = (fact: typeof type | typeof declarations): boolean => {
          if (original?.kind !== "unavailable" || original.reason !== "checker-error" || fact.kind !== "unavailable"
            || fact.reason !== "checker-error" || original.causes.length === 0 || fact.causes.length !== original.causes.length) return false;
          return fact.causes.every((cause, position) => {
            const expected = original.causes[position];
            return cause.kind === "diagnostic" && cause.diagnostic.kind === "checker"
              && expected?.kind === "diagnostic" && expected.diagnostic.kind === "checker"
              && cause.diagnostic.diagnostic.module === expected.diagnostic.diagnostic.module
              && cause.diagnostic.diagnostic.index === expected.diagnostic.diagnostic.index;
          });
        };
        if (!matches(type) || !matches(declarations))
          report("definition-reference", site, "an unavailable heritage occurrence must retain its original checker cause");
      }
      if (type.kind === "available" && declarations.kind === "available") {
        const name = node.expression;
        const resolution = name.kind === "Identifier" && name.tsonic.role === "type-name" ? name.tsonic.resolution : null;
        const actual = context.types.terms[type.value];
        const targets = declarations.value;
        if (targets.length === 0 || resolution?.kind !== "declarations" || targets.some(target => !resolution.definitions.includes(target))
          || actual?.kind === "declared" && (actual.facet !== "instance" || targets.length !== 1 || targets[0] !== actual.definition)
          || actual?.kind === "alias-application" && (targets.length !== 1 || targets[0] !== actual.declaration)
          || actual?.kind === "merged-interface" && (targets.length !== actual.definitions.length
            || targets.some((target, position) => target !== actual.definitions[position])))
          report("definition-reference", site, "a heritage occurrence must retain its actual checked type and declaration group");
        else if (actual?.kind === "declared" || actual?.kind === "alias-application") {
          const written = node.typeArguments?.nodes ?? [];
          if (written.length > actual.arguments.length || written.some((argument, position) => {
            const selected = argument.tsonic.type;
            return selected.kind === "available" && selected.value !== actual.arguments[position];
          })) report("type-reference", site, "a heritage occurrence must retain its actual authored type arguments");
        }
      }
    }
  });
  for (const entry of inventory.repeated)
    report("node-dense-preorder", { kind: "node", node: entry.source }, "syntax node occurs more than once");
}

function declarationViolations(module: HirModule, inventory: HirInventory, paths: HirIdentityPaths, report: HirReport): void {
  const seen = new Set<string>();
  const definitions = new Set<DefId>([module.tree.tsonic.definition, ...module.items.map(item => item.definition)]);
  let definitionsByNode: ReadonlyMap<NodeId, DefId> | null = null;
  let layoutParents: Set<DefId> | null = null;
  let previous: string | null = null;
  for (const item of module.items) {
    const site: HirSite = { kind: "definition", definition: item.definition };
    if (seen.has(item.definition)) report("definition-unique", site, "definition occurs more than once");
    seen.add(item.definition);
    if (previous !== null && item.definition <= previous) report("stable-order", site, "definitions must be in identity order");
    previous = item.definition;
    const path = paths.definitionPathOf(item.definition);
    if (path.kind === "known" && path.value.module !== module.module) report("module-owner", site, "definition must belong to this module");
    const node = inventory.nodesById.get(item.node);
    if (node === undefined) { report("node-reference", site, "definition node does not exist"); continue; }
    const metadata = node.tsonic;
    if (node.kind === "ModuleDeclaration") {
      definitionsByNode ??= new Map(module.items.map(member => [member.node, member.definition]));
      const selected: DefId[] = [];
      const member = (child: HirNode): void => {
        const identity = definitionsByNode?.get(child.id);
        if (identity !== undefined) selected.push(identity);
      };
      const body = node.body;
      if (body?.kind === "ModuleDeclaration") member(body);
      else if (body?.kind === "ModuleBlock") for (const statement of body.statements.nodes) {
        if (statement.kind === "VariableStatement") for (const declaration of statement.declarationList.declarations.nodes) member(declaration);
        else member(statement);
      }
      if (selected.length !== node.tsonic.members.length || selected.some((definition, position) => node.tsonic.members[position] !== definition))
        report("definition-reference", site, "a namespace must retain exactly its own ordered checked declarations");
    }
    if (node.kind === "ClassDeclaration" || node.kind === "ClassExpression") {
      definitionsByNode ??= new Map(module.items.map(member => [member.node, member.definition]));
      let position = 0;
      let same = true;
      for (const member of node.members.nodes) {
        if (member.kind === "SemicolonClassElement") continue;
        const identity = definitionsByNode.get(member.id);
        if (identity === undefined || identity !== node.tsonic.members[position] || member.tsonic.parent !== item.definition
          || inventory.entriesById.get(member.id)?.parent?.node !== node) same = false;
        position += 1;
      }
      if (!same || position !== node.tsonic.members.length)
        report("definition-reference", site, "a class must retain exactly its own ordered checked members");
    }
    if (node.kind === "CallExpression") {
      const capture = checkedLayoutConstructionOf(node);
      const actual = inventory.entriesById.get(item.node);
      const parent = actual?.parent?.item;
      const owns = capture !== null && actual?.sourceBody !== null && actual?.sourceBody !== undefined &&
        capture.occurrence.kind === "body" && capture.occurrence.value.body === actual.sourceBody.body
        && capture.occurrence.value.node === node.id && !Object.is(parent, item.definition);
      if (!owns) report("definition-reference", site, "a layout definition must retain its actual checked constructor occurrence");
      if (owns && parent !== undefined) (layoutParents ??= new Set()).add(parent);
      if (parent !== undefined && path.kind === "known" && (path.value.segments.length === 0
        || path.value.segments.at(-1)?.name !== "" || encodeDefId({ module: path.value.module,
          segments: path.value.segments.slice(0, -1) }) !== parent))
        report("definition-parent", site, "a layout definition belongs in the actual enclosing declaration's unnamed sibling sequence");
    }
    const directDefinition = metadata !== null && "definition" in metadata && typeof metadata.definition === "string"
      ? metadata.definition : metadata !== null && "declaration" in metadata && typeof metadata.declaration !== "string" &&
        metadata.declaration !== null && metadata.declaration.kind === "definition" ? metadata.declaration.definition : null;
    if (!declarationKinds.some(kind => kind === node.kind) || node.kind === "VariableDeclaration" && !("declaration" in node.tsonic)
      || (directDefinition !== null && directDefinition !== item.definition))
      report("definition-reference", site, "declaration entry must match its actual node definition");
    if (metadata !== null && "parent" in metadata) {
      const parent = metadata.parent;
      if (parent !== null && !definitions.has(parent))
        report("definition-parent", site, "declaration parent must exist in this module");
      if (path.kind === "known") {
        const parentPath = parent === null ? null : paths.definitionPathOf(parent);
        if (parentPath !== null && parentPath.kind === "known" &&
          (parentPath.value.module !== path.value.module || parentPath.value.segments.length >= path.value.segments.length ||
            encodeDefId({ module: path.value.module,
              segments: path.value.segments.slice(0, parentPath.value.segments.length) }) !== parent))
          report("definition-parent", site, "declaration parent must be a proper definition path prefix");
      }
    }
  }
  if (layoutParents !== null) {
    const unnamed = new Map<DefId, number>();
    for (const entry of inventory.entries) {
      const parent = entry.parent?.item;
      if (parent === undefined || parent === entry.item || !layoutParents.has(parent)) continue;
      const path = paths.definitionPathOf(entry.item);
      if (path.kind !== "known") continue;
      const segment = path.value.segments.at(-1);
      if (segment?.name !== "") continue;
      const ordinal = unnamed.get(parent) ?? 0;
      unnamed.set(parent, ordinal + 1);
      if (checkedLayoutConstructionOf(entry.node) !== null && segment.ordinal !== ordinal)
        report("definition-reference", { kind: "definition", definition: entry.item },
          "a layout definition retains its exact authored unnamed sibling ordinal");
    }
  }
}

const declarationKinds: readonly DeclarationKind[] = ([
  "VariableDeclaration", "Parameter", "BindingElement", "MissingDeclaration", "FunctionDeclaration", "ClassDeclaration",
  "ClassExpression", "InterfaceDeclaration", "TypeAliasDeclaration", "JSTypeAliasDeclaration", "EnumMember", "EnumDeclaration",
  "ExportAssignment", "NamespaceExport",
  "CallSignature", "ConstructSignature", "Constructor", "GetAccessor", "SetAccessor", "IndexSignature",
  "MethodSignature", "MethodDeclaration", "PropertySignature", "PropertyDeclaration", "SemicolonClassElement", "ClassStaticBlockDeclaration",
  "NoSubstitutionTemplateLiteral", "BinaryExpression", "ArrowFunction", "FunctionExpression", "CallExpression", "ObjectLiteralExpression",
  "SpreadAssignment", "PropertyAssignment", "ShorthandPropertyAssignment", "MappedType", "TypeLiteral", "NamedTupleMember", "FunctionType",
  "ConstructorType", "JsxAttributes", "JsxAttribute", "JSDocSignature", "SourceFile", "ModuleDeclaration",
  "TypeParameter", "JSDocTypeLiteral",
]);

interface HirCandidateArena {
  readonly body: HirBody;
  readonly lists: readonly HirCandidateList[];
}

function quotedLayoutCall(inventory: HirInventory, quote: HirNode): Extract<HirNode, { readonly kind: "CallExpression" }> | null {
  if (quote.kind !== "ObjectLiteralExpression" && quote.kind !== "ArrayLiteralExpression" || quote.tsonic.role !== "layout-quote")
    return null;
  const admitted = inventory.entriesById.get(quote.tsonic.call.node);
  const source = inventory.entriesById.get(quote.id);
  if (admitted === undefined || source?.node !== quote || source.sourceBody !== admitted.sourceBody
    || admitted.sourceBody?.body !== quote.tsonic.call.body) return null;
  const call = admitted.node;
  if (call.kind !== "CallExpression" || call.arguments.nodes.length !== 1) return null;
  const descriptor = call.arguments.nodes[0];
  const captured = checkedLayoutConstructionOf(call);
  if (captured === null || descriptor?.kind !== "ObjectLiteralExpression" ||
    inventory.parents.get(descriptor) !== call || descriptor.tsonic.role !== "layout-quote" ||
    descriptor.tsonic.call.body !== quote.tsonic.call.body || descriptor.tsonic.call.node !== call.id) return null;
  if (quote.kind === "ObjectLiteralExpression") return descriptor === quote ? call : null;
  const property = inventory.parents.get(quote);
  return captured.kind === "value" && property?.kind === "PropertyAssignment" && property.initializer === quote
    && (property.name.kind === "Identifier" || property.name.kind === "StringLiteral") && property.name.text === "fields"
    && inventory.parents.get(property) === descriptor ? call : null;
}

function checkedFieldSelectorOwnsSyntax(inventory: HirInventory, arrow: ArrowFunction<CheckedPhase>, selector: CheckedFieldSelector): boolean {
  const authored = readLayoutSelector<CheckedPhase, never>(arrow, () => null);
  if (authored.kind !== "complete") return false;
  const at = inventory.entriesById.get(arrow.id);
  const call = inventory.entriesById.get(selector.call.node);
  const { formal, access, receiver } = authored.value;
  if (call?.node.kind !== "CallExpression" || at?.node !== arrow || at.sourceBody === null || call.sourceBody !== at.sourceBody
    || selector.call.body !== at.sourceBody.body || selector.selection.body !== at.sourceBody.body || selector.selection.node !== access.id
    || formal.id !== selector.formal.node || inventory.entriesById.get(formal.id)?.item !== selector.formal.owner
    || formal.tsonic.declaration.kind !== "definition" || formal.tsonic.declaration.definition !== selector.formal.owner
    || formal.tsonic.parent !== selector.definition || receiver.tsonic.role !== "value" || access.tsonic.role !== "value"
    || receiver.tsonic.resolution.kind !== "declarations" || receiver.tsonic.resolution.definitions.length !== 1
    || receiver.tsonic.resolution.definitions[0] !== selector.formal.owner
    || receiver.tsonic.value.views.read.kind !== "available" || receiver.tsonic.value.views.read.value !== selector.ownerType
    || access.tsonic.value.views.read.kind !== "available" || access.tsonic.value.views.read.value !== selector.valueType
    || access.tsonic.accessor.kind !== "available" || access.tsonic.accessor.value !== null
    || access.name.kind !== "Identifier" || access.name.tsonic.role !== "property-name" || access.name.tsonic.key.kind !== "available"
    || access.tsonic.origins.kind !== "available" || selector.member.primary === null
    || !selector.member.selectedDeclarations.includes(selector.member.primary)
    || !access.tsonic.origins.value.some(origin => origin.kind === "declared" && origin.declaration === selector.member.primary)
    || encodeKey(memberStorageData(selector.member)) !== encodeKey(memberStorageData({ ...selector.member,
      key: access.name.tsonic.key.value, origins: access.tsonic.origins.value }))) return false;
  const observation = call.node.tsonic.observation;
  if (observation.kind === "available" && observation.value?.operation === "field-offset") {
    const selected = observation.value.selector;
    return call.node.arguments.nodes.length === 2 && call.node.arguments.nodes[1] === arrow
      && selected?.kind === "body" && selected.value.body === at.sourceBody.body && selected.value.node === arrow.id;
  }
  const capture = checkedLayoutConstructionOf(call.node);
  const property = inventory.parents.get(arrow);
  return capture?.kind === "field" && capture.selector.kind === "body" && capture.selector.value.body === at.sourceBody.body
    && capture.selector.value.node === arrow.id && property?.kind === "PropertyAssignment" && property.initializer === arrow
    && (property.name.kind === "Identifier" || property.name.kind === "StringLiteral") && property.name.text === "select"
    && call.node.arguments.nodes.length === 1 && inventory.parents.get(property) === call.node.arguments.nodes[0];
}

function bodyViolations(module: HirModule, inventory: HirInventory, paths: HirIdentityPaths, report: HirReport): readonly HirCandidateArena[] {
  const arenas: HirCandidateArena[] = [];
  const lexicalRanges = hirLexicalBodyRanges(module, inventory, paths);
  const lexicalBodies = new Map<BodyId, typeof lexicalRanges[number]>();
  for (const range of lexicalRanges) if (!lexicalBodies.has(range.body.body)) lexicalBodies.set(range.body.body, range);
  const definitions = new Set<DefId>([module.tree.tsonic.definition, ...module.items.map(item => item.definition)]);
  const seen = new Set<BodyId>();
  const actualNested = new Map<HirBody, BodyId[]>();
  for (const [body, parent] of inventory.bodyParents) {
    if (parent === null) continue;
    const previous = actualNested.get(parent);
    if (previous === undefined) actualNested.set(parent, [body.body]);
    else previous.push(body.body);
  }
  let previousBody: BodyId | null = null;
  for (const inner of lexicalRanges) {
    const body = inner.body;
    const site: HirSite = { kind: "body", body: body.body };
    if (seen.has(body.body)) report("body-unique", site, "body occurs more than once");
    seen.add(body.body);
    if (previousBody !== null && body.body <= previousBody) report("stable-order", site, "bodies must be in identity order");
    previousBody = body.body;
    const path = paths.bodyPathOf(body.body);
    if (path.kind === "known" && path.value.owner !== body.owner || !definitions.has(body.owner) ||
      !inventory.starts.has(body.root) || inventory.owners.get(body.root) !== body)
      report("body-owner", site, "body identity, owner and actual module subtree must agree");
    if (path.kind === "known" && path.value.role === "layout-operand") {
      const parent = inventory.parents.get(body.root);
      const property = parent?.kind === "PropertyAssignment" && parent.initializer === body.root
        || parent?.kind === "ShorthandPropertyAssignment" && parent.name === body.root ? parent : null;
      const descriptor = property === null ? undefined : inventory.parents.get(property);
      const call = descriptor == null ? null : quotedLayoutCall(inventory, descriptor);
      const name = property?.name;
      const operand = call === null || name?.kind !== "Identifier" && name?.kind !== "StringLiteral"
        ? null : checkedLayoutGeometryOf(call, name.text);
      if (operand?.kind !== "body" || operand.value.body !== body.body || operand.value.node !== body.root.id ||
        path.value.ordinal !== body.root.id || inventory.bodyParents.get(body)?.owner !== body.owner ||
        body.params.length !== 0 || body.suspension !== null)
        report("body-owner", site, "a private layout operand must retain the actual named geometry slot and enclosing declaration");
    }
    const nested = actualNested.get(body) ?? [];
    if (body.nestedBodies.length !== nested.length || body.nestedBodies.some((identity, ordinal) => identity !== nested[ordinal]))
      report("body-owner", site, "nested bodies must be the actual direct body roots in preorder");
    const captured = new Map<BodyId, Set<number>>();
    for (const reference of body.captures) {
      const previous = captured.get(reference.body);
      if (previous === undefined) captured.set(reference.body, new Set([reference.local]));
      else previous.add(reference.local);
    }
    const parameterLocals: number[] = [];
    for (const [ordinal, local] of body.locals.entries()) {
      if (local === undefined) {
        report("local-dense", site, "local id must equal its declaration position");
        continue;
      }
      if (!Object.is(local.id, ordinal)) report("local-dense", site, "local id must equal its declaration position");
      if (local.role === "parameter") parameterLocals.push(local.id);
      if (local.role === "iteration") {
        const declaration = localSourceNode(local.declaration, module, inventory, paths);
        const production = declaration?.kind === "VariableDeclaration"
          ? checkedIterationOwnerOf(declaration, { body: body.body, local: local.id },
            node => localSourceNode(node, module, inventory, paths), () => null)
          : null;
        if (production?.kind !== "complete" || production.value === null)
          report("protocol-kind", site, "an iteration local must retain its actual authored binding slot");
      }
      if (local.role === "capture") {
        if (local.capturedFrom === null || !captured.get(local.capturedFrom.body)?.has(local.capturedFrom.local))
          report("capture-owner", site, "capture local must name a declared outer capture");
      } else if (local.capturedFrom !== null) report("capture-owner", site, "noncapture local cannot have capturedFrom");
    }
    if (parameterLocals.length !== body.params.length || body.params.some((parameter, ordinal) =>
      !Object.is(parameter.local, parameterLocals[ordinal])))
      report("parameter-order", site, "parameters must name every parameter local in declaration order");
    body.params.forEach((parameter, ordinal) => {
      if ((parameter.role === "this" && ordinal !== 0) || (parameter.role === "rest" && ordinal !== body.params.length - 1))
        report("parameter-order", site, "this must be first and rest must be last");
      if (parameter.initializer !== null) {
        const initializer = inventory.bodies.get(parameter.initializer);
        const identity = paths.bodyPathOf(parameter.initializer);
        if (initializer === undefined || initializer.owner !== parameter.declaration || identity.kind !== "known" ||
          identity.value.role !== "default-argument") report("body-owner", site, "parameter initializer must be its own default-argument body");
      }
    });
    const captureKeys = new Set<string>();
    for (const capture of body.captures) {
      const key = `${capture.body.length}:${capture.body}:${capture.local}`;
      const outer = lexicalBodies.get(capture.body);
      if (captureKeys.has(key) || outer === undefined || outer.body === body ||
        inner.start < outer.start || inner.start >= outer.end)
        report("capture-owner", site, "capture must name one distinct enclosing body's local");
      captureKeys.add(key);
      if (outer !== undefined && (!Number.isSafeInteger(capture.local) || capture.local < 0 ||
        Object.is(capture.local, -0) || outer.body.locals[capture.local] === undefined))
        report("local-reference", site, "capture local does not exist in its named body");
    }
    const scopes = new Map<number, typeof body.scopes[number]>();
    for (const scope of body.scopes) scopes.set(scope.node, scope);
    let previousScope = -1;
    for (const scope of body.scopes) {
      const node = inventory.entriesById.get(scope.node);
      if (scope.node <= previousScope) report("stable-order", site, "scopes must be distinct and in preorder");
      previousScope = scope.node;
      if (node === undefined || node.body !== body) report("node-reference", site, "scope must name a node of this body");
      if (scope.parent !== null) {
        const parent = scopes.get(scope.parent);
        const parentNode = inventory.entriesById.get(scope.parent);
        if (parent === undefined || parentNode === undefined || node === undefined || parent.node >= scope.node ||
          !containsHirNode(parentNode, node)) report("scope-parent", site, "scope parent must be an earlier enclosing scope");
      }
    }
    const lists: HirCandidateList[] = [];
    for (const [ordinal, list] of body.candidateLists.entries()) {
      if (list === undefined) {
        report("candidate-list-dense", site, "candidate list id must equal its arena position");
        continue;
      }
      lists.push(list);
      if (!Object.is(list.id, ordinal)) report("candidate-list-dense", site, "candidate list id must equal its arena position");
      let previousCandidate = -1;
      for (const candidate of list.candidates) {
        if (!Number.isSafeInteger(candidate.ordinal) || candidate.ordinal < 0 || Object.is(candidate.ordinal, -0) || candidate.ordinal <= previousCandidate)
          report("candidate-original-order", site, "candidate ordinals must retain distinct original order");
        previousCandidate = candidate.ordinal;
      }
    }
    arenas.push({ body, lists });
  }
  return arenas;
}

function verificationRoots(module: HirModule, inventory: HirInventory): readonly HirDataRoot[] {
  const moduleSite: HirSite = { kind: "module", module: module.module };
  const roots: HirDataRoot[] = [
    { work: hirItemsData(module.items), site: moduleSite, node: null, body: null },
    { work: hirDiagnosticsData(module.checkerDiagnostics), site: moduleSite, node: null, body: null },
    { work: hirObligationsData(module.obligations), site: moduleSite, node: null, body: null },
  ];
  for (const entry of module.exports) roots.push({ work: hirModuleExportData(entry), site: moduleSite, node: null, body: null });
  for (const binding of module.bindings) roots.push({ work: hirModuleBindingData(binding), site: moduleSite, node: null, body: null });
  for (const entry of inventory.entries) roots.push({ work: hirNodeData(entry.node),
    site: { kind: "node", node: entry.source }, node: entry.node, body: entry.body });
  for (const body of module.bodies) roots.push({ work: hirBodyData(body),
    site: { kind: "body", body: body.body }, node: null, body });
  return roots;
}

type HirProtocolNode = AwaitExpression<CheckedPhase> | SpreadElement<CheckedPhase> | YieldExpression<CheckedPhase>;

interface HirProtocolSyntax {
  readonly kind: "await" | "spread" | "yield" | "delegate";
  readonly subject: NodeId | null;
}

function protocolSyntax(node: HirProtocolNode): HirProtocolSyntax {
  switch (node.kind) {
    case "AwaitExpression": return { kind: "await", subject: node.expression.id };
    case "SpreadElement": return { kind: "spread", subject: node.expression.id };
    case "YieldExpression": return { kind: node.asteriskToken === null ? "yield" : "delegate",
      subject: node.expression === null ? null : node.expression.id };
  }
}

function verifyAwaitRoute(node: AwaitExpression<CheckedPhase>, original: HirNode | null, types: HirVerificationContext["types"]): boolean {
  const captured = node.tsonic.protocol;
  const offered = original?.kind === "AwaitExpression" ? original.tsonic.protocol : null;
  if (captured.kind !== "available") return offered?.kind !== "available";
  if (offered?.kind !== "available" || captured.value.kind !== "await" || offered.value.kind !== "await"
    || captured.value.subject !== offered.value.subject || captured.value.completion !== offered.value.completion) return false;
  const route = captured.value.route;
  const actual = offered.value.route;
  switch (route.kind) {
    case "immediate": return actual.kind === "immediate";
    case "native-promise": {
      if (actual.kind !== "native-promise" || actual.handle !== route.handle || actual.depth !== route.depth) return false;
      const payload = node.expression.tsonic;
      const value = payload !== null && "value" in payload ? payload.value : payload;
      const read = value !== null && "views" in value ? value.views.read : null;
      if (read?.kind !== "available" || read.value !== route.handle) return false;
      const result = checkedPromiseCompletionOf(route, read.value, types, () => null);
      const completed = node.tsonic.views.read;
      return result.kind === "complete" && completed.kind === "available" && result.value === completed.value;
    }
    case "thenable": return actual.kind === "thenable" && sameItem(route.member, actual.member)
      && route.method === actual.method && route.callback === actual.callback;
  }
}

function verifyProtocol(node: HirProtocolNode, site: HirSite, report: HirReport): void {
  const captured = node.tsonic.protocol;
  if (captured.kind === "unavailable") return;
  const protocol = captured.value;
  const expected = protocolSyntax(node);
  if (protocol.kind !== expected.kind) report("protocol-kind", site, "protocol must match its syntactic operation");
  if (!Object.is(protocol.subject, expected.subject))
    report("protocol-kind", site, "protocol subject must be the actual syntactic operand");
  if (node.kind === "AwaitExpression" && protocol.kind === "await") {
    const read = node.tsonic.views.read;
    if (read.kind === "available" && protocol.completion !== read.value)
      report("protocol-kind", site, "await completion must match the checked result at the await expression");
  }
}

function sameItem(left: ItemNodeRef, right: ItemNodeRef): boolean {
  return left.owner === right.owner && left.node === right.node;
}

function sameIteratorCall(left: HirIteratorCall, right: HirIteratorCall): boolean {
  return left.signature === right.signature && sameItem(left.member, right.member) && sameItem(left.declaration, right.declaration)
    && left.declaringApplication === right.declaringApplication;
}

function sameIteratorRead(left: HirIteratorRead | null, right: HirIteratorRead | null): boolean {
  return left === null || right === null ? left === right : left.type === right.type && sameItem(left.declaration, right.declaration);
}

function sameIteratorExecution(left: HirIteratorExecution, right: HirIteratorExecution): boolean {
  if (left.kind === "type-only") return right.kind === "type-only";
  if (left.kind === "unavailable") return right.kind === "unavailable" && left.role === right.role;
  if (right.kind !== "selected" || !sameIteratorCall(left.acquire, right.acquire) || !sameIteratorCall(left.next, right.next)
    || left.resultArms.length !== right.resultArms.length || left.resultArms.length === 0) return false;
  for (let index = 0; index < left.resultArms.length; index += 1) {
    const actual = left.resultArms[index];
    const expected = right.resultArms[index];
    if (actual === undefined || expected === undefined || actual.type !== expected.type || actual.mayComplete !== expected.mayComplete
      || !sameIteratorRead(actual.value, expected.value)) return false;
    if (actual.done.kind === "absent") {
      if (expected.done.kind !== "absent") return false;
    } else if (expected.done.kind !== "read" || actual.done.optional !== expected.done.optional
      || !sameIteratorRead(actual.done.member, expected.done.member)) return false;
  }
  return left.close.kind === "none" ? right.close.kind === "none"
    : right.close.kind === left.close.kind && sameIteratorCall(left.close.call, right.close.call);
}

function sameIterationAtom(left: HirIterationAtom, right: HirIterationAtom): boolean {
  if (left.kind !== right.kind || left.source !== right.source) return false;
  switch (left.kind) {
    case "array-like-index": return right.kind === "array-like-index" && left.indexedElement === right.indexedElement;
    case "synchronous-iterator-protocol": return right.kind === "synchronous-iterator-protocol"
      && sameIteratorExecution(left.execution, right.execution);
    case "string-code-unit-index": case "untyped-dynamic-iteration": return true;
  }
}

function sameIteration(left: HirIteration, right: HirIteration): boolean {
  if (left.subject !== right.subject || left.iterable !== right.iterable || left.element !== right.element) return false;
  const actual = left.mechanism;
  const expected = right.mechanism;
  if (actual.kind !== "union") return expected.kind !== "union" && sameIterationAtom(actual, expected);
  if (expected.kind !== "union" || actual.alternatives.length !== expected.alternatives.length || actual.alternatives.length === 0) return false;
  for (let index = 0; index < actual.alternatives.length; index += 1) {
    const alternative = actual.alternatives[index];
    const original = expected.alternatives[index];
    if (alternative === undefined || original === undefined || !sameIterationAtom(alternative, original)) return false;
  }
  return true;
}

function verifyIteration(node: ForInStatement<CheckedPhase> | ForOfStatement<CheckedPhase>, original: HirNode | null,
  site: HirSite, report: HirReport): void {
  const captured = node.tsonic.iteration;
  const offered = original?.kind === "ForOfStatement" ? original.tsonic.iteration : null;
  if (captured.kind === "unavailable") {
    if (offered?.kind === "available") report("protocol-kind", site, "a Checked loop must retain its actual selected iteration");
    return;
  }
  if (node.kind !== "ForOfStatement" || node.awaitModifier !== null) {
    report("protocol-kind", site, "a synchronous iteration selection requires an actual synchronous for-of");
    return;
  }
  const iteration = captured.value;
  if (iteration.subject !== node.expression.id) report("protocol-kind", site, "iteration subject must be the actual syntactic operand");
  else if (original?.kind !== "ForOfStatement" || original.initializer.id !== node.initializer.id
    || offered?.kind !== "available" || !sameIteration(iteration, offered.value))
    report("protocol-kind", site, "a Checked loop must retain its actual selected iteration");
}

function verifyNativeArrayAnnotation(node: HirNode, module: ModuleId, context: HirVerificationContext, site: HirSite, report: HirReport): void {
  const array = node.kind === "ArrayType" ? node
    : node.kind === "TypeOperator" && node.operator === "ReadonlyKeyword" && node.type.kind === "ArrayType" ? node.type : null;
  if (array === null || node.kind !== "ArrayType" && node.kind !== "TypeOperator") return;
  const expected = context.nativeArrayAnnotationOf(module, node.id);
  const { type, referencedDefinitions } = node.tsonic;
  const term = type.kind === "available" ? context.types.terms[type.value] : undefined;
  if (expected === null) {
    if (term?.kind === "array" || referencedDefinitions.length !== 0)
      report("type-reference", site, "a native array annotation requires its independently captured application");
    return;
  }
  const element = array.elementType.tsonic.type;
  if (type.kind !== "available" || type.value !== expected.type || term?.kind !== "array"
    || (element.kind === "available" ? element.value : null) !== expected.element
    || node.kind === "TypeOperator" && !term.readonly
    || expected.declarations.length === 0 || referencedDefinitions.length !== expected.declarations.length
    || expected.declarations.some((declaration, position) => referencedDefinitions[position] !== declaration))
    report("type-reference", site, "a native array annotation must retain its actual checked element and declaration evidence");
}

function verifyAuthoredOffers(captured: CapturedFact<HirApplication>, original: HirNode | null, entry: HirNodeEntry,
  context: HirVerificationContext, site: HirSite, report: HirReport): void {
  const invalid = () => report("candidate-original-order", site, "an applicable call must retain its actual declaration offers and checker selection");
  const originalCapture = original?.kind === "CallExpression" ? original.tsonic.application : null;
  const actual = originalCapture?.kind === "available" ? originalCapture.value : null;
  const expected = actual?.kind === "call" ? actual.authoredOffers : null;
  if (captured.kind === "unavailable") {
    if (expected !== null) invalid();
    return;
  }
  const application = captured.value;
  if (application.kind !== "call") return;
  const { authoredOffers: offered, candidates, resolvedSignature } = application;
  const list = candidates.kind === "available" && validHirIndex(candidates.value) ? entry.body?.candidateLists[candidates.value] : undefined;
  const candidate = list?.candidates.length === 1 ? list.candidates[0] : undefined;
  const applicable = resolvedSignature.kind === "available" && resolvedSignature.value !== null &&
    candidate?.conditionalFailure.kind === "available" && candidate.conditionalFailure.value === null;
  if (offered === null) {
    if (applicable || expected !== null) invalid();
    return;
  }
  const { declarations, selected } = offered;
  const originalSignature = actual?.resolvedSignature;
  const originalCandidates = actual?.candidates;
  if (!applicable || expected === null || !Object.is(selected, expected.selected) || !validHirIndex(selected) ||
    declarations.length !== expected.declarations.length || originalSignature?.kind !== "available" ||
    originalSignature.value !== resolvedSignature.value ||
    candidates.kind !== "available" || originalCandidates?.kind !== "available" || candidates.value !== originalCandidates.value ||
    !Object.is(candidate.ordinal, 0) ||
    candidate.appliedSignature.kind !== "available" || candidate.appliedSignature.value !== resolvedSignature.value ||
    declarations[selected]?.declaration !== candidate.declaration) {
    invalid();
    return;
  }
  for (const [position, row] of declarations.entries()) {
    const source = expected.declarations[position];
    const signature = row === undefined || !validHirIndex(row.signature) ? undefined : context.types.signatures[row.signature];
    if (row === undefined || source === undefined || row.declaration !== source.declaration ||
      !Object.is(row.signature, source.signature) || signature?.declaration !== row.declaration || signature.kind !== application.kind) {
      invalid();
      return;
    }
  }
}

function checkedBaseOf(entry: HirNodeEntry, inventory: HirInventory): TyId | null {
  const body = entry.sourceBody;
  const root = body?.root;
  if (body === null || root?.kind !== "Block" || root.parent === null) return null;
  const constructor = inventory.nodesById.get(root.parent);
  if (constructor?.kind !== "Constructor" || constructor.body !== root || constructor.tsonic.definition !== body.owner
    || constructor.tsonic.body !== body.body || constructor.parent === null) return null;
  const owner = inventory.nodesById.get(constructor.parent);
  if ((owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression") || constructor.tsonic.parent !== owner.tsonic.definition)
    return null;
  let base: TyId | null = null;
  for (const clause of owner.heritageClauses?.nodes ?? []) {
    if (clause.token !== "ExtendsKeyword") continue;
    const [operand] = clause.types.nodes;
    if (base !== null || clause.parent !== owner.id || clause.types.nodes.length !== 1
      || operand === undefined || operand.parent !== clause.id || operand.tsonic.role !== "heritage" || operand.tsonic.type.kind !== "available")
      return null;
    base = operand.tsonic.type.value;
  }
  return base;
}

function verifyConstructSelection(node: Extract<HirNode, { readonly kind: "NewExpression" | "CallExpression" }>, original: HirNode | null,
  entry: HirNodeEntry, inventory: HirInventory, context: HirVerificationContext, site: HirSite, report: HirReport): void {
  const mode = node.kind === "NewExpression" ? "construct" : "base-initialization";
  const invalid = () => report("candidate-endpoints", site,
    mode === "construct" ? "a construction must retain its actual checked class result and selected signature"
      : "a base initializer must retain its direct checked base, original constructor and void result");
  const captured = node.tsonic.application;
  const checked = original?.kind === "NewExpression" && mode === "construct"
    || original?.kind === "CallExpression" && mode === "base-initialization" && original.expression.kind === "SuperKeyword" ? original : null;
  const originalCapture = checked?.tsonic.application;
  const application = captured.kind === "available" ? captured.value : null;
  const expected = originalCapture?.kind === "available" ? originalCapture.value : null;
  const selected = application?.resolvedSignature;
  const originalSignature = expected?.resolvedSignature;
  const resolved = selected?.kind === "available" ? selected.value : null;
  const authored = originalSignature?.kind === "available" ? originalSignature.value : null;
  const selection = application?.kind === mode ? application.selection : null;
  const originalSelection = expected?.kind === mode ? expected.selection : null;
  if (resolved === null && authored === null && selection === null && originalSelection === null) return;
  if (resolved === null || !validHirIndex(resolved) || resolved !== authored || application?.kind !== mode
    || expected?.kind !== mode || application.receiver !== null || selection === null || originalSelection === null
    || selection.targetClass.owner !== originalSelection.targetClass.owner || selection.targetClass.node !== originalSelection.targetClass.node
    || selection.instance !== originalSelection.instance || selection.offer !== originalSelection.offer
    || selection.originalSignature !== originalSelection.originalSignature
    || selection.originalOwner.owner !== originalSelection.originalOwner.owner
    || selection.originalOwner.node !== originalSelection.originalOwner.node
    || application.candidates.kind !== "available" || expected.candidates.kind !== "available"
    || application.candidates.value !== expected.candidates.value
    || application.typeArguments.length !== expected.typeArguments.length
    || application.typeArguments.some((type, position) => type !== expected.typeArguments[position])) return invalid();
  const result = node.tsonic.views.read;
  const actualResult = checked?.tsonic.views.read;
  const signature = context.types.signatures[resolved];
  const candidates = entry.body?.candidateLists[application.candidates.value];
  const candidate = candidates?.candidates[0];
  if (result.kind !== "available" || actualResult?.kind !== "available" || result.value !== actualResult.value
    || signature?.kind !== "construct" || signature.result !== selection.instance || candidates?.id !== application.candidates.value
    || candidates.candidates.length !== 1 || candidate?.ordinal !== 0 || candidate.appliedSignature.kind !== "available"
    || candidate.appliedSignature.value !== resolved || candidate.conditionalFailure.kind !== "available"
    || candidate.conditionalFailure.value !== null) return invalid();
  if (mode === "construct") {
    if (result.value !== selection.instance) return invalid();
  } else {
    const completion = context.types.terms[result.value];
    if (completion?.kind !== "intrinsic" || completion.intrinsic !== "void" || checkedBaseOf(entry, inventory) !== selection.instance)
      return invalid();
  }
  const instance = context.types.terms[selection.instance];
  const target = context.nodeOf({ kind: "item", value: selection.targetClass });
  const offer = context.types.signatures[selection.offer];
  const terminal = context.types.signatures[selection.originalSignature];
  const owner = context.nodeOf({ kind: "item", value: selection.originalOwner });
  if (instance?.kind !== "declared" || instance.facet !== "instance" || instance.extent !== null
    || instance.definition !== selection.targetClass.owner
    || (target?.kind !== "ClassDeclaration" && target?.kind !== "ClassExpression")
    || target.id !== selection.targetClass.node || target.tsonic.definition !== selection.targetClass.owner
    || offer?.kind !== "construct" || offer.declaration !== signature.declaration
    || terminal?.kind !== "construct" || terminal.declaration !== signature.declaration || terminal.owner?.kind !== "item"
    || terminal.owner.value.owner !== selection.originalOwner.owner || terminal.owner.value.node !== selection.originalOwner.node
    || owner?.id !== selection.originalOwner.node
    || (terminal.declaration === null
      ? (owner.kind !== "ClassDeclaration" && owner.kind !== "ClassExpression") || owner.tsonic.definition !== selection.originalOwner.owner
      : owner.kind !== "Constructor" || owner.tsonic.definition !== terminal.declaration
        || !owner.tsonic.signatures.some(endpoint => endpoint.signature === selection.originalSignature))
    || candidate.declaration !== (signature.declaration ?? instance.definition)
    || signature.declaration === null && (signature.owner?.kind !== "item" || signature.owner.value.owner !== instance.definition))
    invalid();
}

function instanceReceiverOwner(entry: HirNodeEntry, owners: Map<HirNodeEntry, DefId | null>): DefId | null {
  let child = entry;
  let owner: DefId | null = null;
  for (;;) {
    const known = owners.get(child);
    if (known !== undefined) { owner = known; break; }
    const parent = child.parent;
    if (parent === null) break;
    const syntax = parent.node;
    if (syntax.kind === "ClassStaticBlockDeclaration" && syntax.body === child.node) break;
    if (syntax.kind === "FunctionDeclaration" || syntax.kind === "FunctionExpression" || syntax.kind === "Constructor"
      || syntax.kind === "MethodDeclaration" || syntax.kind === "GetAccessor" || syntax.kind === "SetAccessor") {
      if (syntax.body === child.node || child.node.kind === "Parameter" && child.node.parent === syntax.id) {
        if (syntax.kind === "FunctionDeclaration" || syntax.kind === "FunctionExpression") break;
        const container = parent.parent?.node;
        const formal = syntax.parameters.nodes[0];
        if ((container?.kind === "ClassDeclaration" || container?.kind === "ClassExpression")
          && syntax.parent === container.id && syntax.tsonic.parent === container.tsonic.definition
          && !syntax.modifiers?.nodes.some(modifier => modifier.kind === "StaticKeyword")
          && !(formal?.name.kind === "Identifier" && formal.name.text === "this"))
          owner = container.tsonic.definition;
        break;
      }
    } else if (syntax.kind === "PropertyDeclaration" && syntax.initializer === child.node) {
      const container = parent.parent?.node;
      if ((container?.kind === "ClassDeclaration" || container?.kind === "ClassExpression")
        && syntax.parent === container.id && syntax.tsonic.parent === container.tsonic.definition
        && !syntax.modifiers?.nodes.some(modifier => modifier.kind === "StaticKeyword"))
        owner = container.tsonic.definition;
      break;
    }
    child = parent;
  }
  for (let reached = entry;;) {
    owners.set(reached, owner);
    if (reached === child || reached.parent === null) break;
    reached = reached.parent;
  }
  return owner;
}

function suspensionChannelsMatch(body: HirBody, declaration: HirNode, signature: SigId | undefined, module: HirModule,
  inventory: HirInventory, context: HirVerificationContext, paths: HirIdentityPaths): boolean {
  const suspension = body.suspension;
  if (suspension === null) return true;
  const matches = (channel: typeof suspension.completion): boolean => {
    if (channel.kind === "unavailable") return true;
    const { type, component } = channel.value;
    const start = component.path[0];
    if (localSourceNode(component.root, module, inventory, paths) !== declaration || start?.kind !== "result"
      || start.signature !== signature || component.path.length < 2) return false;
    const callable = context.types.signatures[start.signature];
    if (callable?.declaration !== body.owner) return false;
    let selected = callable.result;
    for (let position = 1; position < component.path.length; position++) {
      const part = component.path[position];
      const term = context.types.terms[selected];
      if (part?.kind !== "argument-place" || !validHirIndex(part.index)
        || (term?.kind !== "declared" && term?.kind !== "merged-interface")) return false;
      const argument = term.arguments[part.index];
      if (argument === undefined) return false;
      selected = argument;
    }
    return selected === type;
  };
  return (suspension.kind === "async" || matches(suspension.yielded) && matches(suspension.sent)) && matches(suspension.completion);
}

function sourceAssociationViolations(module: HirModule, inventory: HirInventory, context: HirVerificationContext, paths: HirIdentityPaths,
  arenas: readonly HirCandidateArena[], requests: HirBindingRequest[], report: HirReport): void {
  const memberships = new Map<DefId, Set<DefId>>();
  let originalModule: HirModule | null | undefined;
  let originalBodies: Map<BodyId, HirBody> | null = null;
  const storageCandidates: InferredStorageCandidate[] = [];
  const storageBounds: { readonly bound: InferredStorageBound; readonly site: HirSite }[] = [];
  let receiverOwners: Map<HirNodeEntry, DefId | null> | null = null;
  for (const { body, lists } of arenas) {
    const site: HirSite = { kind: "body", body: body.body };
    const path = paths.bodyPathOf(body.body);
    if (body.root.kind === "Block" && path.kind === "known" && path.value.role === "function") {
      if (originalModule === undefined) originalModule = context.moduleOf(module.module);
      if (originalModule !== module) {
        originalBodies ??= new Map(originalModule?.bodies.map(row => [row.body, row]));
        if (body.reachesEnd !== (originalBodies.get(body.body)?.reachesEnd ?? null))
          report("body-owner", site, "a callable body must retain its actual checked end");
      }
    } else if (body.reachesEnd !== null) report("body-owner", site, "only a callable block has a checked end");
    for (const list of lists) for (const candidate of list.candidates) {
      if (candidate.bindings.kind === "available")
        requests.push({ kind: "definition", definition: candidate.declaration, vector: candidate.bindings.value, site });
      if (candidate.appliedSignature.kind === "available") {
        const signature = validHirIndex(candidate.appliedSignature.value)
          ? context.types.signatures[candidate.appliedSignature.value] : undefined;
        if (signature !== undefined && signature.declaration !== null && signature.declaration !== candidate.declaration)
          report("candidate-endpoints", site, "applied signature must retain the candidate declaration");
      }
      if (candidate.contributions.length > 0) {
        let allowed = memberships.get(candidate.declaration);
        if (allowed === undefined) {
          allowed = new Set();
          const scope = context.bindingScopeOf(candidate.declaration);
          if (scope !== null) for (const family of [scope.classParameters, scope.methodParameters, scope.capturedParameters])
            for (const parameter of family) allowed.add(parameter);
          memberships.set(candidate.declaration, allowed);
        }
        for (const contribution of candidate.contributions) if (!allowed.has(contribution.parameter))
          report("contribution-parameter", site, "contribution must name an actual candidate type parameter");
      }
    }
  }
  for (const entry of inventory.entries) {
    const node = entry.node;
    const metadata = node.tsonic;
    const site: HirSite = { kind: "node", node: entry.source };
    verifyNativeArrayAnnotation(node, module.module, context, site, report);
    if (node.kind === "ThisKeyword" && node.tsonic.role === "value") {
      const original = context.nodeOf(entry.source);
      const originalRead = original?.kind === "ThisKeyword" && original.tsonic.role === "value" ? original.tsonic.value.views.read : null;
      const read = node.tsonic.value.views.read;
      const selected = read.kind === "available" ? context.types.terms[read.value] : undefined;
      const actual = originalRead?.kind === "available" ? context.types.terms[originalRead.value] : undefined;
      if ((selected?.kind === "self" || actual?.kind === "self")
        && (selected?.kind !== "self" || actual?.kind !== "self" || selected.owner !== actual.owner
          || selected.owner !== instanceReceiverOwner(entry, receiverOwners ??= new Map())))
        report("definition-reference", site, "a polymorphic receiver must retain its actual enclosing instance class and checked occurrence");
    }
    if (checkedLayoutConstructionOf(node) !== null && (entry.parent === null || entry.item === entry.parent.item))
      report("definition-reference", site, "each actual checked layout constructor has its own declaration item");
    if (node.kind === "Identifier" && node.tsonic.role === "enum-qualifier") {
      const parent = inventory.parents.get(node);
      const resolution = node.tsonic.resolution;
      if (parent?.kind !== "PropertyAccessExpression" || parent.expression !== node || parent.tsonic.role !== "enum-member"
        || resolution.kind !== "binding" && (resolution.kind !== "declarations" || !resolution.definitions.includes(node.tsonic.nominal)))
        report("definition-reference", site, "an enum qualifier belongs to its actual constant member access and checked declaration");
    }
    if ((node.kind === "PropertyAccessExpression" || node.kind === "ElementAccessExpression") && node.tsonic.role === "enum-member") {
      const selected = node.tsonic.selectedMember;
      const member = sourceNodeData({ kind: "item", value: selected }, module, inventory, context, paths)?.node;
      const owner = member?.kind === "EnumMember" && member.parent !== null && member.tsonic.parent !== null
        ? sourceNodeData({ kind: "item", value: { owner: member.tsonic.parent, node: member.parent } }, module, inventory, context, paths)?.node
        : undefined;
      const view = node.tsonic.value.views.read;
      const type = view.kind === "available" ? context.types.terms[view.value] : undefined;
      if (node.kind !== "PropertyAccessExpression" || node.questionDotToken !== null || node.expression.kind !== "Identifier"
        || node.expression.tsonic.role !== "enum-qualifier" || type?.kind !== "enum" || type.definition !== node.expression.tsonic.nominal
        || owner?.kind !== "EnumDeclaration" || owner.tsonic.nominal !== type.definition
        || node.name.kind !== "Identifier" || node.name.tsonic.role !== "property-name"
        || member?.kind !== "EnumMember" || member.name.kind !== "Identifier" || member.name.text !== node.name.text
        || member.tsonic.declaration.kind !== "definition" || member.tsonic.declaration.definition !== selected.owner)
        report("definition-reference", site, "an enum access must retain its actual checked selector, nominal type and member");
    }
    if ((node.kind === "PropertyAccessExpression" || node.kind === "ElementAccessExpression")
      && (node.tsonic.role === "array-extent" || node.tsonic.role === "string-extent")) {
      const selected = node.tsonic.selectedMember;
      const member = sourceNodeData({ kind: "item", value: selected }, module, inventory, context, paths)?.node;
      const name = node.kind === "PropertyAccessExpression" && node.name.kind === "Identifier" ? node.name.tsonic : null;
      const origins = name?.role === "property-name" && name.origins.kind === "available" ? name.origins.value : [];
      const original = origins.length === 1 ? origins[0] : undefined;
      if (node.kind !== "PropertyAccessExpression" || node.questionDotToken !== null || name?.role !== "property-name"
        || name.key.kind !== "available" || name.key.value.kind !== "text" || name.key.value.value !== "length"
        || original?.kind !== "declared" || original.declaration !== selected.owner
        || member?.kind !== "PropertySignature" || member.tsonic.declaration.kind !== "definition"
        || member.tsonic.declaration.definition !== selected.owner || member.name.kind !== "Identifier" || member.name.text !== "length")
        report("definition-reference", site, node.tsonic.role === "array-extent"
          ? "an array extent read must retain its actual checked length declaration"
          : "a string extent read must retain its actual checked length declaration");
      if (node.tsonic.role === "string-extent") {
        if (originalModule === undefined) originalModule = context.moduleOf(module.module);
        const original = originalModule === module ? localSourceNode(entry.source, module, inventory, paths) : context.nodeOf(entry.source);
        if (original?.kind !== "PropertyAccessExpression" || original.tsonic.role !== "string-extent"
          || original.expression.id !== node.expression.id || original.tsonic.selectedMember.owner !== selected.owner
          || original.tsonic.selectedMember.node !== selected.node)
          report("definition-reference", site, "a string extent must match its actual independently captured receiver and declaration");
      }
    }
    const capturedApplication = node.kind === "CallExpression" || node.kind === "NewExpression" ? node.tsonic.application : null;
    if (node.kind === "CallExpression" || node.kind === "NewExpression") {
      const local = localSourceNode(entry.source, module, inventory, paths);
      let original: HirNode | null = null;
      if (local === node) {
        if (originalModule === undefined) originalModule = context.moduleOf(module.module);
        original = originalModule === module ? local : context.nodeOf(entry.source);
      }
      const captured = node.tsonic.application;
      if (node.kind === "CallExpression" && node.expression.kind !== "SuperKeyword") {
        verifyAuthoredOffers(captured, original, entry, context, site, report);
        const source = original?.kind === "CallExpression" ? original.tsonic.application : null;
        const actual = captured.kind === "available" ? captured.value.receiver : null;
        const expected = source?.kind === "available" ? source.value.receiver : null;
        if (actual !== expected) report("node-reference", site, "a call must retain its actual checked receiver occurrence");
        else if (actual !== null) {
          const callee = unparenthesizedExpression<CheckedPhase>(node.expression);
          const receiver = inventory.entriesById.get(actual);
          if ((callee.kind !== "PropertyAccessExpression" && callee.kind !== "ElementAccessExpression")
            || callee.expression !== receiver?.node || entry.sourceBody === null || receiver.sourceBody !== entry.sourceBody)
            report("node-reference", site, "a call must retain its actual checked receiver occurrence");
          else if (originalModule !== module && captured.kind === "available" && source?.kind === "available"
            && captured.value.resolvedSignature.kind === "available" && captured.value.resolvedSignature.value !== null
            && captured.value.candidates.kind === "available" && source.value.candidates.kind === "available") {
            originalBodies ??= new Map(originalModule?.bodies.map(body => [body.body, body]));
            const originalBody = originalBodies.get(entry.sourceBody.body);
            const bound = entry.sourceBody.candidateLists[captured.value.candidates.value]?.candidates[0]?.bindings;
            const recorded = originalBody?.candidateLists[source.value.candidates.value]?.candidates[0]?.bindings;
            if (recorded === undefined || bound?.kind !== recorded.kind || bound.kind === "available"
              && recorded.kind === "available" && bound.value !== recorded.value && bindingVectorKey(bound.value) !== bindingVectorKey(recorded.value))
              report("candidate-endpoints", site, "a receiver call must retain the bindings of its actual checked selection");
          }
        }
      } else verifyConstructSelection(node, original, entry, inventory, context, site, report);
    }
    if ((node.kind === "CallExpression" || node.kind === "NewExpression") && capturedApplication?.kind === "available") {
      const application = capturedApplication.value;
      const authored = node.arguments?.nodes;
      const expected = node.kind === "NewExpression" ? "construct" : node.expression.kind === "SuperKeyword" ? "base-initialization" : "call";
      if (application.kind !== expected
        || (authored?.length ?? 0) !== application.arguments.length)
        report("node-reference", site, "application arguments must retain their exact authored roles in this execution");
      else if (authored !== undefined) for (let index = 0; index < authored.length; index += 1) {
        const argument = authored[index];
        const captured = application.arguments[index];
        const expected = argument?.kind === "SpreadElement" ? argument.expression : argument;
        const actual = captured === undefined ? undefined : inventory.entriesById.get(captured.expression);
        if (entry.sourceBody === null || expected === undefined || actual?.node !== expected || actual.sourceBody !== entry.sourceBody
          || captured?.kind !== (argument?.kind === "SpreadElement" ? "spread" : "value")) {
          report("node-reference", site, "application arguments must retain their exact authored roles in this execution");
          break;
        }
      }
    }
    if ((node.kind === "ObjectLiteralExpression" || node.kind === "ArrayLiteralExpression") &&
      node.tsonic.role === "layout-quote" && quotedLayoutCall(inventory, node) === null)
      report("node-reference", site, "a layout quotation belongs to the exact checked argument or its authored field list");
    if (node.kind === "ArrowFunction" && "role" in node.tsonic) {
      const selector = node.tsonic;
      if (!checkedFieldSelectorOwnsSyntax(inventory, node, selector) || selector.member.primary === null)
        report("node-reference", site, "a layout selector retains its actual call, formal and checked storage selection");
      else requests.push({ kind: "definition", definition: selector.member.primary, vector: selector.member.bindings, site });
    }
    const capturedMarkers = metadata?.core.markers;
    if (capturedMarkers?.kind === "available" && capturedMarkers.value.application.kind === "available"
      && capturedMarkers.value.application.value !== null) {
      const marker = capturedMarkers.value.application.value;
      const capturedApplication = node.kind === "CallExpression" ? node.tsonic.application : null;
      const signature = capturedApplication?.kind === "available" ? capturedApplication.value.resolvedSignature : null;
      const candidates = capturedApplication?.kind === "available" ? capturedApplication.value.candidates : null;
      const list = candidates?.kind === "available" && validHirIndex(candidates.value) ? entry.body?.candidateLists[candidates.value] : undefined;
      const selected = list?.candidates.length === 1 ? list.candidates[0] : undefined;
      const requested = marker.role === "default-value" ? capturedMarkers.value.defaultValue : null;
      const hasPayload = marker.role === "default-value" ? requested !== null : capturedMarkers.value[marker.role] !== null;
      let wrongDefault = false;
      if (requested !== null) {
        const authored = node.kind === "CallExpression" ? node.typeArguments?.nodes : undefined;
        const operand = authored?.length === 1 ? authored[0] : undefined;
        const applied = capturedApplication?.kind === "available" ? capturedApplication.value.typeArguments : null;
        if (node.kind !== "CallExpression" || node.arguments.nodes.length !== 0 || operand === undefined
          || localSourceNode(requested.typeNode, module, inventory, paths) !== operand || applied?.length !== 1) wrongDefault = true;
        else {
          const selectedType = requested.type;
          if (selectedType.kind === "available") {
            const authoredType = operand.tsonic.type;
            wrongDefault = authoredType.kind !== "available" || selectedType.value !== authoredType.value || selectedType.value !== applied[0];
          }
        }
      }
      if (entry.source.kind !== "body" || marker.occurrence.body !== entry.source.value.body || marker.occurrence.node !== entry.source.value.node
        || !hasPayload || wrongDefault || signature?.kind !== "available" || signature.value === null || !validHirIndex(signature.value)
        || context.types.signatures[signature.value]?.declaration !== marker.declaration
        || selected?.declaration !== marker.declaration || selected.appliedSignature.kind !== "available"
        || !Object.is(selected.appliedSignature.value, signature.value))
        report("core-capture-reference", site, "a marker application retains its exact checked call, marker payload and selected declaration");
    }
    if (metadata !== null && "body" in metadata && metadata.body !== null) {
      const body = inventory.bodies.get(metadata.body);
      const root = node.kind === "SourceFile" ? node : "body" in node ? node.body : null;
      if (body === undefined || body.root !== root || "definition" in metadata && body.owner !== metadata.definition)
        report("body-owner", site, "body metadata must retain its exact owner and syntax root");
      else if ("signatures" in metadata && "modifiers" in node && "asteriskToken" in node
        && ((body.suspension?.kind === "async" || body.suspension?.kind === "async-generator") !== (node.modifiers?.nodes.some(modifier => modifier.kind === "AsyncKeyword") === true)
          || (body.suspension?.kind === "generator" || body.suspension?.kind === "async-generator") !== (node.asteriskToken !== null)))
        report("body-owner", site, "a callable body must retain its own async and generator markers");
      else if (body.suspension !== null && "signatures" in metadata &&
        !suspensionChannelsMatch(body, node, metadata.signatures.length === 1 ? metadata.signatures[0]?.signature : undefined,
          module, inventory, context, paths))
        report("body-owner", site, "a suspension channel must project its own callable signature and completed type component");
    }
    const closure = node.kind === "FunctionExpression" ? node.tsonic
      : node.kind === "ArrowFunction" && !("role" in node.tsonic) ? node.tsonic : null;
    if (closure !== null) {
      const body = inventory.bodies.get(closure.body);
      const identity = paths.bodyPathOf(closure.body);
      if (body !== undefined && (body.owner !== entry.item || inventory.bodyParents.get(body) !== entry.body
        || closure.parent !== entry.parent?.item || identity.kind !== "known" || identity.value.role !== "function" || identity.value.ordinal !== 0))
        report("body-owner", site, "a closure retains its exact definition and nested execution");
      if (body !== undefined && (closure.captures.length !== body.captures.length ||
        closure.captures.some((capture, index) => capture.body !== body.captures[index]?.body
          || !Object.is(capture.local, body.captures[index]?.local))))
        report("capture-owner", site, "a closure retains the actual ordered captures of its nested execution");
      const read = closure.views.read;
      const endpoint = closure.signatures[0];
      if (closure.signatures.length !== 1 || endpoint?.role !== "api-body" || endpoint.body !== closure.body
        || endpoint.declaration !== closure.definition)
        report("candidate-endpoints", site, "a closure owns its one executing endpoint");
      if (read.kind === "available") {
        const callable = context.types.terms[read.value];
        const original = callable?.kind === "callable" || callable?.kind === "shape" ? callable.calls[0] : undefined;
        const signature = original === undefined ? undefined : context.types.signatures[original];
        if ((callable?.kind !== "callable" && callable?.kind !== "shape") || callable.calls.length !== 1 || original !== endpoint?.signature
          || signature?.kind !== "call" || signature.declaration !== entry.item)
          report("candidate-endpoints", site, "a closure value retains the callable signature of its actual definition");
      }
    }
    if (node.kind === "ClassStaticBlockDeclaration") {
      const body = inventory.bodies.get(node.tsonic.body);
      const path = paths.bodyPathOf(node.tsonic.body);
      if (body === undefined || body.params.length !== 0 || inventory.bodyParents.get(body) !== entry.body
        || path.kind !== "known" || path.value.role !== "class-static-initializer" || path.value.ordinal !== 0)
        report("body-owner", site, "a static block must retain its own qualified initializer body");
    }
    if (node.kind === "VariableDeclaration") {
      const ownsStorage = "declaration" in node.tsonic;
      let source = node.initializer !== null && inventory.owners.get(node.initializer) === entry.body;
      if (!ownsStorage && node.initializer === null && node.name.kind === "ArrayBindingPattern") {
        const list = inventory.parents.get(node);
        const loop = list === undefined || list === null ? null : inventory.parents.get(list);
        source = list?.kind === "VariableDeclarationList" && loop?.kind === "ForOfStatement"
          && loop.initializer === list && loop.awaitModifier === null && inventory.owners.get(loop) === entry.body
          && list.declarations.nodes.length === 1 && list.declarations.nodes[0] === node
          && loop.tsonic.iteration.kind === "available" && loop.tsonic.iteration.value.mechanism.kind === "array-like-index";
      }
      if (ownsStorage !== (node.name.kind === "Identifier")
        || !ownsStorage && (!source || node.tsonic.parent !== entry.item || entry.body === null))
        report("body-owner", site, "a destructuring declaration has no named storage and evaluates its actual source in the enclosing body");
    }
    if (node.kind === "BindingElement") {
      const target = node.tsonic.declaration;
      const name = node.name?.kind === "Identifier" && node.name.tsonic.role === "declaration-name" ? node.name.tsonic.declaration : null;
      if (target === null ? node.name?.kind === "Identifier"
        : target.kind === "definition" ? name?.kind !== "definition" || target.definition !== name.definition || target.definition !== entry.item
          : name?.kind !== "local" || name.local.body !== target.local.body || name.local.local !== target.local.local)
        report("binding-capture-owner", site, "a named binding element retains its actual declaration-name target");
      if (target?.kind === "local") {
        const body = entry.sourceBody;
        const local = body?.locals[target.local.local];
        const slot = node.tsonic.declaredType;
        if (body?.body !== target.local.body || local?.declaration.kind !== "item" || local.declaration.value.owner !== entry.item
          || local.declaration.value.node !== node.id || slot.kind !== local.checkerSlot.kind
          || slot.kind === "available" && local.checkerSlot.kind === "available" && slot.value !== local.checkerSlot.value)
          report("local-reference", site, "a named binding element retains its exact checked local and native storage type");
      }
      const initializer = node.initializer;
      if (initializer !== null) {
        const body = inventory.owners.get(initializer);
        const path = body === undefined ? null : paths.bodyPathOf(body.body);
        if (target === null || body === undefined || body.root !== initializer || body.owner !== entry.item
          || inventory.bodyParents.get(body) !== entry.body || body.params.length !== 0
          || path?.kind !== "known" || path.value.role !== "initializer" || path.value.ordinal !== 0)
          report("body-owner", site, "a binding default retains its actual initializer root and binding owner");
      }
    }
    if ((node.kind === "VariableDeclaration" || node.kind === "Parameter" || node.kind === "EnumMember" ||
      node.kind === "PropertySignature" || node.kind === "PropertyDeclaration") && "initializer" in node.tsonic) {
      const variable = node.tsonic;
      const initializer = variable.initializer;
      const expectsBound = node.kind === "VariableDeclaration" && node.type === null && node.initializer !== null;
      if (node.kind === "VariableDeclaration") {
        const parent = inventory.parents.get(node);
        const isCatch = parent?.kind === "CatchClause" && parent.variableDeclaration === node;
        const target = variable.declaration;
        const body = target.kind === "local" ? inventory.bodies.get(target.local.body) : undefined;
        const local = target.kind === "local" ? body?.locals[target.local.local] : undefined;
        if (isCatch && (body !== inventory.owners.get(node) || local?.role !== "catch" || local.declaration.kind !== "item"
          || local.declaration.value.node !== node.id || initializer !== null || node.initializer !== null)
          || !isCatch && local?.role === "catch")
          report("local-reference", site, "a catch local must retain its actual owned declaration and no initializer");
      }
      if ((variable.inferredTypeBound !== null) !== expectsBound)
        report("inferred-type-bound", site, "an inferred declaration bound must belong to its unannotated variable initializer");
      const bound = variable.inferredTypeBound;
      if (bound?.kind === "available" && typeof bound.value !== "number") {
        const target = variable.declaration;
        const body = target.kind === "local" ? inventory.bodies.get(target.local.body) : undefined;
        const slot = target.kind === "local" ? body?.locals[target.local.local] : undefined;
        if (!expectsBound || node.initializer === null || target.kind !== "local" || slot?.role !== "binding" ||
          !slot.mutable || slot.declaration.kind !== "item" || slot.declaration.value.node !== node.id ||
          inventory.entriesById.get(node.id)?.node !== node || slot.checkerSlot.kind !== "available" ||
          slot.checkerSlot.value !== bound.value.type)
          report("inferred-type-bound", site, "an inferred reference bound must name its actual mutable checked slot");
        else {
          storageCandidates.push({ local: target.local, type: bound.value.type, initializer: node.initializer });
          storageBounds.push({ bound: bound.value, site });
        }
      }
      if (initializer !== null) {
        const body = inventory.bodies.get(initializer);
        if (body === undefined || body.root !== node.initializer)
          report("body-owner", site, "initializer body must retain its actual syntax initializer");
      }
      if (node.kind === "PropertyDeclaration") {
        const body = initializer === null ? undefined : inventory.bodies.get(initializer);
        const path = initializer === null ? null : paths.bodyPathOf(initializer);
        const target = variable.declaration;
        if (target.kind !== "definition" || target.definition !== entry.item || node.initializer !== null && initializer === null
          || body !== undefined && body.root === node.initializer && (body.owner !== target.definition
            || body.params.length !== 0 || inventory.bodyParents.get(body) !== entry.body
            || path?.kind !== "known" || path.value.role !== "field-initializer" || path.value.ordinal !== 0))
          report("body-owner", site, "a field must retain its own initializer body or its authored absence");
      }
    }
    if (node.kind === "EnumDeclaration") {
      if (node.tsonic.nominal !== node.tsonic.definition && context.nominalOf(node.tsonic.nominal)?.kind !== "enum")
        report("definition-reference", site, "an enum part retains its actual nominal enum owner");
      let sourceDefinition: DefId | null = null;
      let sourceBody: BodyId | null = null;
      for (const [position, member] of node.members.nodes.entries()) {
        if (member === undefined) continue;
        const phase = member.tsonic;
        const actual = phase.declaration.kind === "definition" ? phase.declaration.definition : null;
        if (member.initializer !== null && phase.initializer !== null) {
          sourceDefinition = actual;
          sourceBody = phase.initializer;
        }
        const source = phase.valueSource;
        if (phase.parent !== node.tsonic.definition || actual === null || node.tsonic.members[position] !== actual
          || (source === null ? sourceBody !== null : source.definition !== sourceDefinition || source.body !== sourceBody))
          report("body-owner", site, "an enum value type source must retain the actual latest initializer in its declaring part");
      }
    }
    if (node.kind === "FunctionType" || node.kind === "ConstructorType") {
      const { definition, type, signatures } = node.tsonic;
      const expected = readCallableTypeSignature({ owner: definition, node: node.id },
        node.kind === "FunctionType" ? "call" : "construct", type,
        identity => context.types.terms[identity], identity => context.types.signatures[identity], () => null);
      const actual = signatures[0];
      if (expected.kind !== "complete" || (expected.signature === null ? signatures.length !== 0
        : signatures.length !== 1 || actual?.declaration !== definition || actual.signature !== expected.signature.id ||
          actual.role !== "api-signature" || actual.body !== null))
        report("candidate-endpoints", site, "a callable type retains its actual checked signature without an execution body");
    }
    if (metadata !== null && "signatures" in metadata) for (const endpoint of metadata.signatures) {
      const signature = validHirIndex(endpoint.signature) ? context.types.signatures[endpoint.signature] : undefined;
      if ((signature !== undefined && signature.declaration !== null && signature.declaration !== endpoint.declaration) ||
        endpoint.declaration !== metadata.definition || (endpoint.role === "api-body" && endpoint.body === null) ||
        (endpoint.body !== null && inventory.bodies.get(endpoint.body)?.owner !== endpoint.declaration))
        report("candidate-endpoints", site, "callable endpoint declaration, signature and body must agree");
    }
    if (node.kind !== "FunctionDeclaration" && metadata !== null && "signatures" in metadata && metadata.signatures.length > 0) {
      // The roles over the declaration's complete endpoint family, by the same law a selected application obeys: a family
      // without advertised rows is its own API endpoints; an overloaded family pairs each advertised row with each API
      // endpoint. A family with advertised rows and no API endpoint has nothing to dispatch to.
      const family = metadata.signatures;
      const overloaded = hasOverloadEndpoints(family);
      const api = family.filter(endpoint => endpoint.role !== "advertised");
      const faulted = api.length === 0 || api.some(endpoint => overloaded
        ? family.some(advertised => advertised.role === "advertised" && selectedEndpointRoleFaults(true, advertised, endpoint) !== 0)
        : selectedEndpointRoleFaults(false, endpoint, endpoint) !== 0);
      if (faulted) report("candidate-endpoints", site, "callable endpoint roles must form one family: advertised rows only with an API endpoint, API bodies with their body");
    }
    if (node.kind === "AwaitExpression" || node.kind === "SpreadElement" || node.kind === "YieldExpression") verifyProtocol(node, site, report);
    if (node.kind === "AwaitExpression" && (node.tsonic.protocol.kind === "unavailable" || node.tsonic.protocol.value.kind === "await")) {
      const local = localSourceNode(entry.source, module, inventory, paths);
      if (originalModule === undefined) originalModule = context.moduleOf(module.module);
      const original = local !== node ? null : originalModule === module ? node : context.nodeOf(entry.source);
      if (!verifyAwaitRoute(node, original, context.types)) report("protocol-kind", site, "an await must retain the protocol selected for that original occurrence");
    }
    if (node.kind === "ForOfStatement" || node.kind === "ForInStatement") {
      const source = localSourceNode(entry.source, module, inventory, paths);
      if (originalModule === undefined) originalModule = context.moduleOf(module.module);
      const original = source !== node ? null : originalModule === module ? node : context.nodeOf(entry.source);
      verifyIteration(node, original, site, report);
      if (node.kind === "ForOfStatement" && node.awaitModifier === null && node.initializer.kind === "VariableDeclarationList") {
        const declaration = node.initializer.declarations.nodes[0];
        const phase = declaration?.tsonic;
        if (phase !== undefined && "declaration" in phase && phase.declaration.kind === "local") {
          const binding = phase.declaration.local;
          if (inventory.bodies.get(binding.body)?.locals[binding.local]?.role !== "iteration")
            report("protocol-kind", site, "an authored iteration binding must use its iteration local");
        }
      }
    }
    if (metadata !== null && "disposal" in metadata) for (const fact of metadata.disposal)
      if (fact.kind === "available" && fact.value.kind !== "dispose")
        report("protocol-kind", site, "disposal list must contain disposal protocols");
  }
  const closed = collectInferredStorageSources(storageCandidates, inventory.nodes, inventory.nodes.length, module.bodies,
    signature => validHirIndex(signature) ? context.types.signatures[signature] ?? null : null, () => true);
  if (closed === null) throw new TypeError("Checked verification did not refuse a storage input.");
  for (const [index, { bound, site }] of storageBounds.entries()) {
    const expected = closed[index];
    const actual = bound.sources;
    if (expected === undefined || (expected === null || actual === null ? expected !== actual
      : expected.length !== actual.length || expected.some((source, position) => actual[position] !== source)))
      report("inferred-type-bound", site, "an inferred reference bound must retain every actual cell input and no open replacement");
  }
}

function callableFamilyViolations(module: HirModule, inventory: HirInventory, report: HirReport): void {
  const declarations = new Map<DefId, Extract<HirNode, { readonly kind: "FunctionDeclaration" }>>();
  for (const item of module.items) {
    const node = inventory.nodesById.get(item.node);
    if (node?.kind === "FunctionDeclaration" && node.tsonic.definition === item.definition)
      declarations.set(item.definition, node);
  }
  const headers = new Set<DefId>();
  const implementations = new Set<DefId>();
  const site: HirSite = { kind: "module", module: module.module };
  const invalid = () => report("candidate-endpoints", site, "an authored callable family must retain its ordered headers and its actual unique body");
  let earliest = -1;
  for (const family of module.callableFamilies) {
    const implementation = declarations.get(family.implementation);
    if (family.headers.length === 0 || implementations.has(family.implementation) || implementation?.body == null
      || implementation.tsonic.signatures.length !== 1 || implementation.tsonic.signatures[0]?.role !== "api-body"
      || implementation.tsonic.signatures[0].body !== implementation.tsonic.body) {
      invalid();
      continue;
    }
    implementations.add(family.implementation);
    const parent = inventory.parents.get(implementation);
    let previous = -1;
    for (const definition of family.headers) {
      const header = declarations.get(definition);
      if (header === undefined || parent == null || inventory.parents.get(header) !== parent || header.body !== null
        || header.name === null || implementation.name === null || header.name.text !== implementation.name.text
        || header.tsonic.body !== null || header.tsonic.signatures.length !== 1 || header.tsonic.signatures[0]?.role !== "advertised"
        || header.tsonic.signatures[0].body !== null || header.id <= previous || header.id >= implementation.id
        || headers.has(definition)) {
        invalid();
        continue;
      }
      if (previous === -1) {
        if (header.id <= earliest) invalid();
        earliest = header.id;
      }
      previous = header.id;
      headers.add(definition);
    }
  }
  for (const [definition, node] of declarations) {
    const endpoints = node.tsonic.signatures;
    if (endpoints.length === 0 && !headers.has(definition)) continue;
    const role = node.body !== null ? "api-body" : headers.has(definition) ? "advertised" : "api-signature";
    if (endpoints.length !== 1 || endpoints[0]?.role !== role || endpoints[0].body !== node.tsonic.body)
      report("candidate-endpoints", { kind: "definition", definition }, "a function retains only its own callable endpoint");
  }
}

export const binaryOperatorOf: BinaryOperatorOf = token => {
  switch (token) {
    case "PlusToken": case "PlusEqualsToken": return "+";
    case "MinusToken": case "MinusEqualsToken": return "-";
    case "AsteriskToken": case "AsteriskEqualsToken": return "*";
    case "SlashToken": case "SlashEqualsToken": return "/";
    case "PercentToken": case "PercentEqualsToken": return "%";
    case "AsteriskAsteriskToken": case "AsteriskAsteriskEqualsToken": return "**";
    case "AmpersandToken": case "AmpersandEqualsToken": return "&";
    case "BarToken": case "BarEqualsToken": return "|";
    case "CaretToken": case "CaretEqualsToken": return "^";
    case "LessThanLessThanToken": case "LessThanLessThanEqualsToken": return "<<";
    case "GreaterThanGreaterThanToken": case "GreaterThanGreaterThanEqualsToken": return ">>";
    case "GreaterThanGreaterThanGreaterThanToken": case "GreaterThanGreaterThanGreaterThanEqualsToken": return ">>>";
    case "LessThanToken": return "<";
    case "LessThanEqualsToken": return "<=";
    case "GreaterThanToken": return ">";
    case "GreaterThanEqualsToken": return ">=";
    case "EqualsEqualsToken": return "==";
    case "ExclamationEqualsToken": return "!=";
    case "EqualsEqualsEqualsToken": return "===";
    case "ExclamationEqualsEqualsToken": return "!==";
    case "InKeyword": return "in";
    case "InstanceOfKeyword": return "instanceof";
    case "QuestionQuestionToken": case "AmpersandAmpersandToken": case "BarBarToken": case "EqualsToken": case "BarBarEqualsToken": case "AmpersandAmpersandEqualsToken": case "QuestionQuestionEqualsToken": case "CommaToken": return null;
  }
};

export const compoundAssignmentOperatorOf: CompoundAssignmentOperatorOf = token => {
  switch (token) {
    case "PlusEqualsToken": case "MinusEqualsToken": case "AsteriskEqualsToken": case "AsteriskAsteriskEqualsToken":
    case "SlashEqualsToken": case "PercentEqualsToken": case "AmpersandEqualsToken": case "BarEqualsToken":
    case "CaretEqualsToken": case "LessThanLessThanEqualsToken": case "GreaterThanGreaterThanEqualsToken":
    case "GreaterThanGreaterThanGreaterThanEqualsToken":
      return binaryOperatorOf(token);
    default: return null;
  }
};

export const shortCircuitOperatorOf: ShortCircuitOperatorOf = (token, role) => {
  if (role === "assignment") {
    return token === "AmpersandAmpersandEqualsToken" ? "and" : token === "BarBarEqualsToken" ? "or"
      : token === "QuestionQuestionEqualsToken" ? "coalesce" : null;
  }
  return token === "AmpersandAmpersandToken" ? "and" : token === "BarBarToken" ? "or" : token === "QuestionQuestionToken" ? "coalesce" : null;
};

export const prefixOperatorOf: PrefixOperatorOf = token => {
  switch (token) {
    case "PlusToken": return "+";
    case "MinusToken": return "-";
    case "ExclamationToken": return "!";
    case "TildeToken": return "~";
    case "PlusPlusToken": return "++";
    case "MinusMinusToken": return "--";
  }
};

interface HirOperation {
  readonly operator: HirUnaryOperator | HirBinaryOperator;
  readonly operands: readonly NodeId[];
}

function operationOf(node: HirNode): HirOperation | null {
  if (node.kind === "BinaryExpression") {
    const operator = binaryOperatorOf(node.operatorToken.kind);
    return operator === null ? null : { operator, operands: [node.left.id, node.right.id] };
  }
  if (node.kind === "PostfixUnaryExpression" || node.kind === "PrefixUnaryExpression" && node.tsonic.role !== "type-literal")
    return { operator: prefixOperatorOf(node.operator), operands: [node.operand.id] };
  if (node.kind === "DeleteExpression" || node.kind === "TypeOfExpression" || node.kind === "VoidExpression")
    return { operator: node.kind === "DeleteExpression" ? "delete" : node.kind === "TypeOfExpression" ? "typeof" : "void", operands: [node.expression.id] };
  return null;
}

interface HirWriteFit {
  readonly value: HirNode;
  readonly destination: HirNode;
}

function writeFitOf(node: HirNode): HirWriteFit | null {
  if (node.kind === "BinaryExpression") {
    switch (node.operatorToken.kind) {
      case "EqualsToken": return { value: node.right, destination: node.left };
      case "PlusEqualsToken": case "MinusEqualsToken": case "AsteriskAsteriskEqualsToken":
      case "AsteriskEqualsToken": case "SlashEqualsToken": case "PercentEqualsToken":
      case "AmpersandEqualsToken": case "BarEqualsToken": case "CaretEqualsToken":
      case "LessThanLessThanEqualsToken": case "GreaterThanGreaterThanGreaterThanEqualsToken":
      case "GreaterThanGreaterThanEqualsToken": case "BarBarEqualsToken":
      case "AmpersandAmpersandEqualsToken": case "QuestionQuestionEqualsToken":
        return { value: node, destination: node.left };
      case "QuestionQuestionToken": case "AsteriskAsteriskToken": case "AsteriskToken":
      case "SlashToken": case "PercentToken": case "PlusToken":
      case "MinusToken": case "LessThanLessThanToken": case "GreaterThanGreaterThanToken":
      case "GreaterThanGreaterThanGreaterThanToken": case "LessThanToken": case "LessThanEqualsToken":
      case "GreaterThanToken": case "GreaterThanEqualsToken": case "InstanceOfKeyword":
      case "InKeyword": case "EqualsEqualsToken": case "EqualsEqualsEqualsToken":
      case "ExclamationEqualsEqualsToken": case "ExclamationEqualsToken": case "AmpersandToken":
      case "BarToken": case "CaretToken": case "AmpersandAmpersandToken":
      case "BarBarToken": case "CommaToken":
        return null;
    }
  }
  if ((node.kind === "PrefixUnaryExpression" || node.kind === "PostfixUnaryExpression") &&
    (node.operator === "PlusPlusToken" || node.operator === "MinusMinusToken"))
    return { value: node, destination: node.operand };
  if ((node.kind === "VariableDeclaration" || node.kind === "Parameter" || node.kind === "PropertyDeclaration" ||
    node.kind === "EnumMember" || node.kind === "BindingElement") && node.initializer !== null)
    return { value: node.initializer, destination: node };
  return null;
}

function authoredReturnType(body: HirBody | null, inventory: HirInventory): TypeNode<CheckedPhase> | null {
  if (body === null) return null;
  const callable = inventory.parents.get(body.root);
  switch (callable?.kind) {
    case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunction": case "MethodDeclaration": case "GetAccessor":
      return "body" in callable.tsonic && callable.tsonic.body === body.body ? callable.type : null;
    default: return null;
  }
}

function obligationViolations(module: HirModule, inventory: HirInventory, context: HirVerificationContext,
  paths: HirIdentityPaths, report: HirReport): void {
  const moduleSite: HirSite = { kind: "module", module: module.module };
  const seen = new Set<number>();
  for (const root of module.obligations) {
    const site: HirSite = { kind: "node", node: root.owner };
    if (!validHirIndex(root.diagnostic) || module.checkerDiagnostics[root.diagnostic] === undefined || seen.has(root.diagnostic))
      report("diagnostic-reference", site, "diagnostic root must name one existing diagnostic");
    seen.add(root.diagnostic);
    const ownerEntry = localSourceEntry(root.owner, module, inventory, paths);
    const owner = ownerEntry === null ? null : ownerEntry.node;
    if (ownerEntry === null)
      report("diagnostic-root-owner", site, "diagnostic root must be an existing node in this module");
    const diagnostic = module.checkerDiagnostics[root.diagnostic];
    if (diagnostic !== undefined && diagnostic.site.kind === "source" && owner !== null &&
      (diagnostic.site.origin.module !== module.module || diagnostic.site.origin.start < owner.loc.pos ||
        diagnostic.site.origin.start + diagnostic.site.origin.length > owner.loc.end))
      report("diagnostic-root-owner", site, "diagnostic source range must be inside its exact root");
    if (root.obligations.length === 0) report("obligation-complete", site, "a discharge root requires its complete nonempty obligations");
    const present: readonly [Set<HirNode>, Set<HirNode>, Set<HirNode>] = [new Set(), new Set(), new Set()];
    root.obligations.forEach((obligation, ordinal) => {
      if (!Object.is(obligation.ordinal, ordinal)) report("obligation-order", site, "obligations must retain dense declared order");
      const occurrenceEntry = inventory.entriesById.get(obligation.occurrence.node);
      const reference: SourceNodeRef = { kind: "body", value: obligation.occurrence };
      const associated = ownerEntry !== null && occurrenceEntry !== undefined && sourceNodeExists(reference, module, inventory, context, paths) &&
        containsHirNode(ownerEntry, occurrenceEntry) && ownerEntry.sourceBody === occurrenceEntry.sourceBody;
      if (!associated)
        report("obligation-complete", site, "every obligation must belong to its diagnostic root");
      if (occurrenceEntry === undefined) return;
      const occurrence = occurrenceEntry.node;
      if (obligation.kind === "operator") {
        const operation = operationOf(occurrence);
        if (operation === null || obligation.operator !== operation.operator ||
          obligation.operands.length !== operation.operands.length || obligation.operands.some((operand, index) =>
            operand.body !== obligation.occurrence.body || operand.node !== operation.operands[index]))
          report("obligation-complete", site, "operator obligation must retain all actual operands in order");
        else if (associated) present[1].add(occurrence);
      } else if (obligation.kind === "index") {
        if (occurrence.kind !== "ElementAccessExpression" || obligation.receiver.node !== occurrence.expression.id ||
          obligation.key.node !== occurrence.argumentExpression.id || obligation.receiver.body !== obligation.occurrence.body ||
          obligation.key.body !== obligation.occurrence.body)
          report("obligation-complete", site, "index obligation must retain the actual receiver and key");
        else if (associated) present[2].add(occurrence);
      } else if (obligation.kind === "write-fit") {
        const expected = writeFitOf(occurrence);
        const value = localSourceEntry({ kind: "body", value: obligation.value }, module, inventory, paths);
        if (occurrence.kind === "ReturnStatement") {
          const annotation = authoredReturnType(occurrenceEntry.body, inventory);
          if (occurrence.expression === null || value?.node !== occurrence.expression || value.body !== occurrenceEntry.body
            || annotation?.tsonic.type.kind !== "available" || annotation.tsonic.type.value !== obligation.destinationType
            || localSourceNode(obligation.destination, module, inventory, paths) !== annotation)
            report("obligation-complete", site, "return write-fit must retain its actual value and annotated completion");
        } else if (expected !== null) {
          const body = inventory.owners.get(expected.value);
          const annotation = occurrence.kind === "VariableDeclaration" || occurrence.kind === "Parameter" ||
            occurrence.kind === "PropertyDeclaration" ? occurrence.type : null;
          if (body === undefined || !Object.is(obligation.value.node, expected.value.id) || obligation.value.body !== body.body ||
            localSourceNode(obligation.destination, module, inventory, paths) !== (annotation ?? expected.destination) ||
            annotation !== null && (annotation.tsonic.type.kind !== "available" || annotation.tsonic.type.value !== obligation.destinationType))
            report("obligation-complete", site, "write-fit obligation must retain its actual value and destination");
          else if (associated) present[0].add(occurrence);
        } else if (value === null || !containsHirNode(occurrenceEntry, value))
          report("obligation-complete", site, "write-fit value must belong to its actual occurrence subtree");
      }
    });
    if (ownerEntry !== null && root.obligations.length > 0 &&
      (present[0].size < ownerEntry.required[0] || present[1].size < ownerEntry.required[1] || present[2].size < ownerEntry.required[2]))
      report("obligation-complete", site, "root must retain each syntactically required obligation");
  }
  for (const diagnostic of module.checkerDiagnostics) if (diagnostic.site.kind === "source" &&
    (!validHirIndex(diagnostic.site.origin.length) ||
      !validRange(diagnostic.site.origin.start, diagnostic.site.origin.start + diagnostic.site.origin.length)))
    report("origin-range", moduleSite, "diagnostic source range must be valid");
}

function magnitude(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function normalizedRational(value: ExactRational): boolean {
  if (value.denominator <= 0n || value.negativeZero && value.numerator !== 0n) return false;
  let left = magnitude(value.numerator);
  let right = value.denominator;
  while (right !== 0n) {
    const remainder = left % right;
    left = right;
    right = remainder;
  }
  return left === 1n;
}

interface DecimalToken {
  readonly coefficient: bigint;
  readonly exponent: bigint;
  readonly negative: boolean;
}

function numericToken(text: string): DecimalToken | null {
  const negative = text.startsWith("-");
  const signLength = negative || text.startsWith("+") ? 1 : 0;
  const unsigned = text.slice(signLength);
  if (/^0(?:[xX][0-9a-fA-F](?:_?[0-9a-fA-F])*|[oO][0-7](?:_?[0-7])*|[bB][01](?:_?[01])*)$/u.test(unsigned))
    return { coefficient: BigInt(unsigned.replace(/_/gu, "")), exponent: 0n, negative };
  if (!/^[+-]?(?:[0-9](?:_?[0-9])*(?:\.(?:[0-9](?:_?[0-9])*)?)?|\.[0-9](?:_?[0-9])*)(?:[eE][+-]?[0-9](?:_?[0-9])*)?$/u.test(text)) return null;
  const normalized = unsigned.replace(/_/gu, "");
  const exponentAt = normalized.search(/[eE]/u);
  const mantissa = exponentAt < 0 ? normalized : normalized.slice(0, exponentAt);
  const exponent = exponentAt < 0 ? 0n : BigInt(normalized.slice(exponentAt + 1));
  const pointAt = mantissa.indexOf(".");
  const fractionLength = pointAt < 0 ? 0 : mantissa.length - pointAt - 1;
  const coefficient = BigInt(pointAt < 0 ? mantissa : mantissa.slice(0, pointAt) + mantissa.slice(pointAt + 1));
  return { coefficient, exponent: exponent - BigInt(fractionLength), negative };
}

function tokenMatchesRational(token: DecimalToken, value: ExactRational): boolean {
  if (!normalizedRational(value)) return false;
  if (token.coefficient === 0n) return value.numerator === 0n && value.negativeZero === token.negative;
  if (value.numerator === 0n || (value.numerator < 0n) !== token.negative) return false;
  const bound = BigInt(token.coefficient.toString().length + magnitude(value.numerator).toString().length + value.denominator.toString().length);
  if (magnitude(token.exponent) > bound) return false;
  const coefficient = token.negative ? -token.coefficient : token.coefficient;
  return token.exponent >= 0n
    ? coefficient * 10n ** token.exponent * value.denominator === value.numerator
    : coefficient * value.denominator === value.numerator * 10n ** -token.exponent;
}

function literalMatches(value: LiteralValue | LiteralTypeValue): boolean {
  if (value.kind === "number") {
    if (!("token" in value)) return normalizedRational(value.value);
    const parsed = numericToken(value.token);
    return parsed !== null && tokenMatchesRational(parsed, value.value);
  }
  if (value.kind === "bigint" && "token" in value) return bigintTokenMatches(value.token, value.value);
  return true;
}

function bigintTokenMatches(text: string, value: bigint): boolean {
  if (!/^[+-]?(?:[0-9](?:_?[0-9])*|0[xX][0-9a-fA-F](?:_?[0-9a-fA-F])*|0[oO][0-7](?:_?[0-7])*|0[bB][01](?:_?[01])*)n$/u.test(text)) return false;
  const unsigned = text.replace(/_/gu, "").slice(0, -1);
  const negative = unsigned.startsWith("-");
  const digits = negative || unsigned.startsWith("+") ? unsigned.slice(1) : unsigned;
  return (negative ? -BigInt(digits) : BigInt(digits)) === value;
}

function literalViolations(inventory: HirInventory, report: HirReport,
  roots: readonly HirDataRoot[]): void {
  for (const entry of inventory.entries) {
    const node = entry.node;
    const metadata = node.tsonic;
    if (metadata === null || !("literal" in metadata)) continue;
    const literal = metadata.literal;
    const site: HirSite = { kind: "node", node: entry.source };
    const exact = literalMatches(literal);
    if (!exact) report("literal-exact", site, "literal must preserve its normalized exact authored value");
    let numericMismatch = false;
    if (exact && node.kind === "NumericLiteral" && literal.kind === "number") {
      const token = numericToken(node.text);
      numericMismatch = token === null || !tokenMatchesRational(token, literal.value);
    }
    if (exact && node.kind === "BigIntLiteral" && literal.kind === "bigint")
      numericMismatch = !bigintTokenMatches(node.text, literal.value);
    if (node.kind === "NumericLiteral" && literal.kind !== "number" ||
      node.kind === "BigIntLiteral" && literal.kind !== "bigint" ||
      numericMismatch ||
      (node.kind === "StringLiteral" || node.kind === "NoSubstitutionTemplateLiteral") &&
        (literal.kind !== "string" || literal.value !== node.text) ||
      node.kind === "TrueKeyword" && (literal.kind !== "boolean" || !literal.value) ||
      node.kind === "FalseKeyword" && (literal.kind !== "boolean" || literal.value) ||
      node.kind === "NullKeyword" && literal.kind !== "absence")
      report("literal-exact", site, "literal category and value must match its syntax");
    if (node.kind === "PrefixUnaryExpression" && (literal.kind === "number" || literal.kind === "bigint")) {
      const operand = node.operand;
      const token = operand.kind === "NumericLiteral" || operand.kind === "BigIntLiteral" ?
        numericToken(`${node.operator === "MinusToken" ? "-" : ""}${operand.kind === "BigIntLiteral" ? operand.text.replace(/n$/u, "") : operand.text}`) : null;
      if ((node.operator !== "PlusToken" && node.operator !== "MinusToken") || token === null ||
        (literal.kind === "number" ? !tokenMatchesRational(token, literal.value) : token.exponent !== 0n ||
          (token.negative ? -token.coefficient : token.coefficient) !== literal.value))
        report("literal-exact", site, "unary literal must preserve the actual operand and sign");
    }
  }
  for (const root of roots) walkHirData(root, data => {
    const reference = data.reference;
    if (reference.kind === "MemberKey" && reference.value.kind === "number" &&
      !normalizedRational(reference.value.value)) report("literal-exact", data.site, "numeric member key must retain a normalized exact rational");
  });
}

export const verifyHir: VerifyHir = (module, context) => {
  const hirSchema = createHirSchema();
  const violations: Violation<HirRule, HirSite>[] = [];
  const report: HirReport = (rule, site, reason) => { violations.push({ rule, site, detail: [{ kind: "text", value: reason }] }); };
  const paths = createHirIdentityPaths(context);
  const inventory = createHirInventory(module);
  syntaxViolations(module, inventory, context, report);
  declarationViolations(module, inventory, paths, report);
  callableFamilyViolations(module, inventory, report);
  const arenas = bodyViolations(module, inventory, paths, report);
  const roots = verificationRoots(module, inventory);
  verifyHirReferences(roots, module, inventory, context, paths, report);
  verifyExportBindings(roots, module, inventory, context, paths, report);
  const requests: HirBindingRequest[] = [];
  sourceAssociationViolations(module, inventory, context, paths, arenas, requests, report);
  literalViolations(inventory, report, roots);
  obligationViolations(module, inventory, context, paths, report);
  const readers: HirCaptureReaders = {
    nodeOf: reference => sourceNodeData(reference, module, inventory, context, paths),
  };
  verifyHirCaptures(inventory.entries, readers, report, hirSchema, requests);
  verifyHirPlaces(inventory, report);
  violations.push(...verifyBindingVectors(requests, context, reference => readers.nodeOf(reference)?.node ?? null));
  return (violations);
};
