import type { Violation } from "../diag/contract.js";
import type { LocalId, NodeId, PlaceId } from "../ids/contract.js";
import type { BinaryExpression, Block, Expression, PostfixUnaryExpression, PrefixUnaryExpression } from "../ir-hir/contract.js";
import type { TirBodyRoot, TirModuleRoot, TirSelectedArguments, TirSyntaxOccurrence, TypedPhase } from "../ir-tir/contract.js";
import { callArgumentOperation, classConstructionOf } from "../ir-tir/index.js";
import { literalTypeValuesEqual } from "../ir-types/index.js";
import type { MirBlock, MirBody, MirOperand, MirRule, MirStatement, MirTerminator, MirViolationSite } from "./contract.js";
import type { ControlFlow, MirAccessorSyntax, MirArgumentTransfers, SourceNode, WireTexts, WorkMeter } from "./verify-control.js";
import { admitWork, argumentRequiresTransferProof } from "./verify-control.js";
import type { AccessorFlow, AccessorResultEdge, PlaceLocation } from "./verify-storage.js";
import type { ResultUse } from "./verify-accessor-results.js";
import { accessorResults } from "./verify-accessor-results.js";

type Call = Extract<MirTerminator, { readonly kind: "call" }>;
type Write = Extract<MirStatement, { readonly kind: "assign" }> | MirTerminator;
type Arm = { readonly block: MirBlock; readonly call: Call };
type Arms = { getter: Arm | null; setter: Arm | null };
type AccessorWrite = BinaryExpression<TypedPhase> | PrefixUnaryExpression<TypedPhase> | PostfixUnaryExpression<TypedPhase>;
type ComputedCall = { readonly kind: "call"; readonly source: Expression<TypedPhase>; arm: Arm | null };
type KeyWitness = { readonly kind: "key"; readonly steps: readonly ComputedCall[] } | ComputedCall;
type StatementScope = Block<TypedPhase> | TirModuleRoot;
type ExpressionStatement = Extract<TirSyntaxOccurrence, { readonly kind: "ExpressionStatement" }>;
interface StatementRegion {
  readonly effects: ReadonlyMap<ExpressionStatement, number>;
  readonly outer: StatementRegion | null;
  readonly depth: number;
}

function statementOf(expression: Expression<TypedPhase>, root: TirBodyRoot, nodes: ReadonlyMap<NodeId, SourceNode>, meter: WorkMeter):
  { readonly scope: StatementScope; readonly statement: ExpressionStatement } | null {
  let child = expression;
  while (child.parent !== null && admitWork(meter, 1)) {
    const parent = nodes.get(child.parent)?.node;
    if (parent?.kind === "ParenthesizedExpression" && parent.expression === child) child = parent;
    else {
      if (parent?.kind !== "ExpressionStatement" || parent.expression !== child || parent.parent === null || !admitWork(meter, 2)) return null;
      const scope = nodes.get(parent.parent)?.node;
      if (scope?.kind === "Block") return { scope, statement: parent };
      return root.kind === "SourceFile" && scope === root ? { scope: root, statement: parent } : null;
    }
  }
  return null;
}

function assignmentOf(node: MirAccessorSyntax, nodes: ReadonlyMap<NodeId, SourceNode>, meter: WorkMeter): AccessorWrite | null {
  let target: Expression<TypedPhase> = node;
  while (target.parent !== null && admitWork(meter, 1)) {
    const parent: TirSyntaxOccurrence | undefined = nodes.get(target.parent)?.node;
    if (parent?.kind === "ParenthesizedExpression" && parent.expression === target) target = parent;
    else if (parent?.kind === "BinaryExpression" && parent.left === target && parent.tsonic.role === "assignment") return parent;
    else return (parent?.kind === "PostfixUnaryExpression" || parent?.kind === "PrefixUnaryExpression" && parent.tsonic.role === "update")
      && parent.operand === target ? parent : null;
  }
  return null;
}

