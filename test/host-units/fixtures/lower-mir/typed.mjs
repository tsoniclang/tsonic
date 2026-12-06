// Builders for complete typed bodies (TirBody) used as inputs of the lower-mir cases.
// A program file writes its typed tree as nested node descriptions; `seal` assigns node identities
// in pre-order and resolves labels. Nothing here computes a lowering result.

import { nativeFactsFixture } from "../native-facts.mjs";

const selectedNativeFacts = nativeFactsFixture();
export const MODULE = "M[P[p];m]";
// Every definition and body identity a program names is recorded, so that the MIR verifier's context can answer for it.
const KNOWN = new Set();
const OWNERS = new Map();
const ENDPOINTS = new Map();
export const def = name => { const id = `D[${MODULE};${name}]`; KNOWN.add(id); return id; };
export const bodyId = (name, role = "function", ordinal = 0) => {
  const id = `B[${def(name)};${role};${ordinal}]`;
  OWNERS.set(id, def(name));
  return id;
};
export const PARAMETRIC = { kind: "parametric" };
export const EMPTY_BINDINGS = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };
export const SELECTED_BINDINGS = { kind: "instantiated", bindings: EMPTY_BINDINGS };
export const instanceOf = (name, role = "function") => ({ body: bodyId(name, role), bindings: SELECTED_BINDINGS });
const LOC = { pos: 0, end: 512 };

// ---- type table -------------------------------------------------------------------------
// One table for all programs. `T.<name>` is the TyId; `SIG.<name>` the SigId.
const terms = [];
const signatures = [];
export const T = {};
export const SIG = {};
const term = (name, value) => { T[name] = terms.length; terms.push(value); return T[name]; };
const member = (owner, key, type, optional = false) => {
  const origin = { kind: "declared", declaration: def(`${owner}.${key}`) };
  return { key: { kind: "text", value: key }, origins: [origin], readOrigins: [origin], writeOrigins: [origin],
    kind: "property", read: type, write: type, optional, readonly: false };
};
term("void", { kind: "intrinsic", intrinsic: "void" });
term("bool", { kind: "primitive", primitive: "bool" });
term("string", { kind: "string" });
term("int32", { kind: "primitive", primitive: "int32" });
term("unknown", { kind: "intrinsic", intrinsic: "unknown" });
term("absence", { kind: "intrinsic", intrinsic: "absence" });
term("uint32", { kind: "primitive", primitive: "uint32" });
term("int32Array", { kind: "array", element: T.int32, readonly: false });
term("int32Fixed4", { kind: "fixed-array", element: T.int32, extent: { length: 4n, runtimeBase: "number" } });
term("int32Rows", { kind: "array", element: T.int32Array, readonly: false });
term("int32Fixed4Rows", { kind: "array", element: T.int32Fixed4, readonly: false });
term("int32Fixed4Grid", { kind: "fixed-array", element: T.int32Fixed4, extent: { length: 4n, runtimeBase: "number" } });
term("int32Pair", { kind: "tuple", elements: [{ kind: "required", type: T.int32, declaration: null }, { kind: "required", type: T.int32, declaration: null }], readonly: false });
term("optInt32", { kind: "optional", value: T.int32 });
term("inner", { kind: "shape", members: [member("Inner", "x", T.int32)], indexes: [], calls: [], constructs: [] });
term("outer", { kind: "shape", members: [member("Outer", "inner", T.inner)], indexes: [], calls: [], constructs: [] });
term("counter", { kind: "shape", members: [member("Counter", "count", T.int32)], indexes: [], calls: [], constructs: [] });
term("optCounter", { kind: "optional", value: T.counter });
term("boxV", { kind: "shape", members: [member("Box", "v", T.int32)], indexes: [], calls: [], constructs: [] });
term("optBoxV", { kind: "optional", value: T.boxV });
term("holder", { kind: "shape", members: [member("Holder", "x", T.optBoxV)], indexes: [], calls: [], constructs: [] });
term("abRecord", { kind: "shape", members: [member("AB", "a", T.int32), member("AB", "b", T.int32, true)], indexes: [], calls: [], constructs: [] });
export const signature = (name, parameters, result, receiver = null, kind = "call") => {
  if (name in SIG) throw new Error(`Signature ${name} is declared twice; declare signatures at module level.`);
  SIG[name] = signatures.length;
  signatures.push({ id: SIG[name], declaration: def(name), owner: null, composition: null, kind, typeParameters: [],
    receiver, parameters: parameters.map(([parameter, type, kind = "required", initializer = null, passing = "by-value", acceptsOmission = kind !== "required"]) =>
      ({ declaration: def(`${name}.${parameter}`), kind, type, passing, initializer, acceptsOmission })), result });
  return SIG[name];
};
term("fnVoidToInt32", { kind: "callable", calls: [signature("()=>int32", [], T.int32)], constructs: [] });
term("fnVoidToVoid", { kind: "callable", calls: [signature("()=>void", [], T.void)], constructs: [] });
export const declareType = term;
export const TABLE = { terms, signatures };

