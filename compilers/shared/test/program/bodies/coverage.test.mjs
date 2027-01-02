import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { callableStorage, callablePairs, closureUses, interfacePairs } from "./readings/dispatch.mjs";
import {
    choiceReads,
    choiceDeclarations,
    optionalTransfers,
    transferPaths,
    transferReads,
    transferExits,
} from "./readings/transfers.mjs";
import { distinctCalls, genericCases, inferredCalls, writtenResults } from "./readings/generics.mjs";
import {
    arrowDefinitions,
    returnedAlternatives,
    returnedLocal,
    arrowIdentities,
    externalKeeping,
    externalModes,
    externalWork,
    writtenDefinitions,
} from "./readings/shared-definitions.mjs";
import { test } from "node:test";
import { libraries } from "../../../../../tests/programs/comparisons/libraries.mjs";
import { compare } from "../../cases/comparison/compare.mjs";
import { rejectChangedStart } from "./readings/access-damage.mjs";
import { compareCalls } from "./execution/call-order.mjs";
import { captureMoves } from "./capture-moves.mjs";
import { discardedResults } from "./discarded.mjs";
import { finalizerStorage, protectedOffers, terminalTransfers } from "./finalizer.mjs";
import { relay } from "./relay.mjs";
import { compareConditionalEnd, compareScope, rejectHiddenEnd } from "./execution/scope-order.mjs";
import { compareFlow, compareWaitingReturns } from "./execution/flow-order.mjs";
import { compareStores } from "./execution/store-order.mjs";
import { storeCases } from "./execution/store-cases.mjs";
import { build, outcomeOf } from "../../cases/current.mjs";
import { projectOf, readCases } from "../../cases/read.mjs";
import {
    inputReplacement,
    captureWrites,
    captureSharing,
    narrowedArms,
    narrowedAddress,
    mutableAddresses,
    indirectAddresses,
    retainedAddresses,
    returnedAddresses,
    capturedAddress,
    syntheticActivation,
    displacedStorage,
    projectedChanges,
    entryHomes,
} from "./readings/storage.mjs";
import {
    accountReadings,
    traversalStorage,
    conditionalStorage,
    awaitedAccess,
    armInstalls,
    operandDuties,
    repeatedTest,
    inputConversions,
    decidedTests,
    emptyArms,
    retainedPart,
    callableLinks,
    presentConversions,
    switchSubjects,
    closureEnds,
    closureExecutors,
    compileBodyClient,
    entryReachability,
    acquiredReads,
    indexedReading,
    nestedReading,
} from "./readings.mjs";
import { include, measure, summary, totals } from "./readings/counts.mjs";
import { inputTransfers, readInputs } from "./readings/read-inputs.mjs";
import { taskPrefixes, prefixCases, frameStores, frameCircles } from "./readings/task-prefix.mjs";
import { failureHomes } from "./readings/homes.mjs";
import { joinedText, waitingOperands, waitingRanges } from "./readings/grouped.mjs";
import { missingDeparture } from "./readings/outcomes.mjs";
import {
    directOperands,
    sharedAlternatives,
    nestedFieldLoans,
    computedInputs,
    foldedDecision,
    separatedFields,
    separatedEnds,
    orderedText,
    earlierOperand,
    missingObservation,
    immediateReads,
    lentOperand,
    preservedOperand,
    strictArguments,
} from "./readings/operands.mjs";
import { damageCases, missingAccess, rejectDamaged } from "./damage.mjs";
import {
    constantLoans,
    suspendedLoans,
    lentLiterals,
    interfaceLoans,
    indirectBacking,
    indirectResults,
    localLoans,
    resultLoans,
    savedBase,
    sliceBacking,
    storedExternal,
    suspendedCallResults,
    storedFields,
    storedOrigins,
    storedProjection,
} from "./stored-loans.mjs";
import { receiverCompletion, receiverReplacement, mixedReceivers } from "./receivers.mjs";
import { checkTraversal, cursorDecisions, traversals } from "./traversal.mjs";

async function* corpus() {
    for (const { name, content } of await readCases()) {
        const project = projectOf(content);
        yield { name, project, check: outcome => assert.deepEqual(compare(project, content, outcome), [], name) };
    }
}

