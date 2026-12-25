// The compiler evaluates the calls of the cases, and gets what a program gets.
import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import { inBytes } from "./bytes.mjs";
import { compiler, current } from "./current.mjs";
import { projectOf, readCases } from "./read.mjs";
import { bitsOf, halves, numberOf, shortestText } from "./shortest.mjs";

const quoted = value => JSON.stringify(value);
const float = type => /^float(32|64)/.test(type);

// The value as an expression of this type, or null if a case has no text for it.
function literal(value, type) {
    if (value === null) return "null";
    if (typeof value === "string") return quoted(value);
    if (typeof value === "boolean") return String(value);
    if (Array.isArray(value)) {
        const items = value.map(item => literal(item, type.replace(/\[\w*\]$/, "")));
        return items.includes(null) ? null : "[" + items.join(", ") + "]";
    }
    const text = typeof value === "number" ? String(value) : value.integer ?? value.float;
    if (text === undefined) return null;
    const whole = float(type) && !/[.eIN]/.test(text) ? text + ".0" : text;
    const special = { NaN: "0.0 / 0.0", Infinity: "1.0 / 0.0", "-Infinity": "-1.0 / 0.0" }[text];
    return special === undefined ? whole : `${type.startsWith("float32") ? "float32" : "float64"}(${special})`;
}

// Whether the place does not have the value.
function differs(place, value, type) {
    if (Array.isArray(value)) {
        const item = type.replace(/\[\w*\]$/, "");
        return [`${place}.slice(0).count !== ${value.length}`, ...value.map((part, i) => differs(`${place}[${i}]`, part, item))].join(" || ");
    }
    const missing = value !== null && /\bnull\b/.test(type) ? place + " === null || " : "";
    if (value?.float === "NaN") return `${missing}${place} === ${place}`;
    const zero = value?.float === "-0" ? ` || 1.0 / ${place} > 0.0` : "";
    const arms = type.split("|").map(arm => arm.trim()).filter(arm => arm !== "null");
    if (arms.length > 1 && value !== null) {
        const arm = arms.includes(typeof value) ? typeof value : arms.find(name => /^(u?int|float)/.test(name));
        return `!is<${arm}>(${place}) || ${place} !== ${literal(value, arm)}`;
    }
    return `${missing}${place} !== ${literal(value, type)}${zero}`;
}

// The declared types of the inputs and the result of the function with this name in one of these texts. The interface of the
// compiler has no signatures, and the syntax of a declaration is that of TypeScript.
function declared(texts, name) {
    for (const text of texts) {
        const file = ts.createSourceFile("case.ts", text, ts.ScriptTarget.Latest), written = node => node === undefined ? "" : node.getText(file);
        const found = file.statements.find(row => ts.isFunctionDeclaration(row) && row.name?.text === name && row.body !== undefined);
        if (found === undefined) continue;
        const result = written(found.type), alias = file.statements.find(row => ts.isTypeAliasDeclaration(row) && row.name.text === result);
        return { inputs: found.parameters.map(row => written(row.type)), result: alias === undefined ? result : written(alias.type) };
    }
    throw new Error("no function " + name);
}

// A function that calls the case and compares, and a constant that asks for it.
function check(types, { call, with: given = [], gives, throws }, index) {
    const use = `${call}(${given.map((value, i) => literal(value, types.inputs[i] ?? "")).join(", ")})`;
    const answer = "answer" + index, wrong = condition => `if (${condition}) throw new Error("wrong");`;
    const body = throws !== undefined ? `let ${answer}: string | null = null; try { ${use}; } catch (error) { ${answer} = error.message; } ${wrong(`${answer} === null || ${answer} !== ${quoted(throws)}`)}`
        : gives === undefined ? use + ";" : `const ${answer} = ${use}; ${wrong(differs(answer, gives, types.result))}`;
    return `function check${index}(): boolean { ${body} return true; }\nconst checked${index}: boolean = check${index}();\n`;
}