// ---- decisions (COMMON-DATA §3) -----------------------------------------------------------
// The execution of an operation decision: a pure value computation, or an invocation with whether it writes
// existing storage and its failure kind ("none", "unwind" or "abort").
export const PURE = { kind: "pure" };
export const invoking = (failure, writesStorage) => ({ kind: "invocation", writesStorage, failure });
export const selected = (operation, operands, result, execution = PURE) =>
  ({ kind: "selected", operation, operands, result, execution });
export const native = (operator, carrier, operands, result, execution = PURE) =>
  selected({ kind: "native-operator", operator, carrier }, operands, result, execution);
export const typedOperation = decision => ({ decision, permissionScope: null });
export const decided = decision => ({ kind: "decided", decision });
export const operation = decision => decided(typedOperation(decision));
// The location of an access decision: data reached without a check, or with a required check and its failure kind.
// `receiver` is "in-place" or "by-reference".
export const direct = receiver => ({ kind: "data", check: { kind: "none" }, receiver });
export const checked = (failure, receiver) =>
  ({ kind: "data", check: { kind: "required", failure }, receiver });
export const memberDecision = (key, read, write, location) => ({
  key: { kind: "text", value: key }, origins: [], selectedDeclarations: [], primary: null,
  read, write, getter: null, setter: null, bindings: EMPTY_BINDINGS, location });
export const selection = (key, read, write, location) =>
  decided({ decision: memberDecision(key, read, write, location), getter: null, setter: null });
export const narrowed = (source, result, failure) =>
  ({ kind: "narrowed", source, result, proof: { kind: "identity" }, failure });

export function nativeIndex(receiver, key, access, failure, facts = selectedNativeFacts) {
  const term = TABLE.terms[receiver];
  if (term.kind !== "array" && term.kind !== "fixed-array") throw new Error("An index fixture requires its actual array carrier.");
  const holding = facts.carrierHolding.find(row => row.carrier === term.kind)?.holding;
  if (holding === undefined) throw new Error("An index fixture requires the selected holding of its carrier.");
  const storage = term.element;
  const index = { carrier: term.kind, holding, receiver, key, failure, read: access === "write" ? null : storage,
    write: access === "read" ? null : storage, writeCheck: access === "read" ? null : facts.destinationCheck };
  if (access === "read") return { ...value(storage), role: "value", index };
  return { role: "assignment-target", index, access: access === "write" ? { kind: "write", storage }
    : { kind: "read-write", storage, read: storage, narrowing: null, evidenceIndex: null } };
}