async function* comparisons() {
    for (const [name, load] of await libraries()) {
        const project = await load();
        yield { name, project, check: outcome => assert.equal(project.checkOutcome(outcome), null, name) };
    }
}

async function record({ source, selection }, inputs, group, folder, context) {
    const totalsForGroup = totals();
    const cases = [];
    let accepted = 0;
    let failed = 0;
    for await (const { name, project, check } of inputs) {
        try {
            // Extra driver modules can change entry and input diagnostics.
            // Check the exact source first. Only accepted projects need a driver.
            const result = source.checkSource(build(source, project));
            const outcome = outcomeOf(source, result);
            check(outcome);
            if (outcome.accepted === undefined) {
                assert.equal(result.assembly, null);
                cases.push({ name, outcome: Object.keys(outcome)[0] });
                continue;
            }
            assert.ok(result.assembly, "missing assembly");
            const selected = selection.checkSource(build(selection, project));
            assert.ok(selected.assembly, "driver rejected accepted source");
            const measured = measure(selection, selected.assembly, project.library);
            if (project.library) {
                assert.equal(measured.selections, outcome.accepted.length, "library roots");
            }
            accepted++;
            include(totalsForGroup, measured);
            cases.push({ name, outcome: "accepted", ...summary(measured) });
        } catch (cause) {
            failed++;
            cases.push({ name, outcome: "failed", reason: cause.stack ?? String(cause) });
        }
    }
    const total = summary(totalsForGroup);
    const file = join(folder, group + ".json");
    await writeFile(file, JSON.stringify({ group, accepted, failed, total, cases }, null, 2) + "\n");
    context.diagnostic(file + " " + JSON.stringify(total));
    assert.equal(failed, 0, group + " failed cases in " + file);
    assert.ok(total.selections > 0 && total.bodies >= total.selections, group);
    if (group === "corpus") {
        assert.ok(accepted > 1000, String(accepted));
    }
}