// Why the compiler does not evaluate a call. Every call that it leaves out is of one of these cases or files. An entry says that at
// least one call of the case or file needs the reason. The other calls there run and are compared.
const left = [
    ["It counts with an `Atomic`, which is only at run time.", [
        "ownership/known-arms:finish-one-arm-and-release-the-other",
        "failure/released-handlers:the-nonfailing-hook-leaves-the-ticket-for-its-owner",
        "ownership/finish-edges:a-finally-return-releases-the-pending-result",
        "generics/cleanup-methods:release-only-a-completed-initializer",
        "failure/failed-releases:replace-and-release-the-function-supplied-by-the-caller",
        "failure/failed-releases:close-the-captured-owner-before-the-lent-value",
        "ownership/reinstall:self-move-and-replacement-release-in-order",
        "ownership/scope-ends:end-the-later-loan-before-releasing-the-earlier-one",
        "ownership/scope-ends:a-return-on-another-path-does-not-end-the-loan",
        "ownership/short-circuit:a-skipped-arm-does-not-consume-the-token",
        "ownership/short-circuit:either-move-precedes-the-next-owner",
        "ownership/terminal-ownership:close-the-nested-transaction-on-both-exits",
        "failure/cleanup:record-each-path-in-the-hook",
        "closures/callback-storage-substitutions:pass-a-counter-through-both-callbacks",
        "concurrency/traversal:observe-each-part-of-the-library",
        "concurrency/atomic-domains:atomics-through-parameters",
        "concurrency/atomic-domains:constructed-atomic-values",
        "concurrency/resource-grants:drop-loop-rechecks-flag",
        "concurrency/storage-operands:payload-preserves-width",
        "concurrency/thread-releases:release-hooks-in-a-transferable-method",
        "failure/taken-inputs:two-owners-before-the-failure",
        "closures/arrow-inputs:released-in-order",
        "closures/arrow-inputs:released-with-an-error",
        "constants/cleanup-requests",
        "failure/waiting:finalizer-gives-owner-away-1",
        "failure/waiting:finalizer-gives-owner-away-2",
        "failure/waiting:waiting-result-inner-leaves-1",
        "failure/waiting:waiting-result-inner-leaves-2",
        "failure/waiting:waiting-result-inner-leaves-5",
        "failure/waiting:waiting-result-inner-leaves-7",
        "generics/instances:a-member-with-the-type-parameter-is-released",
        "generics/instances:value-with-a-release",
        "generics/numeric-failures:a-division-by-zero",
        "generics/numeric-failures:a-conversion-out-of-range",
        "generics/literal-arguments:an-element-that-throws",
        "lists/parts:a-default-before-a-missing-position",
        "lists/insert:the-value-is-released-if-it-fails",
        "lists/spread:a-part-that-fails-releases-the-others",
        "lists/spread:released-once",
        "lists/parts:a-later-value-fails",
        "lists/parts:a-new-array-that-is-long-enough",
        "lists/parts:the-release-of-what-is-left",
        "lists/release:each-operation-that-removes",
        "lists/release:the-last-one-comes-first",
        "records/spread:a-later-value-throws",
        "records/spread:the-replaced-fields-are-released-at-the-end-of-the-statement",
        "loops/do:releases",
        "loops/indexed:the-order-of-the-calls",
        "loops/labels:locals",
        "loops/labels:sequence",
        "loops/parts:the-order-of-release-of-new-items",
        "maps/release:the-order",
        "ownership/filled-places:releases",
        "ownership/lent-values",
        "records/inputs:the-order-of-release",
        "records/parts:a-default-that-fails-releases-everything",
        "records/parts:the-order-of-release-of-names",
        "ownership/conditions",
        "ownership/early-exits",
        "ownership/known-arms",
        "ownership/scope-ends:three-fields-count-in-two-orders",
        "ownership/scope-ends:two-fields-count-in-both-orders",
        "ownership/replace:replacement-defers-release-to-the-result",
        "ownership/replaced-values:the-old-value-ends-with-its-name",
        "ownership/replaced-values:the-old-value-ends-at-once-if-nobody-takes-it",
        "records/places:the-old-value-ends",
        "loans/kept-inputs:shared-owner-moved-into-callback",
    ]],
    ["The operation needs a mutex at run time.", [
        "loans/held-inputs:guard-computed-read-output",
        "closures/retention:read-the-view-through-the-guard",
        "concurrency/guarded-values",
        "concurrency/owners-and-guards",
        "closures/callback-storage-substitutions:pass-a-mutex-through-both-callbacks",
        "closures/callback-views:pass-a-locked-view-through-both-callbacks",
        "concurrency/guards:guard-released-on-return",
        "concurrency/guards:narrow-a-locked-payload",
        "concurrency/storage-operands:read-and-change-guarded-calls",
        "concurrency/transfer-bounds:share-a-guard-and-an-atomic",
    ]],
    ["A Shared handle is created only at run time.", [
        "ownership/open-ownership:release-instance-decides-fail-observable",
        "failure/releases:clear-a-recursive-node-and-its-part-in-both-orders",
        "generics/endless-types:finite-recursive-type-fixed-argument-observable",
        "unions/copy-on-membership",
        "concurrency/weak-after-release",
        "closures/callback-storage-substitutions:pass-a-shared-owner-through-both-callbacks",
        "closures/callback-storage-substitutions:pass-a-weak-handle-through-both-callbacks",
        "closures/callback-storage-substitutions:pass-a-nullable-owner-through-both-callbacks",
        "closures/callback-storage-substitutions:pass-a-pair-of-owners-through-both-callbacks",
        "closures/callback-storage-substitutions:pass-a-boxed-owner-through-both-callbacks",
        "closures/callback-views:pass-a-shared-view-through-both-callbacks",
        "closures/callback-views:pass-a-weak-view-through-both-callbacks",
        "concurrency/guards:upgrade-from-shared-storage",
        "concurrency/locks:weak-after-last-owner",
        "concurrency/threads:read-and-copy-the-same-shared-owner",
        "ownership/recursive-holders:through-a-list-and-a-map",
        "ownership/recursive-holders:through-a-lock",
        "ownership/recursive-holders:two-types-and-a-weak-handle",
    ]],
    ["A generator runs only at run time.", [
        "loops/sequences:a-conditional-sequence",
        "loops/sequences:yield-star-passes-all-recursive-items",
        "concurrency/close-at-yield:generator-consumes-input-and-releases-on-close-paths",
        "concurrency/close-at-yield:closed-guard-precedes-yield-and-reacquires",
        "concurrency/close-at-yield:generator-close-unwinds-entered-scopes-in-order",
        "closures/callback-storage-substitutions:pass-a-sequence-through-both-callbacks",
        "closures/callback-views:pass-a-sequence-of-views-through-both-callbacks",
        "concurrency/threads:sequence-starts-on-demand",
        "concurrency/waiting-sequences:yield-at-the-width-of-the-item",
        "concurrency/async-generator-items:a-plain-sequence-can-hold-it",
        "concurrency/closure-frames:between-items",
        "classes/several-methods:sequence",
        "loops/parts:a-generator-and-a-rest",
        "loops/parts:a-generator-gives-new-values",
        "records/inputs:a-generator",
        "loans/kept-inputs:sequence-independent",
        "concurrency/waiting-loops",
    ]],
    ["An external operation runs only on the target.", [
        "functions/remaining-declared:empty-explicit-and-spread-rest-inputs",
        "unions/owners-in-another-union",
        "interfaces/selected-slot:supplier-drop",
        "interfaces/through-values:interface-cleanup-hook-once",
        "ownership/when-leaving",
        "loans/caller-storage:short-circuit-coalesce-assignment",
        "loans/caller-storage:callback-precedes-args-capture",
        "arrays/element-lifetimes:list-part-copy-move",
        "arrays/element-lifetimes:pop-release-once",
        "closures/callback-retention:nonretaining-foreign-forward-control",
        "modules/ambient-packages:call-ambient-size",
        "modules/applied-externals:apply-at-a-number-and-text",
        "modules/applied-externals:invoke-the-function-given-for-T",
        "modules/described-inputs:an-error-instead-of-returning",
        "modules/described-inputs:two-declared-modes",
        "modules/descriptions:call-an-imported-function-value",
        "modules/external-crossings:the-returned-view-reads-its-original",
        "modules/external-crossings:a-wrapper-for-two-different-types",
        "modules/external-crossings:plain-values-of-two-types",
        "modules/given-functions:map-a-slice-with-an-owned-capture",
        "modules/given-functions:two-successive-calls-update-one-place",
        "modules/callback-inputs:call-each-function-in-the-list",
        "modules/callback-inputs:the-returned-class-has-a-callable-field",
        "modules/callback-inputs:use-a-method-and-lend-the-interface-to-a-native-operation",
        "modules/given-results:pass-a-callback-to-the-result",
        "modules/callback-positions:call-both-levels-of-the-result",
        "modules/callback-positions:two-arms-collapse-to-one-call",
        "modules/callback-positions:two-aliases-of-the-same-callback",
        "modules/given-results:the-class-field-is-outside-the-numbered-places",
        "modules/handle-results:instantiate-a-handle-method",
        "modules/handle-loans:handle-passes-back-a-plain-class",
        "modules/left-out-functions:call-the-included-function",
        "modules/left-out-functions:call-the-single-input-candidate",
        "modules/left-out-functions:name-and-call-both-overloads",
        "modules/left-out-members:an-omitted-overload-excludes-text",
        "modules/left-out-members:the-right-operand-is-an-object",
        "modules/libraries:run-the-export-with-a-body",
        "modules/library-class-heads:a-value-has-the-stated-fields",
        "modules/library-class-heads:read-the-made-owner",
        "modules/library-classes:read-both-methods",
        "modules/library-classes:acknowledge-both-required-operations",
        "modules/handle-conditions:one-handle-and-another",
        "modules/handle-conditions:sendable-handles-keep-their-methods",
        "modules/library-interfaces:sendable-container-with-a-sendable-argument",
        "modules/library-interfaces:dispatch-to-the-empty-iterator",
        "modules/library-owners:push-a-number-and-read-the-count",
        "modules/library-owners:finish-an-owner-after-using-it",
        "modules/library-arguments:plain-number-argument-starts-empty",
        "modules/returned-functions:delayed-call-through-the-returned-function",
        "code/requests:quoted-call-to-an-already-requested-member",
        "unknown/libraries:write-and-read-a-text-through-unknown",
        "unknown/libraries:a-shareable-handle-remains-an-object",
        "concurrency/external-finish:finish-records-the-changed-field",
        "concurrency/foreign-boundaries:select-the-acknowledged-overload",
        "concurrency/foreign-boundaries:call-after-the-creator-returns",
        "concurrency/foreign-boundaries:count-one-failing-close",
        "concurrency/foreign-boundaries:constructor-sees-the-instance-argument",
        "concurrency/thread-releases:a-borrowed-callback-and-its-release",
    ]],
    ["A task runs only at run time.", [
        "ownership/open-ownership:release-an-unobserved-task-of-a-plain-value",
        "failure/released-handlers:a-release-enters-a-handler-that-throws-again",
        "failure/released-handlers:a-drop-may-catch-the-release-failure",
        "failure/releases:failing-release-reaches-handler",
        "failure/releases:handler-sees-value-at-exit",
        "failure/releases:field-stored-despite-release-failure",
        "failure/releases:slice-borrow-does-not-release",
        "loops/lending:read-a-lent-element-after-a-real-wait",
        "failure/numeric-origins",
        "concurrency/close-at-yield:suspended-parent-cancellation-and-delivery",
        "concurrency/close-at-yield:borrowed-prefix-movable-state-and-task-failures",
        "concurrency/close-at-yield:moved-closure-carries-state-until-delivery-or-cancel",
        "concurrency/close-at-yield:awaited-failure-unwinds-current-and-enclosing-scopes-once",
        "concurrency/wait-and-close",
        "concurrency/sequence-results",
        "syntax/statement-operands:await-a-value-from-a-generator",
        "functions/arguments-on-entry",
        "arrays/element-lifetimes:elements-release-failures",
        "closures/callback-storage-substitutions:pass-a-task-through-both-callbacks",
        "closures/callback-views:pass-a-task-of-a-view-through-both-callbacks",
        "concurrency/waiting-loans:use-a-borrowed-input-in-the-prefix",
        "concurrency/waiting-loans:end-a-loan-before-either-continuation",
        "concurrency/waiting-loans:closing-the-generator-finishes-synchronously",
        "concurrency/waiting-sequences:failure-when-ending-a-suspended-task",
        "concurrency/waiting-sequences:replace-stored-owner-after-a-wait",
        "concurrency/waiting-sequences:generic-sequence-owns-its-item",
        "concurrency/waiting:await-void-and-number",
        "concurrency/waiting:owned-text-after-the-wait",
        "concurrency/waiting:task-and-sequence-returned-by-methods",
        "concurrency/advice:text-input",
        "concurrency/async-arrows:it-is-read-before",
        "concurrency/async-arrows:it-waits-in-an-ordinary-function",
        "concurrency/async-arrows:they-run-at-the-same-time",
        "concurrency/async-generator-items:a-task-of-an-interface-value",
        "concurrency/async-generator-items:break-closes-once",
        "concurrency/async-generators:a-loan-of-the-item-stays-in-the-round",
        "concurrency/async-generators:every-form",
        "concurrency/async-generators:forward-both-sequences",
        "concurrency/async-generators:move-of-a-name",
        "concurrency/async-methods:an-ordinary-method-passes-a-task-on",
        "concurrency/async-methods:an-owned-receiver-stays",
        "concurrency/locks:lock-in-async-prefix",
        "concurrency/one-thread:a-function-without-a-loan",
        "concurrency/one-thread:the-result-of-a-task",
        "concurrency/own-inputs:number-and-text",
        "concurrency/results-without-values:async-function-of-an-empty-class-gives-an-error",
        "concurrency/suspension:loan-ends-before-wait",
        "concurrency/suspension:temporary-waits-1",
        "closures/function-ends:changed",
        "closures/function-ends:choice",
        "closures/function-ends:constant",
        "closures/function-ends:field",
        "closures/function-ends:input",
        "closures/function-ends:known",
        "closures/function-ends:list",
        "closures/function-ends:nested",
        "closures/function-ends:owned",
        "closures/function-ends:replaced",
        "closures/function-ends:three",
        "concurrency/closure-frames:a-function-field",
        "concurrency/closure-frames:automatic-in-a-loop",
        "concurrency/closure-frames:between-async-items",
        "concurrency/closure-frames:given-to-the-next-call",
        "concurrency/closure-frames:wait-each-round",
        "concurrency/closure-frames:wait-of-a-task",
        "concurrency/threads:function-across-await-1",
        "loans/constant-choices:task-outlives-the-call",
        "loans/constant-choices:text-after-a-wait",
        "unions/value-cases:in-an-async-function",
        "failure/open-releases",
        "failure/replaced-values:the-first-value-of-a-local",
        "failure/replaced-values:the-old-value-has-its-error-caught",
        "failure/results-and-suspensions",
        "failure/failed-releases",
        "failure/release-after-a-finalizer",
        "failure/suspended-results",
        "failure/released-handlers",
        "failure/returned-before-handler",
        "failure/several-lost-results",
        "generics/cleanup-methods:an-error-of-a-release",
        "lists/release:the-others-are-released-after-an-error",
        "ownership/known-arms:an-arm-whose-error-is-caught",
        "ownership/known-arms:a-lost-result-that-is-null",
        "failure/releases-in-hooks",
        "failure/releases-in-tasks",
        "records/instance-members:a-protected-region-in-a-handler-that-only-an-instance-reaches",
        "records/instance-members:an-error-of-a-release-that-only-an-instance-knows",
        "loans/kept-inputs:across-wait-independent",
        "loans/kept-inputs:stored-before-wait-independent",
    ]],
    ["A pattern is matched only at run time.", ["patterns/literals", "patterns/members", "patterns/results", "patterns/splits-and-groups"]],
    ["`code` makes a function only for the program.", [
        "generics/constructor-bounds:in-a-text",
        "ast/json",
        "ast/json-classes",
        "ast/xml",
        "ast/sql",
        "code/texts:an-expression",
        "code/texts:a-block-with-an-error",
        "code/texts:no-value",
        "code/texts:an-owned-input",
        "code/texts:a-borrowed-result",
        "code/texts:a-value-to-finish-goes-through",
        "code/texts:a-value-that-is-not-called",
        "code/texts:a-record",
        "code/texts:types-without-a-name",
        "code/texts:a-text-that-needs-further-texts",
        "code/texts:a-constant-as-a-size-and-a-constant-in-the-text",
        "code/texts:a-request-in-the-argument",
        "code/texts:a-made-function-in-a-condition",
        "code/texts:the-type-parameters-of-the-class-and-the-method",
        "code/texts:a-method-of-a-bound",
        "code/texts:a-parameter-and-a-name-of-the-list",
        "code/requests",
        "code/later-values",
        "code/bounds",
        "code/effects",
        "code/quotes:a-text-from-an-arrow",
        "code/rounds",
        "code/closed-inputs",
        "code/text-positions:a-real-transaction-is-closed",
        "code/text-values:an-ordinary-helper-hides-the-intrinsic",
        "code/reached:skip-in-a-builder",
        "constants/evaluated-applications:for-a-text-with-a-right-width",
    ]],
    ["The constant for the call stands in the root, which passes the function on and has no name for it.", ["modules/all-names:the-root-has-only-stars", "modules/all-names:the-same-names", "modules/modules:a-forwarded-main-keeps-its-body"]],
    ["An `Unknown` is made only at run time.", [
        "arrays/element-lifetimes:map-missing-entry","unknown/values"]],
    ["The power of a float comes from the platform.", ["numbers/power:types", "numbers/power:float"]],
];

