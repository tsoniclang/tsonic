import type { Result } from "../../diag/contract.js";
import type { DataflowAccount, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork, solve } from "../../dataflow/index.js";
import type { ExecutionStorageUse, SuspensionLiveEdge } from "../../ir-facts/contract.js";
import type { BlockId } from "../../ids/contract.js";
import type { MirBlock } from "../../ir-mir/contract.js";
import type { Execution } from "../../ir-types/contract.js";
import { sameInstance } from "../../ir-types/index.js";
import { localOwnershipOfMir, visitMirControlEdges, visitMirStorageExposures } from "../../ir-mir/index.js";
import type { StorageUseDeps, StorageUseInput } from "./contract.js";
import type { Analysis, Bits } from "./model.js";
import { captureByLocation, defect, required, refusalOf, emptyBits, lattice, placeFactsOf, placeOf, statementReads,
  setBit, statementBefore, stopped, terminatorBefore, work } from "./model.js";

const emptyRows: readonly [] = [];

function stoppedResult(input: StorageUseInput, account: DataflowAccount): Result<ExecutionStorageUse> {
  return refusalOf(input.execution, required(accountFailure(account), "a failed operation has no invocation stop"));
}
function instanceWork(account: DataflowAccount, execution: Execution): boolean {
  const instance = execution.instance;
  if (chargeWork(account, 8 * (1 + instance.body.length)) !== null) return false;
  if (instance.bindings.kind !== "instantiated") return defect("an execution requires complete bindings, not a template");
  const bindings = instance.bindings.bindings;
  for (const rows of [bindings.classBindings, bindings.methodBindings, bindings.capturedBindings]) {
    if (chargeWork(account, 8 * rows.length) !== null) return false;
    for (const row of rows) if (chargeWork(account, 1 + row.parameter.length) !== null) return false;
  }
  if (chargeWork(account, 8 * bindings.selfBindings.length) !== null) return false;
  for (const row of bindings.selfBindings) if (chargeWork(account, 1 + row.owner.length) !== null) return false;
  return true;
}
function escapeStorage(analysis: Analysis, place: number): DataflowStop | null {
  if (!work(analysis)) return accountFailure(analysis.account);
  const facts = placeOf(analysis, place);
  if (facts.root !== null && !facts.throughDeref && !setBit(analysis, analysis.escaped, facts.root))
    return accountFailure(analysis.account);
  return null;
}