export const endpoint = (name, role, signatureId, withBody = true) => {
  const made = { declaration: def(name), role, signature: signatureId, body: withBody ? bodyId(name) : null };
  const family = ENDPOINTS.get(made.declaration) ?? [];
  if (!family.some(other => other.role === made.role && other.signature === made.signature && other.body === made.body)) family.push(made);
  ENDPOINTS.set(made.declaration, family);
  return made;
};
const NO_SCOPE = { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] };
export function offeredEntries(signature) {
  const fixed = signature.parameters.filter(parameter => parameter.kind !== "rest");
  const entries = [fixed.length];
  for (let position = fixed.length - 1; position >= 0 && fixed[position].acceptsOmission; position -= 1) entries.push(position);
  return entries;
}
/** The context `verifyMir` needs for a graph lowered from `program`: its typed body, the type table, and the declarations and body owners the programs name. */
export const verificationContext = program => ({
  selectedNativeFacts: program.nativeFacts ?? selectedNativeFacts,
  requiredEntries: offeredEntries(TABLE.signatures[program.tir.signature]),
  limits: { maximumWork: 1000000 }, source: program.tir, bodyOf: program.bodyOf ?? (() => null), types: TABLE,
  declarationOf: definition => KNOWN.has(definition) ? { scope: NO_SCOPE, parameterCount: 0, endpoints: ENDPOINTS.get(definition) ?? [] } : null,
  bodyOwner: body => OWNERS.get(body) ?? null,
});
export const mapped = (parameter, argument, passing = "by-value") =>
  ({ kind: "argument", parameter, argument, component: null, passing });
export const omittedMapping = (parameter, type) => ({ kind: "omitted", parameter, type });
export const defaultMapping = (parameter, name) => ({ kind: "default", parameter, initializer: bodyId(name, "default") });
export const application = (name, signatureId, parameters, result, extra = {}) => ({
  candidate: 0, advertised: endpoint(name, "advertised", signatureId), api: endpoint(name, "api-body", signatureId),
  bindings: EMPTY_BINDINGS, implementationBindings: EMPTY_BINDINGS, parameters,
  completion: { signature: signatureId, completion: result, yielded: null, sent: null }, result, activation: null, ...extra });
export const callee = (name, signatureId, parameters, result, extra = {}) =>
  ({ decision: application(name, signatureId, parameters, result, extra), activation: instanceOf(name) });

// ---- typed payloads -----------------------------------------------------------------------
export const value = (type, extra = {}) => ({ type, convertedType: type, conversion: { kind: "identity" }, narrowing: null,
  evidenceIndex: null, demand: { kind: "always" }, ...extra });
export const list = (...nodes) => ({ $list: true, nodes });
const token = kind => ({ kind, tsonic: null });

