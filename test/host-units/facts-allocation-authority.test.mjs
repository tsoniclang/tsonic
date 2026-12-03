import assert from "node:assert/strict";
import test from "node:test";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { accountFailure, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { parseFacts, printFacts, verifyFacts } from "../../packages/host/dist/ir-facts/index.js";
import { verifyRelationalArena } from "../../packages/host/dist/ir-facts/verify-relations.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { completeVerification, verificationAccount } from "./fixtures/facts-verification.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

const sourceArray = name => `export function ${name}(values: Native[], value: Native): Native {
  try { return [...values, value].length; } catch (error) { throw error; }
}`;

test("allocation producers use the independently completed occurrence of their exact execution", async suite => {
  const base = await nativeInt32Input(await loadFrontFixture(), sourceArray("run") + sourceArray("other"), true, ["run", "other"]);
  const nativeFacts = { ...base.snapshot.nativeFacts,
    arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
    arrayExtents: base.snapshot.nativeFacts.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row) };
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts } };
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, checked.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const { facts, verification } = analyzed.value;
  const samples = [];
  for (const value of facts.values()) {
    const allocation = value.arena.producers.find(row => row.kind === "allocation");
    if (allocation === undefined) continue;
    const { execution } = value;
    const owner = { kind: "body", execution };
    const ready = verification.arenaOf(owner);
    const mir = verification.mirBody(execution.instance);
    const tir = verification.tirBody(execution.instance);
    assert.equal(ready === value.arena, true);
    assert.equal(allocation.at.kind, "node");
    assert.equal(allocation.at.node.kind, "body");
    assert.equal(allocation.at.node.value.body, execution.instance.body);
    assert.equal(tir.root.kind, "Block");
    assert.equal(mir !== null, true);
    assert.equal(mir.blocks.some(block => block.terminator.kind === "array-start" &&
      block.terminator.tir.node === allocation.at.node.value.node), true);
    samples.push({ value, owner, ready, mir, tir, allocation });
  }
  assert.equal(samples.length, 2);
  const [first, second] = samples;
  assert.notEqual(first.owner.execution.instance.body, second.owner.execution.instance.body);
  assert.equal(first.allocation.id, second.allocation.id);
  const finding = (rule, site, value) => ({ rule, site, detail: [{ kind: "text", value }] });
  const mismatch = finding("producer-resolves", { kind: "producer", owner: first.owner, producer: first.allocation.id },
    "An allocation producer retains its actual construction occurrence in this relational arena.");

  await suite.test("a copied original resolves, but a same-body Block and a foreign real allocation do not", () => {
    const decoded = parseFacts(printFacts(first.value));
    assert.equal(decoded.kind, "parsed");
    assert.equal(decoded.value.arena === first.ready, false);
    const verify = value => completeVerification(verifyFacts(value, first.mir, verification, verificationAccount()));
    assert.deepEqual(verify(decoded.value), []);
    const replace = at => ({ ...decoded.value, arena: { ...decoded.value.arena,
      producers: decoded.value.arena.producers.map(row => row.id === first.allocation.id ? { ...row, at } : row) } });
    const block = { kind: "body", value: { body: first.owner.execution.instance.body, node: first.tir.root.id } };
    assert.equal(verification.nodeExists(block), true);
    assert.notEqual(block.value.node, first.allocation.at.node.value.node);
    assert.deepEqual(verify(replace({ kind: "node", node: block })), [mismatch]);
    assert.equal(verification.nodeExists(second.allocation.at.node), true);
    assert.deepEqual(verify(replace(second.allocation.at)), [
      finding("cross-owner-qualified", { kind: "node", at: second.allocation.at.node },
        "A relational occurrence must belong to the same actual body or summary owner."),
    ]);
  });

  await suite.test("an unopened supplied-count owner does not borrow another completed arena", () => {
    const unopened = { kind: "body", execution: { ...first.owner.execution, provided: 0 } };
    assert.equal(verification.arenaOf(unopened), null);
    assert.equal(verification.arenaOf(second.owner) === second.ready, true);
    assert.deepEqual(completeVerification(verifyRelationalArena(first.value.arena, unopened, verification, verificationAccount())), [
      finding("cross-owner-qualified", { kind: "execution", execution: unopened.execution },
        "The actual relational owner must resolve to its canonical arena."),
    ]);
  });

  await suite.test("independent arena, ordinal and occurrence reads have exact paid prefixes and sticky refusal", () => {
    function run(meter) {
      const reads = [];
      const reached = role => {
        const { work, entries } = InvocationAccount.stateOf(meter);
        reads.push({ role, work, entries });
      };
      const rows = first.ready.producers.slice();
      const authorized = rows[first.allocation.id];
      Object.defineProperty(rows, first.allocation.id, { get() {
        reached("ordinal");
        return { id: authorized.id, path: authorized.path, kind: authorized.kind,
          get at() { reached("occurrence"); return authorized.at; } };
      } });
      const retained = { ...first.ready, get producers() { reached("vector"); return rows; } };
      const context = { ...verification, arenaOf(owner) {
        reached("arena");
        assert.equal(verification.arenaOf(owner) === first.ready, true);
        return retained;
      } };
      const block = { kind: "body", value: { body: first.owner.execution.instance.body, node: first.tir.root.id } };
      const producers = first.value.arena.producers.map(row => row.id === first.allocation.id ? {
        id: row.id, path: row.path, kind: row.kind,
        get at() {
          reached("candidate site");
          return { kind: "node", get node() { reached("candidate node"); return block; } };
        },
      } : row);
      const arena = { ...first.value.arena, producers };
      return { reads, result: verifyRelationalArena(arena, first.owner, context, meter), retry: () =>
        verifyRelationalArena(arena, first.owner, context, meter) };
    }
    const meter = verificationAccount();
    const full = run(meter);
    assert.deepEqual(completeVerification(full.result), [mismatch]);
    assert.deepEqual(full.reads.map(row => row.role), ["candidate site", "candidate node", "arena", "vector", "ordinal", "occurrence"]);
    const [site, node, lookup, vector, ordinal, occurrence] = full.reads;
    assert.deepEqual(site, { ...node, role: "candidate site" });
    assert.equal(vector.work, lookup.work + 1);
    assert.deepEqual(vector, { ...ordinal, role: "vector" });
    assert.equal(occurrence.work, ordinal.work + 1);
    assert.equal(occurrence.entries, ordinal.entries + 1);
    const { work, entries } = InvocationAccount.stateOf(meter);
    for (const [dimension, limit] of [["work", work], ["entries", entries]]) {
      for (let bound = 0; bound < limit; bound += 1) {
        const capped = createAccount({ maximumWork: dimension === "work" ? bound : work,
          maximumResultEntries: dimension === "entries" ? bound : entries });
        const cut = run(capped);
        assert.equal(cut.result.kind, "resource-limit", `${dimension} ${bound}`);
        assert.equal(cut.result.dimension, dimension === "work" ? "work" : "result-entries");
        assert.equal(cut.result, accountFailure(capped));
        assert.equal("violations" in cut.result, false);
        const prefix = full.reads.filter(row => row[dimension] <= bound);
        assert.deepEqual(cut.reads, prefix, `${dimension} ${bound}`);
        assert.equal(cut.retry(), cut.result);
        assert.deepEqual(cut.reads, prefix, `sticky ${dimension} ${bound}`);
      }
    }
  });

  await suite.test("the already retained arena only opens the owner once", () => {
    const account = verificationAccount();
    let openings = 0;
    const context = { ...verification, arenaOf(owner) {
      openings += 1;
      assert.equal(verification.arenaOf(owner) === first.ready, true);
      return first.ready;
    } };
    const baseline = verifyRelationalArena(first.ready, first.owner, verification, verificationAccount());
    assert.deepEqual(completeVerification(baseline), []);
    assert.deepEqual(completeVerification(verifyRelationalArena(first.ready, first.owner, context, account)), []);
    assert.equal(openings, 1);
  });
});
