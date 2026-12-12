import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { UnitRequest } from "../diag/contract.js";
import type { ElaborationNoResult } from "../elaborate/contract.js";
import type { BodyId, DefId } from "../ids/contract.js";
import type { CheckedTypingCuts } from "../ir-hir/contract.js";
import { checkedClassBaseSourceOf, checkedClassFieldPlacementOf } from "../ir-hir/index.js";
import type { TirBody, TirReadyReadAdmission } from "../ir-tir/contract.js";
import type { BodyInstance, InstanceGraphRoot } from "../ir-types/contract.js";
import { readSignature, readType, visitDeclaredInstances } from "../ir-types/index.js";
import type { CheckedSourceViews } from "./checked-inputs.js";
import { authoredInstanceClass, inheritedDeclaration, type DeclarationClass } from "./class-member-slot.js";
import { visitCallableEntries, type RequiredBody, type RequiredExecutions } from "./required-executions.js";
import type { SourceBarrier } from "./source-barrier.js";

export interface ClassDeclarationCode {
  readonly provided: readonly number[];
  readonly inheritedMember?: DefId | null;
}

export function prepareClassDeclarationCode(roots: RequiredExecutions | null, parametric: Extract<BodyInstance["bindings"], { kind: "parametric" }>,
  source: SourceBarrier, sources: CheckedSourceViews, cuts: CheckedTypingCuts, unit: UnitRequest, account: DataflowAccount,
  admit: TirReadyReadAdmission<DataflowStop>, requireBody: (instance: BodyInstance) => RequiredBody,
  invalid: (message: string) => never): DataflowResult<ReadonlyMap<TirBody, ClassDeclarationCode> | null> | ElaborationNoResult {
  let declarationEntries: Map<TirBody, ClassDeclarationCode> | null = null;
  if (roots === null) return { kind: "complete", value: null };
  const pay = (work = 1, rows = 0) => chargeWork(account, work) ?? (rows === 0 ? null : chargeResultEntries(account, rows));
  let additional: Set<DeclarationClass> | null = null;
  let internalBases: Set<DeclarationClass> | null = null;
  const include = (definition: DefId, exposed: boolean): DataflowStop | null => {
    const lookup = pay((exposed ? 3 : 5) + definition.length);
    if (lookup !== null) return lookup;
    const node = authoredInstanceClass(source, sources, definition, invalid);
    if (node === null || roots.exposedClasses?.has(node) || additional?.has(node)
      || !exposed && (roots.internalClasses?.has(node) || internalBases?.has(node))) return null;
    const classes = exposed ? additional : internalBases;
    const retain = pay(1, classes === null ? 2 : 1);
    if (retain !== null) return retain;
    if (exposed) (additional ??= new Set()).add(node);
    else (internalBases ??= new Set()).add(node);
    return null;
  };
  const visit = (root: InstanceGraphRoot) => visitDeclaredInstances<DataflowStop>(source.types, root,
    { work: pay, retain: count => pay(0, count) }, (_type, definition) => include(definition, true));
  const visible = (definition: DefId) => {
    const visibility = source.descriptions.get(definition)?.visibility;
    return visibility === "public" || visibility === "protected";
  };
  const prepare = (klass: DeclarationClass, exposed: boolean): DataflowStop | ElaborationNoResult | null => {
    const header = chargeWork(account, 2);
    if (header !== null) return header;
    const members = klass.members.nodes;
    let baseOwner: DefId | null | undefined;
    const readBase = () => checkedClassBaseSourceOf<DefId | null | DataflowStop, DataflowStop>(klass, {
      admit: pay,
      check: operand => {
        const cut = cuts.syntax(operand);
        return cut === null ? null : { kind: "refused", diagnostics: cut.diagnostics };
      },
      invalid: () => invalid("A class base belongs to its checked declaration."),
      root: () => null,
      base: (_clause, operand) => {
        const step = pay(2);
        if (step !== null) return step;
        const phase = operand.tsonic;
        if (phase.role !== "heritage" || phase.type.kind !== "available") return null;
        const type = phase.type.value;
        const stop = exposed ? visit({ kind: "type", identity: type }) : null;
        if (stop !== null) return stop;
        const term = readType(source.types, type);
        if (term.kind !== "declared" || term.facet !== "instance" || term.extent !== null) return null;
        return exposed ? term.definition : include(term.definition, false) ?? term.definition;
      },
    });
    if (klass.heritageClauses !== null) {
      const base = readBase();
      if (base !== null && typeof base !== "string") return base;
      baseOwner = base;
    }
    for (let position = 0; position < members.length; position++) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      const member = members[position];
      if (member === undefined) return invalid("A reached class has a dense member inventory.");
      let body: BodyId | null;
      let owner: DefId;
      if (member.kind === "PropertyDeclaration") {
        let stopped: DataflowStop | null = null;
        const placement = checkedClassFieldPlacementOf(member, () => (stopped = chargeWork(account, 1)) === null);
        if (stopped !== null) return stopped;
        if (placement !== "instance") continue;
        const fields = chargeWork(account, 2);
        if (fields !== null) return fields;
        const field = member.tsonic;
        body = field.initializer;
        if (field.declaration.kind !== "definition" || field.parent !== klass.tsonic.definition)
          return invalid("An open field initializer belongs to its own checked instance field.");
        owner = field.declaration.definition;
        if (body === null) {
          if (exposed) {
            const lookup = pay(2 + owner.length);
            if (lookup !== null) return lookup;
            if (visible(owner) && field.declaredType.kind === "available" && field.declaredType.value !== null) {
              const stop = visit({ kind: "type", identity: field.declaredType.value });
              if (stop !== null) return stop;
            }
          }
          continue;
        }
      } else {
        if (member.kind !== "Constructor" && member.kind !== "MethodDeclaration" && member.kind !== "GetAccessor" && member.kind !== "SetAccessor") continue;
        body = member.tsonic.body;
        owner = member.tsonic.definition;
        if (body === null) {
          if (exposed) {
            const lookup = pay(2 + owner.length);
            if (lookup !== null) return lookup;
            if (visible(owner)) {
              const endpoints = member.tsonic.signatures;
              for (let index = 0; index < endpoints.length; index++) {
                const step = pay(2);
                if (step !== null) return step;
                const endpoint = endpoints[index];
                if (endpoint === undefined) return invalid("A declaration has dense signature endpoints.");
                const stop = visit({ kind: "signature", identity: endpoint.signature });
                if (stop !== null) return stop;
              }
            }
          }
          continue;
        }
      }
      const reserve = chargeWork(account, 1 + body.length) ?? chargeResultEntries(account, 1);
      if (reserve !== null) return reserve;
      const template = requireBody({ body, bindings: parametric });
      if (template.kind !== "ok") return template;
      if (template.value.receiver === undefined) continue;
      if (template.value.owner !== owner || template.value.receiver.role === "object-method" || template.value.receiver.declaration.owner !== klass.tsonic.definition)
        return invalid("An open member belongs to its actual checked class declaration.");
      const operands = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (operands !== null) return operands;
      const instance: BodyInstance = { body, bindings: { kind: "instantiated", bindings: template.value.lexicalBindings } };
      const demand = admit({ kind: "artifact", instance });
      if (demand !== null) return demand;
      const selected = requireBody(instance);
      if (selected.kind !== "ok") return selected;
      const growth = chargeWork(account, 1) ?? chargeResultEntries(account, declarationEntries === null ? 4 : 3);
      if (growth !== null) return growth;
      const entries: number[] = [];
      const signature = readSignature(source.types, selected.value.signature);
      if (exposed) {
        const lookup = pay(2 + owner.length);
        if (lookup !== null) return lookup;
        if (visible(owner)) {
          const stop = visit(member.kind === "PropertyDeclaration" ? { kind: "type", identity: selected.value.completion }
            : { kind: "signature", identity: signature.id });
          if (stop !== null) return stop;
        } else if (member.kind === "Constructor") {
          for (let index = 0; index < signature.parameters.length; index++) {
            const read = pay(2);
            if (read !== null) return read;
            const formal = signature.parameters[index];
            if (formal === undefined || formal.declaration === null) return invalid("An authored constructor has its actual declared formals.");
            const key = pay(formal.declaration.length);
            if (key !== null) return key;
            if (!visible(formal.declaration)) continue;
            const stop = visit({ kind: "type", identity: formal.type });
            if (stop !== null) return stop;
          }
        }
      }
      const stop = visitCallableEntries(signature, account, provided => {
        const hold = chargeResultEntries(account, 1);
        if (hold === null) entries.push(provided);
        return hold;
      });
      if (stop !== null) return stop;
      let inheritedMember: DefId | null | undefined;
      if (member.kind === "MethodDeclaration" || member.kind === "GetAccessor" || member.kind === "SetAccessor") {
        if (baseOwner === undefined) {
          const base = readBase();
          if (base !== null && typeof base !== "string") return base;
          baseOwner = base;
        }
        if (baseOwner !== null) {
          const role = member.kind === "MethodDeclaration" ? "method" : member.kind === "GetAccessor" ? "getter" : "setter";
          const slot = inheritedDeclaration(source, sources, unit, klass.tsonic.definition, baseOwner, owner, role, pay, invalid);
          if (slot.kind !== "complete") return slot;
          if (slot.value !== null) inheritedMember = slot.value === "new" ? null : slot.value.endpoint.declaration;
        }
      }
      const declarations = declarationEntries ??= new Map();
      declarations.set(selected.value, { provided: entries, ...(inheritedMember === undefined ? {} : { inheritedMember }) });
      const full = entries[0];
      const shortest = entries.at(-1);
      if (full === undefined || shortest === undefined) return invalid("A declaration requires its actual admitted entries.");
      const retainInitializer = (childBody: BodyId, declaration: DefId, local: boolean): DataflowStop | ElaborationNoResult | null => {
        const record = chargeResultEntries(account, 1);
        if (record !== null) return record;
        const child = { body: childBody, bindings: instance.bindings };
        const identity = admit({ kind: "artifact", instance: child });
        if (identity !== null) return identity;
        const ready = requireBody(child);
        if (ready.kind !== "ok") return ready;
        const keep = chargeWork(account, local ? 5 : 2) ?? chargeResultEntries(account, 4);
        if (keep !== null) return keep;
        if (ready.value.owner !== declaration || ready.value.params.length !== 0)
          return invalid("A declaration initializer requires the argumentless body of its actual binding.");
        if (local && (ready.value.receiver?.role !== "local-initializer" || ready.value.receiver.member !== owner))
          return invalid("A local initializer belongs to the lexical member that declares its binding.");
        declarations.set(ready.value, { provided: [0] });
        return null;
      };
      for (let index = shortest; index < full; index++) {
        const step = chargeWork(account, 2);
        if (step !== null) return step;
        const formal = signature.parameters[index];
        if (formal === undefined || !formal.acceptsOmission) return invalid("An omitted declaration formal must be omittable.");
        const initializer = formal.initializer;
        if (initializer === null) continue;
        if (formal.declaration === null) return invalid("A declaration default belongs to a declared formal.");
        const stop = retainInitializer(initializer, formal.declaration, false);
        if (stop !== null) return stop;
      }
      for (let index = 0; index < selected.value.nestedBodies.length; index++) {
        const read = pay();
        if (read !== null) return read;
        const child = selected.value.nestedBodies[index];
        if (child === undefined) return invalid("A declaration has dense nested body placements.");
        const lookup = pay(4 + child.length);
        if (lookup !== null) return lookup;
        const checked = sources.bodies.get(child);
        if (checked === undefined) return invalid("A nested placement has its actual checked body.");
        const binding = sources.parentOf(checked.root);
        if (binding?.kind !== "VariableDeclaration") continue;
        const retained = pay(5);
        if (retained !== null) return retained;
        const phase = binding.tsonic;
        if (!("initializer" in phase) || phase.declaration.kind !== "local" || phase.declaration.local.body !== body || phase.initializer !== child
          || binding.initializer !== checked.root) continue;
        const stop = retainInitializer(child, checked.owner, true);
        if (stop !== null) return stop;
      }
    }
    return null;
  };
  const prepareAll = (classes: ReadonlySet<DeclarationClass> | null, exposed: boolean) => {
    if (classes !== null) for (const klass of classes) {
      if (!exposed && additional !== null) {
        const check = pay();
        if (check !== null) return check;
        if (additional.has(klass)) continue;
      }
      const stop = prepare(klass, exposed);
      if (stop !== null) return stop;
    }
    return null;
  };
  return prepareAll(roots.exposedClasses, true) ?? prepareAll(additional, true) ?? prepareAll(roots.internalClasses, false)
    ?? prepareAll(internalBases, false) ?? { kind: "complete", value: declarationEntries };
}