test("every admitted root publishes both cleanup projections in each reached domain", async context => {
    const clients = await compileBodyClient();
    const api = clients.selection;
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(".temp/body-coverage-");
    // Keep failures independent. A broken fixture must not hide the corpus
    // report, and a bad library must not suppress the other library results.
    await context.test("library comparisons", t => record(clients, comparisons(), "libraries", folder, t));
    await context.test("corpus", t => record(clients, corpus(), "corpus", folder, t));
    await context.test("text parts retain their resumed values across every later wait", () => joinedText(api));
    await context.test("a failure ends the saved input or the installed receiver at the last handoff", () =>
        failureHomes(api),
    );
    await context.test("earlier operands name the saved value live at the next wait", () => waitingOperands(api));
    await context.test("a range retains the installed list instead of its earlier elements", () => waitingRanges(api));
    await context.test("distinguish fields needed only for release", () => separatedEnds(api));
    await context.test("separate independent fields at the common boundary", () => separatedFields(api));
    await context.test("evaluate effects before a saved text part", () => orderedText(api));
    await context.test("reject an earlier effect without its result slot", () => missingObservation(api));
    await context.test("save each earlier operand before a later write to its place", () => earlierOperand(api));
    await context.test("use direct operands at immediate stores and strict sibling calls", () => directOperands(api));
    await context.test("lend a fresh object directly to an immediate reader", () => lentOperand(api));
    await context.test("preserve the home of a loan through activation, retention and independent cleanup", () =>
        immediateReads(api),
    );
    await context.test("keep strict call arguments in their own positions", () => strictArguments(api));
    await context.test("save the owner needed on failure of a later argument", () => preservedOperand(api));
    await context.test("a user cursor names its null test and an async producer names exhaustion", () =>
        cursorDecisions(api),
    );
    for (const example of traversals) {
        await context.test(example.name, () => checkTraversal(api, example));
    }
    for (const [name, damage] of Object.entries(damageCases)) {
        await context.test("reject " + name, () => rejectDamaged(api, damage));
    }
    await context.test("reject a noncopyable load without acquisition", () => missingAccess(api));
    await context.test("reject a loop whose exit lost its named point", () => missingDeparture(api));
    await context.test("publish entry before operands and exclude unselected arms", () => entryReachability(api));
    await context.test("preserve both entries of a conditional receiver completion", () => mixedReceivers(api));
    await context.test("constructor completion follows each checked install", () => receiverCompletion(api));
    await context.test("a moved read clears its guard before observation and handoff", () => acquiredReads(api));
    await context.test("a failed old end reaches the same receiver installation", () => receiverReplacement(api));
    await context.test("convert the retained positive coalescing operand once", () => presentConversions(api));
    await context.test("read stable switch subjects directly and preserve projections", () => switchSubjects(api));
    await context.test("empty alternatives and completed operands owe no later end", () => operandDuties(api));
    await context.test("a mutable field loan keeps the inner class loan distinct", () => nestedFieldLoans(api));
    await context.test("one evaluation depends on its checked type or number argument", () => computedInputs(api));
    await context.test("a folded test consumes exactly its installed literal", () => foldedDecision(api));
    await context.test("narrowed reads name their exact decision and outcome", () => narrowedArms(api));
    await context.test("each choice arm names only its own result installation", () => armInstalls(api));
    await context.test("preparations stay with their own operands at a shared handoff", () => inputConversions(api));
    await context.test("save discarded results on successful production before cleanup", () => discardedResults(api));
    await context.test("repeated narrowed calls select exactly one body at the surviving type", () =>
        inferredCalls(api),
    );
    await context.test("one native link cannot join different passing modes", () => externalModes(api));
    await context.test("the work in an argument does not split a native declaration", () => externalWork(api));
    await context.test("an operation that keeps its input and calls nothing needs no executor", () =>
        externalKeeping(api),
    );
    await context.test(
        "equivalent written declarations retain every closed application",
        () => writtenDefinitions(api),
        writtenResults(api),
    );
    await context.test("an arrow without a parameter keeps one body around it", () => arrowDefinitions(api));
    await context.test("returned alternatives exclude their test", () => returnedAlternatives(api));
    await context.test("a returned local excludes its initializer", () => returnedLocal(api));
    await context.test("a shared definition retains identity, call and choice sites in its own arrows", () =>
        arrowIdentities(api),
    );
    for (const check of genericCases()) {
        await context.test("written generic applications / " + check.name, () => check(api));
    }
    await context.test("observation sites split only the calls that need a narrower proof", () => distinctCalls(api));
    await context.test("a shared field and its place have the same physical arms", () => sharedAlternatives(api));
    await context.test("specialized tests retain only live decisions", () => decidedTests(api));
    await context.test("an empty arm returns to the common completion with its cleanup", () => emptyArms(api));
    await context.test("release just the saved element of a retained list", () => retainedPart(api));
    await context.test("decode direct callable suppliers and distinguish interface links", () => callableLinks(api));
    await context.test("callable storage distinguishes positions of the same type", () => callableStorage(api));
    await context.test("list each selected callable widening once in supplier order", () => callablePairs(api));
    await context.test("publish each selected interface widening once in supplier order", () => interfacePairs(api));
    await context.test("end a lent closure only when its supplier requires it", () => closureEnds(api));
    await context.test("prove every value use of a local closure is a direct call", () => closureUses(api));
    await context.test("use one executor edge for a known callee and its caller", () => closureExecutors(api));
    await context.test("forward whole writes and stop at fields", () => inputReplacement(api));
    await context.test("retain displaced storage through a loan only for selected types", () => displacedStorage(api));
    await context.test("publish only guard changes of the retained projection", () => projectedChanges(api));
    await context.test("reuse a branch test slot without a replacement", () => repeatedTest(api));
    await context.test("initialize guards without a lexical sequence", () => syntheticActivation(api));
    await context.test("share only the bindings a closure borrows", () => captureSharing(api));
    await context.test("carry writes through a moved closure home", () => captureWrites(api));
    await context.test("distinguish whole moves from reusable capture homes", () => captureMoves(api));
    await context.test("preserve whole replacement across union narrowing", () => narrowedAddress(api));
    await context.test("publish escaping module constants for each selection", () => constantLoans(api));
    await context.test("keep constant loans alive in task and generator frames", () => suspendedLoans(api));
    await context.test("distinguish lent literal lifetimes by occurrence", () => lentLiterals(api));
    await context.test("retain the backing through each slice that supplies a surviving view", () => sliceBacking(api));
    await context.test("follow backing through indirect calls to their consumers", () => indirectBacking(api));
    await context.test("share borrowed result demands between indirect calls and all suppliers", () =>
        indirectResults(api),
    );
    await context.test("publish selected caller demands on the signature of a returned loan", () => resultLoans(api));
    await context.test("keep both sources of a loan installed in an unread local", () => localLoans(api));
    await context.test("preserve the supplying loan for a borrowed interface delivery", () => interfaceLoans(api));
    await context.test("publish the whole loan support of a saved projection base", () => savedBase(api));
    await context.test("keep the saved base of a loan projected into a closure", () => storedProjection(api));
    await context.test("waiting preserves borrowed locations through their supplying calls", () =>
        suspendedCallResults(api),
    );
    await context.test("distinguish storing a loan from replacing a referent", () => storedFields(api));
    await context.test("keep separate external origins through stored and returned loans", () => storedExternal(api));
    await context.test("trace stored loans through results, receivers and indirect calls", () => storedOrigins(api));
    await context.test("follow whole replacements through a retained loan field", () => retainedAddresses(api));
    await context.test("keep returned loan backing separate from replacement", () => returnedAddresses(api));
    await context.test("track open and closed callback inputs through widening", () => indirectAddresses(api));
    await context.test("transfer only if all paths release the old value", () => transferPaths(api));
    await context.test("lend through stable reads and keep independent fields", () => transferReads(api));
    await context.test("lend a conditional only through a common stable read", () => choiceReads(api));
    await context.test("keep every possible initializer live through dependent reads", () => choiceDeclarations(api));
    await context.test("take a union payload only after all overlapping demands", () => optionalTransfers(api));
    await context.test("preserve old values through handlers and finalizers", () => transferExits(api));
    await context.test("require mutable argument addresses only for replacement", () => mutableAddresses(api));
    await context.test("separate lexical capture from a retained address", () => capturedAddress(api));
    await context.test("resume a traversal with its source and position and end the right producer", () =>
        traversalStorage(api),
    );
    await context.test("delegate with ordinary item access and separate request and end failures", () => relay(api));
    await context.test("keep only evaluation of a terminal transfer operand", () => terminalTransfers(api));
    await context.test("mark reached offers in each protected child", () => protectedOffers(api));
    await context.test("compare whole-owner presence across finalizer entries", () => finalizerStorage(api));
    await context.test("report conditional occupancy even without a replacement", () => conditionalStorage(api));
    await context.test("direct waits in loops and self calls share only their own circle", () => frameCircles(api));
    await context.test("frame replacement samples prior occupancy only on request", () => frameStores(api));
    await context.test("split eager tasks after input loans and before suspension", () => taskPrefixes(api));
    await context.test("locate the first suspension of the borrowed prefix cases", () => prefixCases(api));
    await context.test("prove read-only formals independently of argument saves", () => readInputs(api));
    await context.test("distinguish scalar observations from transferred inputs", () => inputTransfers(api));
    await context.test("initialize owned input homes once before suspension", () => entryHomes(api));
    await context.test("await takes fresh tasks with both owned and scalar results", () => awaitedAccess(api));
    await context.test("call order and replacement failures", () => compareCalls(api));
    await context.test("reject changed read access and a changed or missing background handoff", () =>
        rejectChangedStart(api),
    );
    await context.test("reject an end linked only to ProofOnly", () => rejectHiddenEnd(api));
    await context.test("a conditional move clears only the acquired owner it consumes", () =>
        compareConditionalEnd(api),
    );
    for (const n of [1, 2]) {
        await context.test("reading 11, visit(" + n + ")", () => compareScope(api, n));
    }
    await context.test("the finalizer resumes the matching return and ends the other argument", () =>
        compareWaitingReturns(api),
    );
    for (const entry of ["loop", "values", "run"]) {
        await context.test("control order " + entry, () => compareFlow(api, entry));
    }
    for (const fixture of storeCases) {
        await context.test(fixture.name, () => compareStores(api, fixture));
    }
    await context.test("Account readings", async () => {
        for (const [name, text] of accountReadings(api)) {
            await writeFile(join(folder, name + ".txt"), text);
        }
    });
    await context.test("indexed wait reading", async () => {
        await writeFile(join(folder, "indexed.txt"), indexedReading(api));
    });
    await context.test("nested call reading", async () => {
        await writeFile(join(folder, "nested.txt"), nestedReading(api));
    });
});