// A program gets its builders bound to its body identity.
export function builders(name, role = "function") {
  const body = bodyId(name, role);
  const localRef = local => ({ body, local });
  const nodeRef = node => ({ body, node });
  const b = {
    body, localRef, nodeRef,
    id: (text, local, type, extra = {}) => ({ kind: "Identifier", text,
      tsonic: { ...value(type, extra.value), role: extra.role ?? "value", resolution: { kind: "local", local: localRef(local) }, ...extra.payload } }),
    target: (text, local, storage, access = { kind: "write", storage }) => ({ kind: "Identifier", text,
      tsonic: { role: "assignment-target", resolution: { kind: "local", local: localRef(local) }, access } }),
    global: (text, definition, type) => ({ kind: "Identifier", text,
      tsonic: { ...value(type), role: "value", resolution: { kind: "definition", definition: def(definition), aliases: [] } } }),
    undefined: () => ({ kind: "Identifier", text: "undefined",
      tsonic: { ...value(T.absence), role: "value", resolution: { kind: "intrinsic-value", intrinsic: "undefined" } } }),
    declName: (text, local) => ({ kind: "Identifier", text,
      tsonic: { role: "declaration-name", declaration: { kind: "local", local: localRef(local) }, storage: null } }),
    propertyName: text => ({ kind: "Identifier", text, tsonic: { role: "property-name", key: { kind: "text", value: text } } }),
    label: (text, target) => ({ kind: "Identifier", text, tsonic: at => ({ role: "label", target: nodeRef(at(target)) }) }),
    num: (text, type) => ({ kind: "NumericLiteral", text, tokenFlags: [],
      tsonic: { ...value(type), role: "value", value: { numerator: BigInt(text), denominator: 1n, negativeZero: false } } }),
    keyword: (kind, type, role = "value") => ({ kind, tsonic: { ...value(type), role } }),
    paren: (expression, type) => ({ kind: "ParenthesizedExpression", expression, tsonic: value(type) }),
    binary: (left, operator, right, payload) => ({ kind: "BinaryExpression", modifiers: null, left, type: null,
      operatorToken: token(operator), right, tsonic: payload }),
    arithmetic: (left, operator, right, type, decision) =>
      b.binary(left, operator, right, { ...value(type), role: "arithmetic", operation: operation(decision) }),
    comparison: (left, operator, right, decision) =>
      b.binary(left, operator, right, { ...value(T.bool), role: "comparison", operation: operation(decision) }),
    prefix: (operand, operator, type, decision) => ({ kind: "PrefixUnaryExpression", operand, operator,
      tsonic: { ...value(type), role: "value", operation: operation(decision) } }),
    sequence: (left, right, type) => b.binary(left, "CommaToken", right, { ...value(type), role: "sequence" }),
    assign: (left, operator, right, type, storage, calculation = null, select = null) =>
      b.binary(left, operator, right, { ...value(type), role: "assignment", storage,
        calculation: calculation === null ? null : operation(calculation), selection: select }),
    property: (expression, text, payload) => ({ kind: "PropertyAccessExpression", expression, questionDotToken: null,
      name: b.propertyName(text), tsonic: payload }),
    element: (expression, argumentExpression, payload) => ({ kind: "ElementAccessExpression", expression, questionDotToken: null,
      argumentExpression, tsonic: payload }),
    read: (type, select, extra = {}) => ({ ...value(type, extra), role: "value", selection: select }),
    write: (select, storage) => ({ role: "assignment-target", selection: select, access: { kind: "write", storage } }),
    readWrite: (select, storage, read = storage) => ({ role: "assignment-target", selection: select,
      access: { kind: "read-write", storage, read, narrowing: null, evidenceIndex: null } }),
    nonNull: (expression, type, narrowing) => ({ kind: "NonNullExpression", expression, tsonic: value(type, { narrowing }) }),
    call: (expression, args, type, makeApplication, extra = {}) => ({ kind: "CallExpression", expression, questionDotToken: null,
      typeArguments: null, arguments: list(...args),
      tsonic: at => ({ ...value(type), application: decided(makeApplication(at)), operation: null, ...extra }) }),
    construct: (expression, args, type, makeApplication) => ({ kind: "NewExpression", expression, typeArguments: null,
      arguments: list(...args), tsonic: at => ({ ...value(type), application: decided(makeApplication(at)), operation: null }) }),
    postfix: (operand, operator, type, storage, decision) => ({ kind: "PostfixUnaryExpression", operand, operator,
      tsonic: { ...value(type), storage, operation: operation(decision) } }),
    block: (...statements) => ({ kind: "Block", statements: list(...statements), multiLine: true, tsonic: null }),
    expressionStatement: expression => ({ kind: "ExpressionStatement", expression, tsonic: null }),
    returns: expression => ({ kind: "ReturnStatement", expression, tsonic: null }),
    throws: expression => ({ kind: "ThrowStatement", expression, tsonic: null }),
    ifElse: (expression, thenStatement, elseStatement = null) => ({ kind: "IfStatement", expression, thenStatement, elseStatement, tsonic: null }),
    whileLoop: (expression, statement) => ({ kind: "WhileStatement", statement, expression, tsonic: null }),
    forLoop: (initializer, condition, incrementor, statement) => ({ kind: "ForStatement", statement, initializer, condition, incrementor, tsonic: null }),
    forOf: (initializer, expression, statement, protocol, awaited = false) => ({ kind: "ForOfStatement",
      awaitModifier: awaited ? token("AwaitKeyword") : null, initializer, expression, statement, tsonic: { role: "protocol", protocol: decided(protocol) } }),
    declare: (declarations, role = { role: "ordinary" }) => ({ kind: "VariableStatement", modifiers: null,
      declarationList: { kind: "VariableDeclarationList", declarations: list(...declarations), tsonic: role }, tsonic: null }),
    declarationList: (declarations, role = { role: "ordinary" }) =>
      ({ kind: "VariableDeclarationList", declarations: list(...declarations), tsonic: role }),
    variable: (nameNode, local, storage, initializer = null, initializerBody = null) => ({ kind: "VariableDeclaration", name: nameNode,
      exclamationToken: null, type: null, initializer,
      tsonic: { declaration: { kind: "local", local: localRef(local) }, storage, initializer: initializerBody } }),
    tryStatement: (tryBlock, catchClause, finallyBlock) => ({ kind: "TryStatement", tryBlock, catchClause, finallyBlock, tsonic: null }),
    catchClause: (variableDeclaration, block) => ({ kind: "CatchClause", variableDeclaration, block, tsonic: null }),
    switchStatement: (expression, clauses) => ({ kind: "SwitchStatement", expression,
      caseBlock: { kind: "CaseBlock", clauses: list(...clauses), tsonic: null }, tsonic: null }),
    caseClause: (expression, equality, ...statements) => ({ kind: "CaseClause", expression, statements: list(...statements), tsonic: { operation: operation(equality) } }),
    defaultClause: (...statements) => ({ kind: "DefaultClause", expression: null, statements: list(...statements), tsonic: null }),
    breaks: (target, labelNode = null) => ({ kind: "BreakStatement", label: labelNode,
      tsonic: at => ({ target: nodeRef(at(target)), initializer: null }) }),
    continues: (target, labelNode = null) => ({ kind: "ContinueStatement", label: labelNode,
      tsonic: at => ({ target: nodeRef(at(target)), initializer: null }) }),
    labeled: (labelNode, statement, self) => ({ kind: "LabeledStatement", label: labelNode, statement,
      tsonic: at => ({ target: nodeRef(at(self)), initializer: null }) }),
    awaits: (expression, type, protocol) => ({ kind: "AwaitExpression", expression, tsonic: { ...value(type), protocol: decided(protocol) } }),
    yields: (expression, type, protocol, delegate = false) => ({ kind: "YieldExpression",
      asteriskToken: delegate ? token("AsteriskToken") : null, expression, tsonic: { ...value(type), protocol: decided(protocol) } }),
  };
  return b;
}

