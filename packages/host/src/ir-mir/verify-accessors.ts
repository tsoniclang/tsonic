import type { Violation } from "../diag/contract.js";
import type { LocalId, NodeId, PlaceId } from "../ids/contract.js";
import type { BinaryExpression, Expression, PostfixUnaryExpression, PrefixUnaryExpression } from "../ir-hir/contract.js";
import type { TirSyntaxOccurrence, TypedPhase } from "../ir-tir/contract.js";
import { literalTypeValuesEqual } from "../ir-types/index.js";
import type { MirBlock, MirBody, MirOperand, MirRule, MirStatement, MirTerminator, MirViolationSite } from "./contract.js";
import type { ControlFlow, MirAccessorSyntax, SourceNode, WorkMeter } from "./verify-control.js";
import { admitWork } from "./verify-control.js";
import type { AccessorFlow, PlaceLocation } from "./verify-storage.js";

type Call = Extract<MirTerminator, { readonly kind: "call" }>;
type Write = Extract<MirStatement, { readonly kind: "assign" }> | MirTerminator;
type Arm = { readonly block: MirBlock; readonly call: Call };
type Arms = { getter: Arm | null; setter: Arm | null };
type AccessorWrite = BinaryExpression<TypedPhase> | PrefixUnaryExpression<TypedPhase> | PostfixUnaryExpression<TypedPhase>;
type ComputedCall = { readonly kind: "call"; readonly source: Expression<TypedPhase>; arm: Arm | null };
type KeyWitness = { readonly kind: "key"; readonly steps: readonly ComputedCall[] } | ComputedCall;

export function accessorLaws(body: MirBody, occurrences: readonly MirAccessorSyntax[], nodes: ReadonlyMap<NodeId, SourceNode>,
  places: ReadonlyMap<PlaceId, PlaceLocation>, control: ControlFlow, meter: WorkMeter) {
  const definitions = new Map<LocalId, { readonly local: LocalId; readonly write: Write } | null>();
  const applications = new Map<NodeId, Arms>();
  let keys: Map<NodeId, KeyWitness> | null = null;
  for (let position = 0; position < occurrences.length; position += 1) {
    if (!admitWork(meter, 1)) break;
    const occurrence = occurrences[position];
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
    const reject = (block: MirBlock, rule: "accessor-path-exact" | "call-receiver-exact"): void => {
      findings.push({ rule, site: { kind: "instruction", body: body.body, block: block.id, statement: null }, detail: [] });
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
    const assignment = (node: MirAccessorSyntax): AccessorWrite | null => {
      let target: Expression<TypedPhase> = node;
      while (target.parent !== null && admitWork(meter, 1)) {
        const parent: TirSyntaxOccurrence | undefined = nodes.get(target.parent)?.node;
        if (parent?.kind === "ParenthesizedExpression" && parent.expression === target) target = parent;
        else if (parent?.kind === "BinaryExpression" && parent.left === target && parent.tsonic.role === "assignment") return parent;
        else return (parent?.kind === "PostfixUnaryExpression" || parent?.kind === "PrefixUnaryExpression" && parent.tsonic.role === "update")
          && parent.operand === target ? parent : null;
      }
      return null;
    };
    for (let position = 0; position < occurrences.length; position += 1) {
      if (!admitWork(meter, 1)) return [];
      const node = occurrences[position];
      if (node === undefined) continue;
      const arms = applications.get(node.id);
      const getter = arms?.getter ?? null;
      const setter = arms?.setter ?? null;
      const source = node.tsonic.role === "assignment-target" ? assignment(node) : null;
      if (meter.exhausted) return [];
      if (!admitWork(meter, source === null ? 1 : 2)) return [];
      const completed = count;
      count += 1;
      expressionCompletion.set(node.id, completed);
      if (source !== null) expressionCompletion.set(source.id, completed);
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
      if (source === null) continue;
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
        continue;
      }
      if (getter === null || (selected.disposition === "left") !== (setter === null)) {
        const actual = getter ?? setter;
        if (actual !== null) reject(actual.block, "accessor-path-exact");
        continue;
      }
      if (selected.disposition !== "dynamic") continue;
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
      retain({ count, localFacts, writes, requirements, branches, resets, completion: invocationCompletion, completionAt });
    }
    return meter.exhausted ? [] : findings;
  };
  return { definition, call, finish };
}