function escapesOf(analysis: Analysis): void {
  const sources = new Map<string, Map<number, number[]>>();
  for (const local of analysis.body.locals) {
    if (!work(analysis)) return;
    const source = local.source;
    if (source === null) continue;
    let rows = sources.get(source.body);
    if (rows === undefined) { rows = new Map(); sources.set(source.body, rows); }
    let targets = rows.get(source.local);
    if (targets === undefined) { targets = []; rows.set(source.local, targets); }
    targets.push(local.id);
  }
  visitMirStorageExposures(analysis.body, {
    admit: () => chargeWork(analysis.account, 1),
    address: place => escapeStorage(analysis, place),
    capture: capture => {
      if (!captureByLocation(capture)) return null;
      const stopped = escapeStorage(analysis, capture.place);
      if (stopped !== null) return stopped;
      for (const local of sources.get(capture.local.body)?.get(capture.local.local) ?? []) {
        if (!work(analysis) || !setBit(analysis, analysis.escaped, local)) return accountFailure(analysis.account);
      }
      return null;
    },
  });
}
export function analyzeBodyStorageUse(deps: StorageUseDeps, input: StorageUseInput): Result<ExecutionStorageUse> {
  const { account } = deps;
  const prior = accountFailure(account);
  if (prior !== null) return prior.kind === "refused" ? prior : stoppedResult(input, account);
  const { body, execution } = input;
  if (!instanceWork(account, execution)
    || !instanceWork(account, { instance: { body: body.body, bindings: body.bindings }, provided: execution.provided }))
    return stoppedResult(input, account);
  if (!sameInstance(execution.instance, { body: body.body, bindings: body.bindings })) return defect("the lowered body belongs to another execution");
  let suspensions: MirBlock[] | null = null;
  for (let position = 0; position < body.blocks.length; position += 1) {
    const read = chargeWork(account, 1);
    if (read !== null) return refusalOf(execution, read);
    const block = required(body.blocks[position], "a lowered block is missing");
    const terminal = block.terminator;
    if (terminal.kind !== "await" && terminal.kind !== "yield" && terminal.kind !== "delegate"
      && !(terminal.kind === "call" && terminal.callee.kind === "body" && terminal.callee.completion === "join")) continue;
    const keep = chargeResultEntries(account, suspensions === null ? 2 : 1);
    if (keep !== null) return refusalOf(execution, keep);
    (suspensions ??= []).push(block);
  }
  if (suspensions === null) return { kind: "ok", value: { suspensionEdges: emptyRows }, diagnostics: emptyRows };
  const words = Math.ceil(body.locals.length / 32);
  const setup = chargeWork(account, 1 + words * 2);
  if (setup !== null) return refusalOf(execution, setup);
  const zero = new Uint32Array(words);
  const places = placeFactsOf(body, account);
  if (accountFailure(account) !== null) return stoppedResult(input, account);
  const analysis: Analysis = { body, places, words, zero, escaped: new Uint32Array(words), account };
  escapesOf(analysis);
  if (stopped(analysis)) return stoppedResult(input, account);
  for (const local of body.locals) {
    if (!work(analysis)) return stoppedResult(input, account);
    const ownership = localOwnershipOfMir(local.mode);
    if (ownership === "undecided") return defect("a ready execution has an undecided local storage mode");
    if (ownership === "external" && !setBit(analysis, analysis.escaped, local.id))
      return stoppedResult(input, account);
  }
  const values = lattice(analysis);
  const solution = solve(body, execution.provided, {
    direction: "backward", lattice: values, boundary: zero,
    statement: (statement, state) => {
      const uses = emptyBits(analysis);
      if (stopped(analysis) || !statementReads(analysis, statement, uses)) return state;
      return statementBefore(analysis, statement, state, uses);
    },
    terminator: (terminator, successors) => {
      if (!work(analysis, successors.length)) return zero;
      const entries = new Map(successors.map(row => [row.target, row.state]));
      return terminatorBefore(analysis, terminator, target => required(entries.get(target), "a terminator successor has no entry state"),
        terminator.kind === "cleanup-resume" ? successors.map(row => row.target) : []);
    },
  }, account);
  if (solution.kind !== "complete") return refusalOf(execution, solution);
  let suspensionEdges: SuspensionLiveEdge[] | null = null;
  for (const block of suspensions) {
    if (!work(analysis)) return stoppedResult(input, account);
    const position = block.id;
    if (solution.value.reachable[position] !== true) continue;
    const qualified = solution.value.qualifiedSuccessors;
    let states: Map<BlockId, Bits> | null = null;
    if (qualified !== undefined) {
      if (chargeResultEntries(account, 1) !== null) return stoppedResult(input, account);
      states = new Map();
      for (const row of qualified[position] ?? emptyRows) {
        if (!work(analysis)) return stoppedResult(input, account);
        const prior = states.get(row.target);
        if (prior === undefined) {
          if (chargeResultEntries(account, 1) !== null) return stoppedResult(input, account);
          states.set(row.target, row.state);
        } else {
          const joined = values.join(prior, row.state, account);
          if (stopped(analysis)) return stoppedResult(input, account);
          states.set(row.target, joined);
        }
      }
    }
    const at = states;
    const cut = visitMirControlEdges(block.terminator, { kind: "edges",
      admit: () => chargeWork(account, 1) ?? chargeResultEntries(account, suspensionEdges === null ? 2 : 1),
      visit: (kind, target, destination) => {
        const liveWords = required(at === null ? solution.value.entry[target] : at.get(target), "a suspension edge has no actual arrival state");
        (suspensionEdges ??= []).push({ block: position, role: kind === "resume" ? kind : kind === "suspension-return" ? "return" : "unwind",
          target, destination, liveWords });
        return null;
      } });
    if (cut !== null) return refusalOf(execution, cut);
  }
  return { kind: "ok", value: { suspensionEdges: suspensionEdges ?? emptyRows }, diagnostics: emptyRows };
}