function statementFrontier(effects: ReadonlyMap<StatementScope, ReadonlyMap<ExpressionStatement, number>>,
  root: TirBodyRoot, nodes: ReadonlyMap<NodeId, SourceNode>, body: MirBody["body"], meter: WorkMeter): AccessorFlow["statementFrontier"] {
  if (!admitWork(meter, 2)) return null;
  const preceding = new Map<TirSyntaxOccurrence, number>();
  let fallthrough: number | undefined;
  for (const [scope, obligations] of effects) {
    if (!admitWork(meter, 1)) return null;
    let previous: number | undefined;
    const remember = (statement: TirSyntaxOccurrence | undefined): boolean => {
      if (statement === undefined) return true;
      if (previous !== undefined) {
        if (!admitWork(meter, 1)) return false;
        preceding.set(statement, previous);
      }
      if (statement.kind === "ExpressionStatement") previous = obligations.get(statement) ?? previous;
      return true;
    };
    if (scope.kind === "Block") {
      const statements = scope.statements.nodes;
      for (let position = 0; position < statements.length; position += 1)
        if (!admitWork(meter, 1) || !remember(statements[position])) return null;
    } else {
      const statements = scope.statements.nodes;
      for (let position = 0; position < statements.length; position += 1) {
        if (!admitWork(meter, 1)) return null;
        const statement = statements[position];
        if (statement?.kind === "ready-statement" && (!admitWork(meter, 1) || !remember(statement.node))) return null;
      }
    }
    if (scope === root) fallthrough = previous;
  }
  const demandsAt: NonNullable<AccessorFlow["statementFrontier"]>["demandsAt"] = (site, implicitExit, demand) => {
    if (!admitWork(meter, 1) || site.tir.body !== body) return;
    let child = nodes.get(site.tir.node)?.node;
    if (implicitExit && child === root && fallthrough !== undefined) demand(fallthrough);
    while (child !== undefined) {
      if (!admitWork(meter, 1)) return;
      const previous = preceding.get(child);
      if (previous !== undefined) demand(previous);
      child = child.parent === null ? undefined : nodes.get(child.parent)?.node;
    }
  };
  if (effects.size === 1 && (root.kind === "Block" || root.kind === "SourceFile") && effects.has(root))
    return { demandsAt, depart: null };
  if (!admitWork(meter, 3)) return null;
  const regions = new Map<TirSyntaxOccurrence, StatementRegion | null>();
  const sites = new Map<MirBlock, { readonly entry: StatementRegion | null; readonly transfer: StatementRegion | null }>();
  const regionOf = (site: MirBlock["tir"]): StatementRegion | null => {
    if (!admitWork(meter, 1) || site.body !== body) return null;
    let current = nodes.get(site.node)?.node;
    let unknown: TirSyntaxOccurrence[] | null = null;
    let region: StatementRegion | null = null;
    while (current !== undefined && admitWork(meter, 1)) {
      const ready = regions.get(current);
      if (ready !== undefined) { region = ready; break; }
      if (!admitWork(meter, unknown === null ? 2 : 1)) return null;
      (unknown ??= []).push(current);
      current = current.parent === null ? undefined : nodes.get(current.parent)?.node;
    }
    for (let position = (unknown?.length ?? 0) - 1; position >= 0; position -= 1) {
      if (!admitWork(meter, 2)) return null;
      const reached = unknown?.[position];
      if (reached === undefined) continue;
      const owned = reached.kind === "Block" && reached !== root ? effects.get(reached) : undefined;
      if (owned !== undefined) {
        if (!admitWork(meter, 1)) return null;
        region = { effects: owned, outer: region, depth: (region?.depth ?? 0) + 1 };
      }
      regions.set(reached, region);
    }
    return region;
  };
  const sitesOf = (block: MirBlock) => {
    if (!admitWork(meter, 1)) return null;
    const known = sites.get(block);
    if (known !== undefined) return known;
    if (!admitWork(meter, 2)) return null;
    const entry = regionOf(block.tir);
    if (meter.exhausted) return null;
    const transfer = regionOf(block.terminator.tir);
    if (meter.exhausted) return null;
    const reached = { entry, transfer };
    sites.set(block, reached);
    return reached;
  };
  const discard = (from: StatementRegion | null, to: StatementRegion | null, forget: (fact: number) => boolean): boolean => {
    let left = from;
    let right = to;
    while (left !== right && left !== null) {
      if (!admitWork(meter, 1)) return false;
      if (right !== null && right.depth > left.depth) right = right.outer;
      else {
        for (const fact of left.effects.values()) if (!admitWork(meter, 1) || !forget(fact)) return false;
        if (right !== null && right.depth === left.depth) right = right.outer;
        left = left.outer;
      }
    }
    return true;
  };
  return { demandsAt, depart: (from, to, forget) => {
    const source = sitesOf(from);
    if (source === null) return false;
    const target = sitesOf(to);
    return target !== null && discard(source.entry, source.transfer, forget) && discard(source.transfer, target.entry, forget);
  } };
}