// ---- protocols ----------------------------------------------------------------------------
export const step = (role, decision, stepCallee = null) => ({ role, operation: typedOperation(decision), callee: stepCallee });
export const protocol = (kind, steps, valueType, completion = T.void, extra = {}) =>
  ({ kind, asynchronous: false, steps, value: valueType, completion, sent: null, thrown: T.unknown, ...extra });

// ---- sealing ------------------------------------------------------------------------------
const isNode = value => value !== null && typeof value === "object" && typeof value.kind === "string" && "tsonic" in value;
const isList = value => value !== null && typeof value === "object" && value.$list === true;

/** Assigns node identities in pre-order. Returns the sealed root and the label table. */
export function seal(name, root, role = "function", first = 0) {
  const body = bodyId(name, role);
  const labels = new Map();
  const pending = [];
  let next = first;
  const visit = (node, parent) => {
    const id = next;
    next += 1;
    const { $: label, tsonic, ...rest } = node;
    if (label !== undefined) {
      if (labels.has(label)) throw new Error(`Label ${label} is used twice in ${name}.`);
      labels.set(label, id);
    }
    const sealed = { id, origin: { module: MODULE, start: id, length: 1, derived: [] }, parent, flags: [], loc: LOC };
    for (const [key, child] of Object.entries(rest)) {
      sealed[key] = isNode(child) ? visit(child, id) : isList(child) ? { loc: LOC, nodes: child.nodes.map(item => visit(item, id)) } : child;
    }
    sealed.tsonic = tsonic;
    if (typeof tsonic === "function") pending.push(sealed);
    return sealed;
  };
  const sealedRoot = visit(root, null);
  const at = label => {
    if (!labels.has(label)) throw new Error(`Label ${label} is not defined in ${name}.`);
    return labels.get(label);
  };
  for (const node of pending) node.tsonic = node.tsonic(at);
  return { root: sealedRoot, labels, at, nodeRef: label => ({ body, node: at(label) }), count: next };
}