// The findings of a program with the case and a constant for each of its calls.
function evaluated(content, by = current) {
    const project = projectOf(content), [instance, module] = project.roots[0];
    const root = project.modules.find(row => row.instance === instance && row.module === module);
    const texts = [root.text, ...project.modules.filter(row => row !== root && row.text !== null).map(row => row.text)];
    const checks = content.calls.map((row, index) => check(declared(texts, row.call), row, index));
    const text = root.text + "\n" + checks.join("");
    const bytes = Buffer.from(text);
    const extended = { ...root, text, bytes, said: root.said === root.text ? text : root.said };
    const outcome = by.check({ ...project, modules: project.modules.map(row => row === root ? extended : row) });
    if (outcome.accepted === undefined && outcome.refused === undefined) throw new Error(JSON.stringify(outcome));
    return (outcome.refused ?? []).map(({ code, start, end }) => ({ code, at: bytes.toString().slice(start, end) }));
}

test("a call is read from the declaration, and an error without a text is still an error", () => {
    const source = "// function run(\nexport function run(): int32 { return 1; }\nexport function stop(): void { throw new Error(\"\"); }";
    const of = (...calls) => evaluated({ source, library: true, calls }).map(({ code, at }) => code + " " + at);
    assert.deepEqual(of({ call: "run", gives: 1 }, { call: "stop", throws: "" }), []);
    assert.deepEqual(of({ call: "run", throws: "" }, { call: "run", gives: 2 }), ["CONST04 checked0", "CONST04 checked1"]);
    assert.throws(() => of({ call: "missing", gives: 1 }), /no function missing/);
});