export function selectedOperandLaws(body: MirBody, root: TirBodyRoot, occurrences: readonly MirAccessorSyntax[], transfers: MirArgumentTransfers | null,
  nodes: ReadonlyMap<NodeId, SourceNode>,
  places: ReadonlyMap<PlaceId, PlaceLocation>, control: ControlFlow, texts: WireTexts, meter: WorkMeter) {
  const definitions = new Map<LocalId, { readonly local: LocalId; readonly write: Write } | null>();
  const applications = new Map<NodeId, Arms>();
  const results = accessorResults(root, body.body, nodes, texts, meter);
  let keys: Map<NodeId, KeyWitness> | null = null;
  let assignments: Map<NodeId, AccessorWrite> | null = null;
  let transferringCalls: { readonly arm: Arm; readonly transport: TirSelectedArguments }[] | null = null;
  for (let position = 0; position < occurrences.length; position += 1) {
    if (!admitWork(meter, 1)) break;
    const occurrence = occurrences[position];
    if (occurrence === undefined) continue;
    const assignment = occurrence.tsonic.role === "assignment-target" ? assignmentOf(occurrence, nodes, meter) : null;
    if (meter.exhausted) break;
    if (assignment !== null) {
      if (!admitWork(meter, assignments === null ? 2 : 1)) break;
      (assignments ??= new Map()).set(occurrence.id, assignment);
    }
    if (!results.prepare(assignment ?? occurrence)) break;
    if (occurrence?.kind !== "ElementAccessExpression") continue;
    if (!admitWork(meter, 2)) break;
    const pending = [occurrence.argumentExpression];
    let steps: ComputedCall[] | null = null;
    while (pending.length !== 0 && admitWork(meter, 1)) {
      const source = pending.pop();
      if (source === undefined) break;
      if (source.kind === "ParenthesizedExpression" || source.kind === "NonNullExpression"
        || source.kind === "AsExpression" || source.kind === "TypeAssertionExpression") {
        if (!admitWork(meter, 1)) break;
        pending.push(source.expression);
      } else if (source.kind === "BinaryExpression" && source.tsonic.role === "sequence") {
        if (!admitWork(meter, 2)) break;
        pending.push(source.right, source.left);
      } else if (source.kind === "CallExpression" && "application" in source.tsonic && !("layout" in source.tsonic)) {
        if (!admitWork(meter, 3 + (steps === null ? 1 : 0) + (keys === null ? 1 : 0))) break;
        const row: ComputedCall = { kind: "call", source, arm: null };
        (keys ??= new Map()).set(source.id, row);
        (steps ??= []).push(row);
      }
    }
    if (meter.exhausted) break;
    if (steps !== null && keys !== null) {
      if (!admitWork(meter, 2)) break;
      keys.set(occurrence.id, { kind: "key", steps });
    }
  }
  const definition = (destination: PlaceId | null, write: Write): boolean => {
    if (destination === null) return true;
    if (!admitWork(meter, 1)) return false;
    const place = places.get(destination);
    const local = place?.root;
    if (place?.direct !== true || local?.role.kind !== "temporary") return true;
    if (!admitWork(meter, 1)) return false;
    definitions.set(local.id, definitions.has(local.id) ? null : { local: local.id, write });
    return true;
  };
  const call = (block: MirBlock, call: Call): boolean => {
    const selected = call.callee;
    if (selected.kind !== "accessor") {
      if (transfers !== null && call.tir.body === body.body) {
        if (!admitWork(meter, 1)) return false;
        const transport = transfers.get(call.tir.node);
        if (transport !== undefined) {
          const node = nodes.get(call.tir.node)?.node;
          if (selected.kind !== "construction" || classConstructionOf(node)?.steps[selected.placement]?.kind === "invoke-constructor") {
            if (!admitWork(meter, transferringCalls === null ? 3 : 2)) return false;
            (transferringCalls ??= []).push({ arm: { block, call }, transport });
          }
        }
      }
      if (!results.record(block, null, call, "argument")) return false;
      if (keys === null) return true;
      if (!admitWork(meter, 1)) return false;
      const key = keys.get(call.tir.node);
      if (key?.kind !== "call") return true;
      if (!admitWork(meter, 1)) return false;
      key.arm = { block, call };
      return true;
    }
    if (!admitWork(meter, 1)) return false;
    let row = applications.get(call.tir.node);
    if (row === undefined) {
      if (!admitWork(meter, 2)) return false;
      row = { getter: null, setter: null };
      applications.set(call.tir.node, row);
    }
    if (!admitWork(meter, 1)) return false;
    row[selected.role] = { block, call };
    return true;
  };
  const finish = (stable: (local: LocalId, writes: number) => boolean,
    retain: (proof: AccessorFlow) => void): readonly Violation<MirRule, MirViolationSite>[] => {
    if (!admitWork(meter, 7)) return [];
    const localFacts = new Map<LocalId, number>();
    const writes = new Map<Write, number>();
    const requirements = new Map<Write, number[]>();
    const invocationCompletion = new Map<MirTerminator, { readonly fact: number; readonly normal: boolean }>();
    const expressionCompletion = new Map<NodeId, number>();
    const branches = new Map<MirTerminator, { readonly fact: number; readonly target: number;
      readonly completed: number; readonly bypass: number }>();
    const resets = new Map<MirTerminator, number[]>();
    let resultEdges: Map<MirTerminator, AccessorResultEdge> | null = null;
    let discarded: Map<StatementScope, Map<ExpressionStatement, number>> | null = null;
    let count = 0;
    const markFact = <Instruction>(table: Map<Instruction, number[]>, consumer: Instruction, fact: number): boolean => {
      if (!admitWork(meter, 1)) return false;
      const previous = table.get(consumer);
      if (previous === undefined) {
        if (!admitWork(meter, 2)) return false;
        table.set(consumer, [fact]);
      } else previous.push(fact);
      return true;
    };
    const requireFact = (consumer: Write, fact: number): boolean => markFact(requirements, consumer, fact);
    const findings: Violation<MirRule, MirViolationSite>[] = [];
    const reject = (block: MirBlock, rule: "accessor-path-exact" | "call-receiver-exact" | "operation-selected", statement: number | null = null): void => {
      findings.push({ rule, site: { kind: "instruction", body: body.body, block: block.id, statement }, detail: [] });
    };
    const exact = (write: Write, node: Expression<TypedPhase>): boolean =>
      write.tir.body === body.body && write.tir.node === node.id && write.origin.module === node.origin.module
      && write.origin.start === node.origin.start && write.origin.length === node.origin.length;
    const reaching = (operand: MirOperand): { readonly local: LocalId; readonly write: Write } | null => {
      if (operand.kind !== "place") return null;
      const place = places.get(operand.place);
      const local = place?.root;
      if (place?.direct !== true || local?.role.kind !== "temporary" || !stable(local.id, 1)) return null;
      return definitions.get(local.id) ?? null;
    };
    const requireWrite = (consumer: Write, producer: NonNullable<ReturnType<typeof reaching>>): boolean => {
      if (!admitWork(meter, 1)) return false;
      let fact = localFacts.get(producer.local);
      if (fact === undefined) {
        if (!admitWork(meter, 2)) return false;
        fact = count;
        count += 1;
        localFacts.set(producer.local, fact);
        writes.set(producer.write, fact);
      }
      return requireFact(consumer, fact);
    };
    const consuming = (uses: readonly ResultUse[], expected: MirOperand | null, completed: number, selected: number | null): boolean => {
      for (let position = 0; position < uses.length; position += 1) {
        if (!admitWork(meter, 1)) return false;
        const use = uses[position];
        if (use === undefined) continue;
        if (expected !== null && results.matches(use, expected, reaching, requireWrite,
          consumer => selected === null || requireFact(consumer, selected))
          && requireFact(use.consumer, completed)) continue;
        if (meter.exhausted) return false;
        reject(use.block, "accessor-path-exact", use.position);
      }
      return true;
    };
    const resultAt = (source: Expression<TypedPhase>, value: () => MirOperand | null, completed: number): boolean => {
      const uses = results.forSource(source);
      return uses === null ? !meter.exhausted : admitWork(meter, 1) && consuming(uses, value(), completed, null);
    };
    const getterValue = (getter: Arm | null): MirOperand | null =>
      getter === null || getter.call.destination === null ? null : { kind: "place", place: getter.call.destination };
    const setterValue = (setter: Arm | null): MirOperand | null => {
      const argument = setter?.call.arguments[0];
      return argument?.kind === "value" ? argument.operand : null;
    };
    const authored = (offered: MirOperand, expression: Expression<TypedPhase>, held: boolean, use: Write): boolean => {
      let operand = offered;
      let expected = expression;
      let consumer = use;
      let copies: Set<Write> | null = null;
      for (;;) {
        if (!admitWork(meter, 2)) return false;
        const local = operand.kind === "place" ? places.get(operand.place) : undefined;
        if (expected.kind === "ThisKeyword") return local?.direct === true && local.root?.role.kind === "receiver"
          && stable(local.root.id, 0);
        const definition = reaching(operand);
        if (definition !== null && exact(definition.write, expected)) {
          const { write } = definition;
          if (!requireWrite(consumer, definition)) return false;
          if (write.kind !== "assign" || write.value.kind !== "use") return true;
          if (!admitWork(meter, copies === null ? 2 : 1)) return false;
          copies ??= new Set();
          if (copies.has(write)) return false;
          copies.add(write);
          consumer = write;
          operand = write.value.operand;
          held = false;
          continue;
        }
        if (expected.kind === "ParenthesizedExpression") {
          expected = expected.expression;
          continue;
        }
        if (held) return false;
        if (operand.kind === "constant") {
          const value = body.constants[operand.constant]?.value;
          if (value?.kind !== "literal") return false;
          const selected = value.value;
          const payload = expected.tsonic;
          switch (expected.kind) {
            case "TrueKeyword": case "FalseKeyword":
              return selected.kind === "boolean" && selected.value === (expected.kind === "TrueKeyword");
            case "NullKeyword": return selected.kind === "absence";
            case "Identifier":
              return expected.tsonic.role === "value" && expected.tsonic.resolution.kind === "intrinsic-value"
                && selected.kind === "absence";
            case "StringLiteral": case "NoSubstitutionTemplateLiteral":
            case "NumericLiteral": case "BigIntLiteral": {
              if (payload === null || !("value" in payload) || expected.tsonic.role !== "value") return false;
              const authored = expected.tsonic.value;
              if (expected.kind === "StringLiteral" || expected.kind === "NoSubstitutionTemplateLiteral")
                return selected.kind === "string" && admitWork(meter, selected.value.length + expected.tsonic.value.length)
                  && selected.value === expected.tsonic.value;
              if (expected.kind === "NumericLiteral")
                return selected.kind === "number" && admitWork(meter, selected.token.length + expected.text.length)
                  && selected.token === expected.text && literalTypeValuesEqual(selected, { kind: "number", value: expected.tsonic.value });
              return selected.kind === "bigint" && admitWork(meter, selected.token.length + expected.text.length)
                && selected.token === expected.text && selected.value === authored;
            }
            default: return false;
          }
        }
        if (expected.kind !== "Identifier" || expected.tsonic.role !== "value") return false;
        const resolution = expected.tsonic.resolution;
        if (resolution.kind !== "local") return false;
        const actual = local?.direct === true ? local.root?.source : null;
        return actual?.body === resolution.local.body && actual.local === resolution.local.local;
      }
    };
    for (const { arm, transport } of transferringCalls ?? []) {
      if (!admitWork(meter, 1)) return [];
      const application = nodes.get(arm.call.tir.node)?.node;
      if (application?.kind !== "CallExpression" && application?.kind !== "NewExpression") continue;
      for (let position = 0; position < transport.parameters.length; position += 1) {
        if (!admitWork(meter, 1)) return [];
        const mapping = transport.parameters[position];
        if (!argumentRequiresTransferProof(mapping)) continue;
        if (!admitWork(meter, 23)) return [];
        const syntax = application.arguments;
        const argument = syntax === null || "kind" in syntax ? undefined : syntax.nodes[mapping.argument];
        const passed = arm.call.arguments[position];
        const definition = passed?.kind === "value" ? reaching(passed.operand) : null;
        const write = definition?.write;
        const required = callArgumentOperation(transport, arm.call.tir, position);
        const realizesArgument = (operand: MirOperand, write: Write): boolean => {
          if (argument === undefined) return false;
          if (argument.kind !== "SpreadElement") return mapping.component === null && authored(operand, argument, false, write);
          if (mapping.kind !== "sum-argument" || mapping.component === null || operand.kind !== "place" || !admitWork(meter, 4)) return false;
          const projected = body.places[operand.place]?.base;
          return projected?.kind === "place" && projected.tir.body === body.body && projected.tir.node === argument.id
            && projected.projection.kind === "element" && projected.projection.index === mapping.component
            && authored({ kind: "place", place: projected.place }, argument.expression, false, write);
        };
        if (argument === undefined || required === null
          || write?.kind !== "assign" || write.value.kind !== "convert" || !exact(write, application)
          || texts.operation(write.value.operation) !== texts.operation(required)
          || definition === null || !realizesArgument(write.value.operand, write)
          || !requireWrite(arm.call, definition)) {
          if (meter.exhausted) return [];
          reject(arm.block, "operation-selected");
        }
      }
    }
    for (let position = 0; position < occurrences.length; position += 1) {
      if (!admitWork(meter, 1)) return [];
      const node = occurrences[position];
      if (node === undefined) continue;
      const arms = applications.get(node.id);
      const getter = arms?.getter ?? null;
      const setter = arms?.setter ?? null;
      const source = assignments?.get(node.id) ?? null;
      if (!admitWork(meter, source === null ? 1 : 2)) return [];
      const completed = count;
      count += 1;
      expressionCompletion.set(node.id, completed);
      if (source !== null) expressionCompletion.set(source.id, completed);
      const statement = statementOf(source ?? node, root, nodes, meter);
      if (meter.exhausted) return [];
      if (statement !== null) {
        if (!admitWork(meter, discarded === null ? 2 : 1)) return [];
        discarded ??= new Map();
        const known = discarded.get(statement.scope);
        if (known === undefined) {
          if (!admitWork(meter, 2)) return [];
          discarded.set(statement.scope, new Map([[statement.statement, completed]]));
        } else known.set(statement.statement, completed);
      }
      const keepsRead = source === null || source.kind === "BinaryExpression" && source.tsonic.role === "assignment"
        && source.tsonic.selection?.disposition === "left";
      if (getter !== null) {
        if (!admitWork(meter, 2)) return [];
        invocationCompletion.set(getter.call, { fact: completed, normal: keepsRead });
      }
      if (setter !== null && !keepsRead) {
        if (!admitWork(meter, 2)) return [];
        invocationCompletion.set(setter.call, { fact: completed, normal: true });
      }
      for (const arm of [getter, setter]) {
        if (arm === null) continue;
        const receiver = arm.call.receiver;
        const matching = receiver?.kind === "place" && authored(receiver, node.expression, true, arm.call);
        if (meter.exhausted) return [];
        if (!matching) reject(arm.block, "call-receiver-exact");
      }
      if (keys !== null && node.kind === "ElementAccessExpression") {
        if (!admitWork(meter, 1)) return [];
        const key = keys.get(node.id);
        const first = getter ?? setter;
        if (key?.kind === "key" && first !== null) {
          let previous: number | null = null;
          for (let position = 0; position < key.steps.length; position += 1) {
            if (!admitWork(meter, 1)) return [];
            const step = key.steps[position];
            if (step === undefined) continue;
            const fact = count;
            count += 1;
            const effect = step.arm;
            if (effect !== null && exact(effect.call, step.source)) {
              if (previous === null) {
                const receiver = first.call.receiver;
                if (receiver?.kind !== "place" || !authored(receiver, node.expression, true, effect.call)) {
                  if (meter.exhausted) return [];
                  reject(effect.block, "call-receiver-exact");
                }
              } else if (!requireFact(effect.call, previous) || !markFact(resets, effect.call, previous)) return [];
              if (!admitWork(meter, 2)) return [];
              invocationCompletion.set(effect.call, { fact, normal: true });
            }
            previous = fact;
          }
          if (previous !== null && (!requireFact(first.call, previous) || !markFact(resets, first.call, previous))) return [];
        }
      }
      if (meter.exhausted) return [];
      if (source === null) {
        if (!resultAt(node, () => getterValue(getter), completed)) return [];
        continue;
      }
      if (source.kind !== "BinaryExpression") {
        if (getter === null || setter === null) {
          const actual = getter ?? setter;
          if (actual !== null) reject(actual.block, "accessor-path-exact");
          continue;
        }
        if (!admitWork(meter, 3)) return [];
        const input = setter.call.arguments[0];
        const calculated = input?.kind === "value" ? reaching(input.operand) : null;
        const write = calculated?.write;
        const previous = write?.kind === "assign" && write.value.kind === "unary" ? write.value.operand
          : write?.kind === "invoke" && write.operands.length === 1 ? write.operands[0] : undefined;
        const read = previous === undefined ? null : reaching(previous);
        if (calculated === null || write === undefined || !exact(write, source) || read?.write !== getter.call
          || !requireWrite(write, read) || !requireWrite(setter.call, calculated)) {
          if (meter.exhausted) return [];
          reject(setter.block, "accessor-path-exact");
        }
        const expected = getter.call.receiver;
        const actual = setter.call.receiver;
        if (expected?.kind === "place" && (actual?.kind !== "place" || actual.place !== expected.place))
          reject(setter.block, "call-receiver-exact");
        if (!resultAt(source, () => source.kind === "PostfixUnaryExpression" ? getterValue(getter)
          : input?.kind === "value" ? input.operand : null, completed)) return [];
        continue;
      }
      if (source.tsonic.role !== "assignment") continue;
      const selected = source.tsonic.selection;
      const calculation = source.tsonic.calculation;
      if (setter !== null) {
        if (!admitWork(meter, 2)) return [];
        const argument = setter.call.arguments[0];
        if (argument?.kind !== "value") continue;
        let assigned = argument.operand;
        let consumer: Write = setter.call;
        if (calculation !== null) {
          const definition = reaching(assigned);
          const write = definition?.write ?? null;
          const value = write?.kind === "assign" ? write.value : null;
          const left = value?.kind === "binary" ? value.left : write?.kind === "invoke" ? write.operands[0] : undefined;
          const right = value?.kind === "binary" ? value.right : write?.kind === "invoke" ? write.operands[1] : undefined;
          if (definition === null || write === null || !exact(write, source) || left?.kind !== "place"
            || getter === null || left.place !== getter.call.destination || right === undefined) {
            reject(setter.block, "accessor-path-exact");
            continue;
          }
          const read = reaching(left);
          if (read?.write !== getter.call || !requireWrite(write, read) || !requireWrite(setter.call, definition)) {
            if (meter.exhausted) return [];
            reject(setter.block, "accessor-path-exact");
            continue;
          }
          assigned = right;
          consumer = write;
        }
        const matches = authored(assigned, source.right, false, consumer);
        if (meter.exhausted) return [];
        if (!matches) reject(setter.block, "accessor-path-exact");
        const expected = getter?.call.receiver;
        const actual = setter.call.receiver;
        if (expected?.kind === "place" && (actual?.kind !== "place" || actual.place !== expected.place))
          reject(setter.block, "call-receiver-exact");
      }
      if (selected === null) {
        if (calculation !== null && (getter === null || setter === null) && !meter.exhausted) {
          const actual = getter ?? setter;
          if (actual !== null) reject(actual.block, "accessor-path-exact");
        }
        if (!resultAt(source, () => setterValue(setter), completed)) return [];
        continue;
      }
      if (getter === null || (selected.disposition === "left") !== (setter === null)) {
        const actual = getter ?? setter;
        if (actual !== null) reject(actual.block, "accessor-path-exact");
        continue;
      }
      if (selected.disposition !== "dynamic") {
        if (!resultAt(source, () => selected.disposition === "left" ? getterValue(getter) : setterValue(setter), completed)) return [];
        continue;
      }
      if (!admitWork(meter, 4)) return [];
      const continuation = control.fixed[getter.block.id]?.[0];
      const split = continuation?.kind === "normal" ? body.blocks[continuation.target]?.terminator : undefined;
      const branch = split?.kind === "switch" && split.targets.length === 1 ? split.targets[0] : undefined;
      const literal = branch === undefined ? undefined : body.constants[branch.constant]?.value;
      if (split?.kind !== "switch" || split.tir.node !== source.id || split.operand.kind !== "place"
        || split.operand.place !== getter.call.destination || branch === undefined || literal?.kind !== "literal"
        || (selected.kind === "coalesce" ? literal.value.kind !== "absence" : literal.value.kind !== "boolean" || !literal.value.value)) {
        reject(getter.block, "accessor-path-exact");
        continue;
      }
      const read = reaching(split.operand);
      if (read?.write !== getter.call || !requireWrite(split, read)) {
        if (meter.exhausted) return [];
        reject(getter.block, "accessor-path-exact");
        continue;
      }
      if (!admitWork(meter, 2)) return [];
      const onMatch = selected.kind !== "or";
      const right = body.blocks[onMatch ? branch.target : split.otherwise];
      const bypass = body.blocks[onMatch ? split.otherwise : branch.target];
      if (right?.tir.node !== source.right.id || bypass === undefined || bypass === right
        || bypass.tir.node !== source.left.id && bypass.tir.node !== source.id) {
        reject(getter.block, "accessor-path-exact");
      } else if (setter !== null) {
        if (!admitWork(meter, 2)) return [];
        const fact = count;
        count += 1;
        branches.set(split, { fact, target: right.id, completed, bypass: bypass.id });
        if (!markFact(resets, getter.call, fact) || !markFact(resets, setter.call, fact) || !requireFact(setter.call, fact)) return [];
        const uses = results.forSource(source);
        if (meter.exhausted) return [];
        if (uses === null) continue;
        if (!admitWork(meter, 4)) return [];
        const continuation = control.fixed[setter.block.id]?.[0];
        const stored = continuation?.kind === "normal" ? body.blocks[continuation.target] : undefined;
        const expectedRead = getterValue(getter);
        const expectedWrite = setterValue(setter);
        const left = expectedRead === null ? null : results.moveOf(bypass, source, expectedRead);
        if (meter.exhausted) return [];
        if (left === null) { reject(bypass, "accessor-path-exact"); continue; }
        const written = stored === undefined || expectedWrite === null ? null : results.moveOf(stored, source, expectedWrite);
        if (meter.exhausted) return [];
        if (stored === undefined || written === null) { reject(setter.block, "accessor-path-exact"); continue; }
        if (!admitWork(meter, 1)) return [];
        const location = places.get(left.place);
        const resultLocal = location?.root;
        if (written.place !== left.place || location?.direct !== true || resultLocal?.role.kind !== "temporary"
          || !stable(resultLocal.id, 2) || expectedRead === null || expectedWrite === null) {
          reject(stored, "accessor-path-exact");
          continue;
        }
        if (!admitWork(meter, resultEdges === null ? 7 : 6)) return [];
        const bypassValue = count;
        const setterResult = count + 1;
        const selected = count + 2;
        count += 3;
        resultEdges ??= new Map();
        resultEdges.set(split, { fact: bypassValue, target: bypass.id });
        resultEdges.set(setter.call, { fact: setterResult, target: null });
        writes.set(left, selected);
        writes.set(written, selected);
        localFacts.set(resultLocal.id, selected);
        const leftSource = reaching(expectedRead);
        const rightSource = reaching(expectedWrite);
        if (leftSource?.write !== getter.call) { reject(bypass, "accessor-path-exact"); continue; }
        if (!markFact(resets, getter.call, bypassValue) || !markFact(resets, getter.call, setterResult)
          || !markFact(resets, getter.call, selected) || !requireFact(left, bypassValue) || !requireFact(written, setterResult)
          || !requireWrite(left, leftSource) || rightSource !== null && !requireWrite(written, rightSource)
          || !consuming(uses, { kind: "place", place: left.place }, completed, selected)) return [];
      }
    }
    if (count !== 0) {
      if (!admitWork(meter, 1)) return [];
      const completionAt = (terminator: MirTerminator): number | undefined => {
        if (terminator.tir.body !== body.body) return undefined;
        if (terminator.kind === "goto") return expressionCompletion.get(terminator.tir.node);
        if (terminator.kind !== "return" && terminator.kind !== "throw"
          && !(terminator.kind === "cleanup-enter" && terminator.transfer === "control")) return undefined;
        if (!admitWork(meter, 1)) return undefined;
        const source = nodes.get(terminator.tir.node)?.node;
        if (source?.kind !== "ReturnStatement" && source?.kind !== "ThrowStatement") return undefined;
        if (!admitWork(meter, 1)) return undefined;
        let expression = source.expression;
        while (expression?.kind === "ParenthesizedExpression") {
          if (!admitWork(meter, 1)) return undefined;
          expression = expression.expression;
        }
        return expression === null ? undefined : expressionCompletion.get(expression.id);
      };
      const frontier = discarded === null ? null : statementFrontier(discarded, root, nodes, body.body, meter);
      if (meter.exhausted) return [];
      retain({ count, localFacts, writes, requirements, branches, resets, completion: invocationCompletion, completionAt,
        statementFrontier: frontier, resultEdges });
    }
    return meter.exhausted ? [] : findings;
  };
  return { definition, call, exit: results.exit, finish,
    operator: (block: MirBlock, position: number | null, write: Extract<Write, { readonly kind: "assign" | "invoke" }>) =>
      (write.kind === "assign" && write.value.kind !== "unary" && write.value.kind !== "binary")
        || results.record(block, position, write, "operator") };
}