/** A complete TirBody. `locals` rows: [name, role, storage, mutable]; `params` rows: [localIndex, role, storage, initializerBody]. */
export function typedBody(name, { signature: signatureId, completion, params = [], locals = [], root, captures = [],
  nestedBodies = [], asynchronous = false, generator = false, yielded = null, sent = null, role = "function", extra = {} }) {
  const body = bodyId(name, role);
  const sealed = seal(name, root, role);
  const b = builders(name, role);
  let count = sealed.count;
  const parameters = params.map(([local, parameterRole, storage, initializer = null, passing = "by-value"]) => {
    const syntax = seal(name, { kind: "Parameter", modifiers: null,
      dotDotDotToken: parameterRole === "rest" ? token("DotDotDotToken") : null,
      name: b.declName(locals[local][0], local), questionToken: parameterRole === "optional" ? token("QuestionToken") : null,
      type: null, initializer: { kind: "none" },
      tsonic: { declaration: def(`${name}.${locals[local][0]}`), local: { body, local }, storage, passing, initializer, role: parameterRole },
    }, role, count);
    count = syntax.count;
    return syntax.root;
  });
  const parameterLocals = new Map(parameters.map(parameter => [parameter.tsonic.local.local, parameter]));
  return {
    labels: sealed.labels, at: sealed.at, nodeRef: sealed.nodeRef, nodeCount: count,
    tir: {
      body, owner: def(name), bindings: SELECTED_BINDINGS, lexicalBindings: EMPTY_BINDINGS, dependence: "parametric",
      signature: signatureId, completion, yielded, sent,
      params: parameters,
      locals: locals.map(([localName, role, storage, mutable = false, capturedFrom = null], id) => {
        const parameter = parameterLocals.get(id);
        return { id, declaration: parameter === undefined ? { kind: "body", value: { body, node: 0 } }
          : { kind: "item", value: { owner: parameter.tsonic.declaration, node: parameter.id } },
        name: localName, role, capturedFrom, mutable, storage };
      }),
      root: sealed.root, nestedBodies, captures, scopes: [], evidence: [], reachesEnd: null, asynchronous, generator, ...extra,
    },
  };
}

// ---- selected Core and library operations used by several programs -------------------------
export const core = (name, operands, result, execution) =>
  selected({ kind: "core", declaration: def(name), bindings: EMPTY_BINDINGS }, operands, result, execution);
export const library = (name, operands, result, execution) =>
  selected({ kind: "library", declaration: def(name), bindings: EMPTY_BINDINGS }, operands, result, execution);
/** The position of each step in the iteration protocol below; a record that performs a step names { protocol, step }. */
export const ARRAY_STEP = { acquire: 0, next: 1, done: 2, value: 3, finish: 4 };
/** A body `return ((…(7)…));` with `depth` parentheses. Built without recursion: the sealing walk above is recursive. */
export function deepBody(name, signatureId, depth) {
  const program = typedBody(name, { signature: signatureId, completion: T.int32, root: { kind: "Block", statements: list(), multiLine: true, tsonic: null } });
  const node = (id, parent, rest) => ({ id, origin: { module: MODULE, start: id, length: 1, derived: [] }, parent, flags: [], loc: LOC, ...rest });
  let expression = node(depth + 2, depth + 1, { kind: "NumericLiteral", text: "7", tokenFlags: [],
    tsonic: { ...value(T.int32), role: "value", value: { numerator: 7n, denominator: 1n, negativeZero: false } } });
  for (let id = depth + 1; id >= 2; id -= 1) expression = node(id, id - 1, { kind: "ParenthesizedExpression", expression, tsonic: value(T.int32) });
  const returned = node(1, 0, { kind: "ReturnStatement", expression, tsonic: null });
  program.tir.root = node(0, null, { kind: "Block", statements: { loc: LOC, nodes: [returned] }, multiLine: true, tsonic: null });
  return { ...program, nodeCount: depth + 3 };
}
/** The iteration protocol selected for a dense array of `element`: Core steps, with a `finish` step when `finish` is true. */
export const arrayIteration = (subject, element, { finish = false } = {}) => protocol("iterate", [
  step("acquire", core("iterate.acquire", [subject], T.unknown, invoking("none", false))),
  step("next", core("iterate.next", [T.unknown], T.unknown, invoking("none", true))),
  step("done", core("iterate.done", [T.unknown], T.bool, invoking("none", false))),
  step("value", core("iterate.value", [T.unknown], element, invoking("none", false))),
  ...(finish ? [step("finish", core("iterate.finish", [T.unknown], T.void, invoking("none", true)))] : []),
], element);