test("the interpreter checks fixed array lengths, also behind another dimension", () => {
    const source = "export function run(): (int32[2])[1] { return [[3, 5]]; }";
    const compare = gives => evaluated({ library: true, source, calls: [{ call: "run", gives }] });
    assert.deepEqual(compare([[3, 5]]), []);
    for (const wrong of [[], [[3]], [[3, 4]]]) assert.deepEqual(compare(wrong), [{ code: "CONST04", at: "checked0" }]);
});

test("every call of a case has the same result in the compiler, or a reason why it is left out", async () => {
    const reasons = new Set(left.flatMap(([, names]) => names)), used = new Set(), wrong = [];
    let count = 0;
    for (const { name, content } of await readCases()) {
        if (content.calls === undefined) continue;
        const reason = [name, name.split(":")[0]].find(row => reasons.has(row));
        let findings;
        try { findings = evaluated(content); } catch (error) { wrong.push(name + " " + error.message); continue; }
        count += content.calls.length;
        for (const { code, at } of findings) {
            // The result of an `async` function is a task and no number.
            // A root that only passes a function on has no name for it.
            const late = code === "BIND04" || ((code === "CONST03" || code === "CODE03") && /^checked\d+$/.test(at)) || (code === "BODY03" && /^answer\d+$/.test(at));
            if (late && reason !== undefined) {
                used.add(reason);
                count -= 1;
            } else wrong.push(`${name} ${code} at ${at}`);
        }
    }
    assert.deepEqual(wrong, []);
    assert.deepEqual([...reasons].filter(name => !used.has(name)), [], "entries without a call that is left out");
    assert.ok(count > 1400, count + " calls");
});

test("a call with a text beyond ASCII has the same result in a compiler with texts in UTF-8", async () => {
    const other = compiler((await inBytes()).api, null), wrong = [];
    let count = 0;
    for (const { name, content } of await readCases()) {
        if (content.calls === undefined || !/[^\0-\x7f]/.test(JSON.stringify([content.source ?? content.modules, content.calls]))) continue;
        count += content.calls.length;
        const [expected, found] = [current, other].map(by => JSON.stringify(evaluated(content, by)));
        if (found !== expected) wrong.push(`${name} ${found} and not ${expected}`);
    }
    assert.deepEqual(wrong, []);
    assert.ok(count > 100, count + " calls");
});

// Numbers that repeat from run to run.
function* bits(seed) {
    let state = seed;
    while (true) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const high = state;
        state = (Math.imul(state ^ (state >>> 15), 1664525) + 1013904223) >>> 0;
        yield [high, state];
    }
}

const view = new DataView(new ArrayBuffer(8));
function double([high, low]) { view.setUint32(0, high); view.setUint32(4, low); return view.getFloat64(0); }
function single([high]) { view.setUint32(0, high); return view.getFloat32(0); }

test("the text that the tests expect of a number is that of JavaScript", () => {
    const random = bits(7), wrong = [];
    const check = value => { if (Number.isFinite(value) && shortestText("double", value) !== (Object.is(value, -0) ? "-0" : String(value))) wrong.push(String(value)); };
    for (const value of halves("double", 40)) check(value);
    for (let bit = 0n; bit < 64n; bit += 1n) for (const by of [-1n, 0n, 1n]) check(numberOf("double", (1n << bit) + by));
    for (let i = 0; i < 20000; i += 1) check(double(random.next().value));
    // Two texts with equally many digits, and the even one is the text.
    for (const [value, text] of [[2097152.25, "2097152.2"], [2097152.75, "2097152.8"]]) assert.equal(shortestText("single", value), text);
    assert.equal(numberOf("single", bitsOf("single", 0.5)), 0.5);
    assert.deepEqual(wrong, []);
});

test("a number as text has the digits of JavaScript, and is read back as the same number", () => {
    const random = bits(20261223), rows = [];
    const add = (type, value, text) => {
        if (Number.isFinite(value)) rows.push(`    if (shown${type}("${text}") !== "${text}") throw new Error("${text}");`);
    };
    for (const value of [1, 10, 1e21, 1e20, 1e-6, 1e-7, 5e-324, 2 ** 1023, 2 ** -1022, 2 ** 53, 2 ** 89, 9007199254740993, 4.35, 0.3]) add("Double", value, String(value));
    // The limits of the types, the powers of two, where the next number is nearer on one side, and the middle between two texts.
    const singles = [...halves("single", 12), 1e-45, 2 ** -126, 3.4028234663852886e38], doubles = [...halves("double", 12)];
    for (let power = -149; power < 128; power += 5) singles.push(2 ** power);
    for (let power = -1074; power < 1024; power += 31) doubles.push(2 ** power);
    for (const value of singles) add("Single", value, shortestText("single", value));
    for (const value of doubles) add("Double", value, String(value));
    for (let i = 0; i < 2000; i += 1) {
        const pair = random.next().value, wide = double(pair), narrow = single(pair);
        add("Double", wide, String(wide));
        add("Double", pair[0] / 1000, String(pair[0] / 1000));
        add("Single", narrow, Number.isFinite(narrow) ? shortestText("single", narrow) : "");
    }
    assert.ok(singles.length > 150 && doubles.length > 150);
    const parts = [];
    for (let i = 0; i < rows.length; i += 100) {
        parts.push(`function check${i}(): boolean {\n${rows.slice(i, i + 100).join("\n")}\n    return true;\n}\nconst checked${i}: boolean = check${i}();`);
    }
    const text = `function shownDouble(text: string): string { const value = float64.parse(text); return value === null ? "none" : \`\${value}\`; }
function shownSingle(text: string): string { const value = float32.parse(text); return value === null ? "none" : \`\${value}\`; }
${parts.join("\n")}
export function run(): void {}`;
    const outcome = current.check(projectOf({ source: text, library: true }));
    assert.deepEqual(outcome, { accepted: ["run"] });
});
