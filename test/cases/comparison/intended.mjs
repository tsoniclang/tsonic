// Cases for which 0.2.0 gives another outcome on purpose: the name and the reason.
// If 0.2.0 stops with an internal error, the entry is `{ error, reason }` with the text of the error.
const breaks = "0.2.0 joins the value of a return with the next line. The language refuses it since the change after 0.2.0.";
const escapes = "0.2.0 accepts an unknown escape in a text. The language refuses it since the change after 0.2.0.";

const brace = "0.2.0 reports FIELD01 and FINISH02 for the whole block. The place is the closing brace (high-level design, section 11).";
const refused = "A refused readonly store leaves a field uninitialized on some paths. FIELD01 points at the closing brace, as in section 11 of the high-level design.";
const first = "0.2.0 reports generic and ordinary functions together. Generic definitions are proved first (high-level design, section 11).";
const types = "0.2.0 also reports ownership in a function with a type error (high-level design, section 11).";
const depth = "0.2.0 has no ceiling for written nesting. The ceiling is 128 (high-level design, section 11).";
const header = "0.2.0 also reports the hole at the break. The owner ends once, after the loop (high-level design, section 11).";
const second = "0.2.0 reports only the conflict on x. The choice is made at run time, so both bases need protection. The unknown index on y can overlap y[0] (high-level design, section 11).";
const hooks = "0.2.0 does not see that a hook at the end of a scope or an expression reads a loan (high-level design, section 11).";
const backing = "0.2.0 relates the borrow on one arm. The related place is the declaration of the storage (high-level design, section 11).";
const edges = "0.2.0 reports one owner for an edge of failure. Each owner is reported (high-level design, section 11).";
const destination = "0.2.0 does not report the access that conflicts with the held destination (high-level design, section 11).";
const exact = "0.2.0 takes each arithmetic operation as one that can fail (high-level design, section 11).";
const kept = "0.2.0 forgets what a finalizer changed (high-level design, section 11).";
const dead = "0.2.0 checks paths in code that no path reaches (high-level design, section 11).";
const names = "0.2.0 relates the whole declaration or the use in the arrow. The related place is the name or the field that has no value (low-level design 06, section 10).";
const overwritten = "0.2.0 relates the write itself. The related place is the declaration of the destination (high-level design, section 11).";
const member = "0.2.0 relates the whole method or constructor. The related place is the field that has to be finished (high-level design, section 11).";
const given = "0.2.0 names the receiver. The place is the value or the arrow that the method hands on (high-level design, section 11).";
const passage = "0.2.0 names the local. The place is the whole use that needs the loan (high-level design, section 11).";
const broken = "0.2.0 also reports the name whose value was refused (high-level design, section 11).";
const each = "0.2.0 reports only the first type argument that relies on a method (high-level design, section 11).";
const closed = "0.2.0 asks the generic method. A closed type is answered by its own methods (high-level design, section 11).";
const reached = "0.2.0 also checks a body that mentions a refused declaration. It waits until that is corrected (high-level design, section 11).";
const once = "0.2.0 reports what follows from a refused expression. It has one finding (high-level design, section 11).";
const value = "0.2.0 does not check the value if the place may not be written (high-level design, section 11).";
const applied = "0.2.0 refuses the generic body for every type. Only an application with an origin is refused (high-level design, section 11).";
const parameter = "0.2.0 relates the name of a parameter of an arrow. It is the whole parameter (low-level design 06, section 10).";
const language = "0.2.0 has the names of the language only by import, and passes them on as names of a module (low-level design 13, section 6).";
const namespaces = "0.2.0 does not know `import * as` and imports without `.js` (low-level design 13).";
const texts = "0.2.0 has no operations of a text (low-level design 18, section 1).";
const places = "a loan from a call can refer to any place of its type in the object. 0.2.0 refused each write of a loan there. Now the "
    + "object keeps it, and the finding is where the object leaves. In an object that stays, the finding names the local";
const replaced = "a hook can replace a part of its object also through a method that lends the part";
const copied = "0.2.0 also refuses to drop a value of a type parameter that can be copied (low-level design 05, section 5).";
const united = "0.2.0 finds no type argument in a member of a union (low-level design 05, section 3).";
const waits = "0.2.0 asks for Sendable at a suspension. A task stays on its thread (low-level design 09, section 6).";
const keeps = "0.2.0 refuses the input because it is not sendable. The input is kept, and its loan is the reason (low-level design 09, section 9).";
const releases = "0.2.0 does not see that a release can fail inside of a `try` (low-level design 08, section 3).";
const copyable = "0.2.0 asks for the end of a value that can be copied. It never has to be finished (high-level design, section 11).";
const unreached = "0.2.0 also computes the requests of a cleanup method that no value reaches. Only a request that is reached needs its value (low-level design 05, section 8).";
const uncounted = "0.2.0 counts a function that nothing uses. The program does not pay for it (low-level design 05, section 8).";
const waited = "`run` gives a task, and the comparison does not wait for a task of 0.2.0.";
const failing = "0.2.0 does not follow the error of a release (high-level design, section 11).";
const lost = "0.2.0 loses the result of a return whose release fails, or releases it too late (high-level design, section 11).";
const decided = "0.2.0 refuses the definition for what only some types do. The instance decides (high-level design, section 11).";
const tested = "0.2.0 forgets at an assignment what a test says about the old value (high-level design, section 11).";
const constructed = "0.2.0 does not find that the result fits the type constructor of the interface (high-level design, section 11).";
const tasks = "0.2.0 has no `main` that gives a task (low-level design 15).";
const result = "0.2.0 has no `main` that gives a task, and names only the kind of the result in ENTRY02 (low-level design 15).";
const rounds = "0.2.0 does not look at the body of an arrow for a type parameter. The arrows of a call are checked in rounds, before the numbers get their default types (low-level design 20, section 9).";
const absent = "0.2.0 does not name a missing member. FIELD04 has its name and the type of the value (high-level design, section 11).";
const generic = applied + " And 0.2.0 does not look at the body of an arrow for a type parameter (low-level design 20, section 9).";
const points = "0.2.0 has no token `...` and reports its first point (high-level design, section 11).";
const heads = "0.2.0 also reports what follows a broken name in the head of a function (high-level design, section 11).";
const shorter = "0.2.0 asks an arrow for every input of its place. The last ones can be left out (low-level design 05, section 3).";
const whole = "0.2.0 reports the expression after `=>`. An arrow without a block ends with the whole arrow (low-level design 05, section 3).";
const nested = "0.2.0 ends such classes with the work. The number of instances has a ceiling of its own (high-level design, section 11).";
const contextual = "closures/calls/contextual-calls:";
const waiting = "concurrency/waiting/suspend:";
const guards = "concurrency/guards/lifetime:";
const threads = "concurrency/threads/transfer:";
const waitingLoans = "concurrency/waiting/loans:";
const waitingSequences = "concurrency/waiting/sequences:";
const locks = "concurrency/guards/locks:";
const operands = "concurrency/guards/storage-operands:";
const bounds = "concurrency/threads/bounds:";
const grouped = "0.2.0 includes the parentheses around an operand (high-level design, section 11).";
const awaited = "0.2.0 reports ACCESS03. The loan for change waits until the call or the write, so what comes before can read the place (high-level design, section 11).";
const chosen = "0.2.0 asks for the origin. A number, a truth value or a text that is only read does not count beside another input (high-level design, section 11).";
const absence = "0.2.0 reports LOAN01. A written `null` can be lent for reading (high-level design, section 11).";
const stored = "0.2.0 refuses the store. The function is accepted, and a caller has to give a function that holds no loan (high-level design, section 11).";
const reason = "0.2.0 relates the call. The related place is the first reason in the source, here the input that is released (high-level design, section 11).";
const unasked = "0.2.0 also refuses the local whose request failed. That request has the finding (part 7, \"Values before bodies\").";
const cleanup = "0.2.0 reports the constant. The cleanup method that lets the error out is DROP03 (high-level design, section 11).";
const retention = "closures/callbacks/persistent:";
const captures = "closures/captures/variables:";
const lifetimes = "closures/captures/lifetimes:";
const choices = "ownership/transfers/choices:";
const arms = "0.2.0 loses the value of a releasable arm that is moved out of a union (high-level design, section 11).";
const part = "0.2.0 reports LOAN01 for a binding. It is ACCESS02 at the value, as for an argument (high-level design, section 11).";
const lent = "0.2.0 accepts a closure that is lent for change but has no output for it (JS_OPERATION).";
const fields = "classes/fields:constructor-completion-read-authority-visibility-";
const branches = "functions/control/branches:constructor-field-order-read-permission-";
const idle = "ownership/places/idle-owners:";
const known = "ownership/control/known-arms:";
const terminal = "ownership/finish/terminal-ownership:";

const numbered = (name, count, reason) => Array.from({ length: count }, (_, i) => [name + "-" + (i + 1), reason]);

const instance = "0.2.0 checks a statement that no control reaches with the closed types. An instance contains only what can run (low-level design 05, what an instance takes from its template).";
const requested = "0.2.0 reports each read of a moved value in the lowered body. A request names the first constant that is gone, and its operand is not lowered (low-level design 05, section 3).";
const running = "0.2.0 looks for the move first. A value of running code cannot be read by a request, whether it was moved or not (low-level design 07).";
const wider = "0.2.0 lets a request read only locals of a scalar type. It can read every constant local whose initializer is closed (low-level design 07, section 12).";
const uncaptured = "0.2.0 captures what only the operand of a request reads. The compiler has run it, so the closure needs nothing for it (low-level design 06, section 5).";
const members = "0.2.0 does not read a constant local that a test has narrowed. Its initializer decides which member it is (low-level design 07, section 12).";
const initialized = "0.2.0 relates the call and the name. The related place is the initializer that is known only when the program runs (low-level design 07, section 12).";
const endless = "0.2.0 has no rule for a type that needs itself with a larger type argument (source to signatures, section 10)";

const copying = "0.2.0 lends such an input. One that is copied implicitly is copied if its place changes meanwhile (low-level design 03, \"Copies for inputs\").";
const arrows = "0.2.0 lends or moves the capture. An arrow with move copies what is copied implicitly (low-level design 06, section 5).";
const claimed = "0.2.0 does not look at claims for the types of a call (low-level design 05, \"Types from claims\").";
const bound = "0.2.0 relates the parameter that gets the type constructor. The related place is the bound that asks for more (generics, \"Bounds for the arguments of a type constructor\").";
const several = "0.2.0 has one constructor for a class, so it asks for the loan at another place (generics, \"Several constructors\").";
export const intended = new Map([
    ...["class-that-nobody-uses", "class-in-use", "class-in-a-function-type", "two-classes", "interface", "interface-in-use", "member-of-a-union-beside-the-parameter", "union-below-an-array"]
        .map(name => ["generics/instances/endless-types:" + name, endless]),
    ["failure/releases/open-releases:result-that-is-never", instance],
    ["records/instances/creation:a-shift-behind-a-type-that-is-not-there", instance],
    ["constants/requests/comptime:immutable-statically-known-input-not-4", "A flow query used to change the related site. Both forms name the runtime input (high-level design, section 11)."],
    ["unions/union:part-of-union-lent-for-change-2", part],
    ...numbered("functions/control/return-expressions:split-return-rejected-at-expression", 19, breaks),
    ...numbered("syntax/source-surfaces:unknown-escapes-have-exact-source", 3, escapes),
    ...[fields + "2", fields + "4", branches + "4", branches + "7", "functions/control/loops:zero-iterations-continue-step-constructor-10",
        terminal + "mandatory-owner-cannot-be-abandoned"].map(name => [name, brace]),
    ...[fields + "5", fields + "7", fields + "12", "generics/bounds/capabilities:opt-authorizes-real-value-copy-2",
        "generics/bounds/capabilities:opt-authorizes-real-value-copy-3"].map(name => [name, types]),
    ...["classes/fields:schema-recursion-distinct-from-deep-12", "functions/control/branches:deep-chain-selections-uses-source",
        "functions/arguments/calls:nested-calls-use-explicit-stacks-1", "functions/control/return-expressions:bounded-descent-source-order-union-1",
        "generics/arguments/aliases:deeply-nested-applications-use-explicit", "generics/arguments/aliases:deep-shared-template-graphs-rebuild",
        "generics/arguments/annotation-types:right-nested-signatures-resolve-on", "generics/arguments/type-constructors:deep-constructor-application-shares-each",
        "modules/names/block-scopes:one-terminal-shared-by-deep", "modules/names/block-scopes:nested-scopes-see-contiguous-suffix",
        "modules/names/locals:deep-block-checking-uses-bounded-1", "numbers/expressions/arithmetic:all-count-work-cuts-stop-2",
        "syntax/groups:large-type-nesting-does-not", "limits/budgets:parentheses-of-a-type-129", "limits/budgets:blocks-129",
        "limits/budgets:parentheses-of-a-value-129"].map(name => [name, depth]),
    ["failure/handlers/constructors:readonly-field-stored-once-on-3", types],
    ...[branches + "6", "functions/control/loops:zero-iterations-continue-step-constructor-11",
        "failure/handlers/constructors:readonly-field-stored-once-on-6"].map(name => [name, refused]),
    ...["failure/releases/cleanup:hook-handles-every-error-body-4", "failure/handlers/paths:handler-counts-for-end-function-4"].map(name => [name, exact]),
    ...["failure/handlers/facts:finalizer-changes-holds-afterwards-5", "failure/handlers/facts:finalizer-changes-holds-afterwards-7"].map(name => [name, kept]),
    ...["failure/handlers/facts:code-no-path-reaches-says-1", "failure/handlers/constructors:readonly-field-stored-once-on-7"].map(name => [name, dead]),
    ["failure/handlers/paths:nothing-follows-operand-never-returns-9", "0.2.0 also reports the missing result behind an operand that never returns (high-level design, section 11)."],
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map(number => ["unions/moved-arms:moved-arm-keeps-its-value-" + number, arms]),
    ["closures/captures/lifetimes:closure-sees-variable-not-copy-3", copying],
    ["ownership/fields/loops:outer-for-initializer-field-owners-5", header],
    ...numbered("ownership/transfers/open-ownership:value-open-type-may-need", 3, brace),
    ...["arrays/build:only-length-decided-at-specialization-7", "generics/bounds/transfer-bounds:generic-requirements-cannot-gain-new-1"].map(name => [name,
        "An unfinished temporary points to the operation that filled it. 0.2.0 includes the statement terminator (high-level design, section 11)."]),
    ["arrays/build:choice-indexing-protects-possible-bases-4", second],
    ...["hook-reads-an-owner-that-ends-first", "replaced-loan-ends-first", "later-operand-meets-the-loan-of-a-temporary"]
        .map(name => ["ownership/finish/scope-ends:" + name, hooks]),
    ["ownership/finish/scope-ends:either-arm-of-a-choice-escapes", backing],
    ...["two-owners-on-one-edge", "a-hole-and-an-owner-on-one-edge"].map(name => ["ownership/finish/scope-ends:" + name, edges]),
    ["ownership/finish/scope-ends:value-moves-the-owner-of-the-destination", destination],
    ...["object-with-identity-keeps-depends-1", "object-with-identity-keeps-depends-2", "object-with-identity-keeps-depends-5",
        "object-with-identity-keeps-depends-8", "function-hands-demand-callers-1", "function-hands-demand-callers-2",
        "function-hands-demand-callers-3", "function-hands-demand-callers-4", "function-value-keeps-result-does-1"]
        .map(name => [retention + name, backing]),
    ...["closures/callbacks/retention:task-int8-callback-cannot-detach", "closures/callbacks/retention:sequence-int8-callback-cannot-detach",
        "loans/origins/location-contracts:shorter-lived-backing-cannot-replace", "loans/origins/location-contracts:shorter-lived-backing-cannot-replace-more"]
        .map(name => [name, backing]),
    ["closures/callbacks/retention:covering-only-one-field-owned",
        "0.2.0 reports one of two arguments that a call cannot keep, and relates the borrow (high-level design, section 11)."],
    [retention + "function-can-keep-view-only-1", "0.2.0 does not see that a function keeps an input it gets by read (high-level design, section 11)."],
    ...["captured-variable-has-value-when-1", "captured-variable-has-value-when-2", "captured-variable-has-value-when-3",
        "move-takes-every-used-variable-6", "move-takes-every-used-variable-7"].map(name => [captures + name, names]),
    [captures + "move-takes-every-used-variable-8", types],
    ["concurrency/guards/resource-grants:repeatedly-callable-capture-cannot-transfer",
        "0.2.0 names the body. A call changes the capture, and the type of the result does not say so (high-level design, section 11)."],
    ...["concurrency/guards/resource-grants:replacement-cannot-keep-guarded-storage", "closures/callbacks/persistent:mutex-keeps-content-1",
        "concurrency/inputs/boundaries:retained-access-cannot-come-from-5", guards + "storage-shared-nothing-finish-lends-3"]
        .map(name => [name, backing]),
    ...["closures/calls/changing-functions:choice-functions-changes-if-one-2"].map(name =>
        [name, "0.2.0 names the whole choice. The place is the arrow in it that changes a capture (low-level design 06, section 10)."]),
    ...["concurrency/inputs/authority:binding-cannot-borrow-authority-from-more-more-more", operands + "operands-members-library-types-10",
        operands + "operands-members-library-types-48", waitingLoans + "what-caller-lends-task-sequence-8", waiting + "operand-await-values-task-14",
        waitingSequences + "stores-around-suspension-5"].map(name => [name, broken]),
    ...[guards + "storage-shared-nothing-finish-lends-4", locks + "where-lock-may-taken-9", waiting + "owners-live-across-suspension-8",
        waiting + "owners-live-across-suspension-9"].map(name =>
        [name, "0.2.0 refuses the open value in the generic function. The place is the call that passes a loan (high-level design, section 11)."]),
    [locks + "where-lock-may-taken-2", "0.2.0 reports only the first of two lock calls (high-level design, section 11)."],
    [operands + "operands-members-library-types-3", "0.2.0 checks the move before the type of the operand (high-level design, section 11)."],
    [operands + "operands-members-library-types-5", grouped],
    ...[35, 36, 37, 38].map(number => [operands + "operands-members-library-types-" + number, brace]),
    [operands + "operands-members-library-types-50",
        "0.2.0 tries to move the payload out of the shared storage. The arrow takes the storage (high-level design, section 11)."],
    ...[operands + "operands-members-library-types-30", bounds + "methods-type-argument-relies-5", bounds + "methods-call-through-bound-8",
        bounds + "methods-call-through-bound-9", threads + "each-type-argument-use-own-1"].map(name => [name, each]),
    ...[locks + "names-library-program-8", bounds + "methods-call-through-bound-1", bounds + "methods-call-through-bound-2",
        bounds + "methods-call-through-bound-6"].map(name => [name, closed]),
    [waitingLoans + "what-caller-lends-task-sequence-2", "0.2.0 reports a generator once for a value that must be finished (high-level design, section 11)."],
    [waitingLoans + "loans-suspension-meets-2", types],
    [waitingLoans + "loans-suspension-meets-6", "0.2.0 names the await. The place is the assignment that needs the loan after it (high-level design, section 11)."],
    ...[2, 3, 6].map(number => [waitingLoans + "no-suspension-while-sequence-closed-" + number,
        "0.2.0 does not follow a finalizer that a break leaves while a sequence is closed (high-level design, section 11)."]),
    [waiting + "operand-await-values-task-22", "0.2.0 loses the result of a dropped task, also if it has to be finished (high-level design, section 11)."],
    ...[waiting + "owners-live-across-suspension-7", waitingSequences + "open-types-yielded-values-1"].map(name =>
        [name, "0.2.0 reports that the open type may not be sendable. That follows only when the value may live there (high-level design, section 11)."]),
    [waiting + "task-sequence-as-value-6", "0.2.0 accepts a yielded value that depends on the generator (high-level design, section 11)."],
    ...[1, 2, 3, 4, 5].map(number => [waitingSequences + "closing-task-sequence-can-fail-" + number,
        "0.2.0 does not follow the path on which closing a task or a function value fails (high-level design, section 11)."]),
    [waitingSequences + "closing-task-sequence-can-fail-11", exact],
    [waitingSequences + "stores-around-suspension-6", passage],
    [waitingSequences + "stores-around-suspension-2", "0.2.0 refuses an object made from a temporary also if its loan is not used (high-level design, section 11)."],
    ...["open-types-yielded-values-3", ...[1, 2, 3, 5, 8, 9].map(number => "yielded-value-checked-like-returned-" + number)].map(name =>
        [waitingSequences + name, "0.2.0 gives a yielded value its expected type only if it is an arrow (high-level design, section 11)."]),
    ...["view-remains-borrowed-through-owned", "scoped-callback-may-not-forward"].map(name => ["concurrency/waiting/suspension:" + name, passage]),
    ["concurrency/waiting/suspension:task-frame-cannot-retain-borrowed", broken],
    ["classes/constructed-slots:late-local-annotations-construction-resume-2", broken],
    ["classes/declared-operators:holds-its-target-7", brace],
    ...[3, 6, 9, 12, 15].map(number => ["classes/operator-slots:all-five-operators-support-writing-" + number, grouped]),
    ["classes/operator-slots:right-owned-row-product-keeps-2",
        "0.2.0 reports the first operand that no declared operator takes. Each one is reported, as in a call (high-level design, section 11)."],
    ["unions/conditional-flow:executed-whole-slot-grant-invalidates-6", types],
    ["concurrency/waiting/suspension:captured-borrowed-input-prevents-arrow",
        "0.2.0 reports the loan at the await and at the next use. The place is the use (high-level design, section 11)."],
    ["ownership/finish/terminal-ownership:mandatory-owner-cannot-be-captured", types],
    ["ownership/transfers/paths:preparing-same-owner-on-both", types],
    [lifetimes + "capture-whole-after-each-call-4", "0.2.0 names the whole body of the arrow. The place is the closing brace (high-level design, section 11)."],
    [lifetimes + "capture-whole-after-each-call-6", types],
    [lifetimes + "closure-without-move-cannot-take-2", "0.2.0 reports the hole at the end of the outer arrow. The place is the value that it cannot give (high-level design, section 11)."],
    ["closures/calls/changing-functions:current-value-local-decides-8", "0.2.0 relates the arrow. The related place is the local that held it (low-level design 06, section 10)."],
    ["closures/arrows/control:loop-rechecks-delayed-constant-demand-2", "0.2.0 also reports the name of an arrow that was refused (high-level design, section 11)."],
    ["closures/arrows/grants:read-exclusive-grants-on-arrow-2", "0.2.0 relates the name of a parameter of an arrow and the whole parameter of a function. It is the whole parameter in both (low-level design 06, section 10)."],
    ...["ownership/transfers/open-ownership:value-open-type-may-need-4", terminal + "mandatory-owner-cannot-be-overwritten",
        "classes/hook-declarations:finish-method-cannot-replace-receiver-2", "classes/hook-declarations:finish-method-cannot-replace-receiver-3"]
        .map(name => [name, overwritten]),
    ...["terminal-receiver-must-discharge-nested-1", "terminal-receiver-must-discharge-nested-2",
        "failed-construction-cannot-strand-installed"].map(name => [terminal + name, member]),
    ...["active-drop-receiver-cannot-be-more-more", "active-drop-receiver-cannot-be-more-more-more"].map(name => [terminal + name, given]),
    ...["prior-exclusive-grant-blocks-only-8", "prior-exclusive-grant-blocks-only-16", "inactive-call-still-checks-own-2",
        "inactive-call-still-checks-own-3"].map(name => [choices + name, dead]),
    ["ownership/fields/nested-fields:nested-field-holes-reject-ancestor-3", "0.2.0 includes the name of the method. The place is the receiver with the hole (high-level design, section 11)."],
    ...["lifetime-runs-through-all-arguments-4", "lifetime-runs-through-all-arguments-11"].map(name => ["loans/access/argument-order:" + name, grouped]),
    ...[
        "generics/static/arguments:bound-names-compiler-declaration-open-2", "generics/static/arguments:bounds-value-namespace-ordinary-types-19",
        "generics/bounds/transfer-bounds:unused-generic-body-gets-only-4", "generics/bounds/transfer-bounds:unused-generic-body-gets-only-5",
        "syntax/recovery:independent-body-3", "syntax/recovery:independent-body-4"]
        .map(name => [name, reached]),
    ...["functions/arguments/calls:refusals-identify-actual-callee-arity-6",
        ...[2, 3, 4].map(number => "generics/arguments/wildcards:recognition-follows-resolved-operation-through-" + number)].map(name => [name, once]),
    ...[1, 2, 3].map(number => ["syntax/recovery:refused-write-" + number, value]),
    ...[3, 6].map(number => ["functions/trial/effects:ability-mutate-does-not-break-" + number, parameter]),
    ...[3, 4, 6].map(number => [contextual + "arrow-waits-" + number, applied]),
    ...["constants/requests/order:local-argument-5", "constants/values/results:aggregate-3", "constants/values/results:literal-operand-16", "syntax/names:call-of-name-4",
        "classes/under-construction:object-as-value-2"].map(name => [name, once]),
    ["syntax/names:call-of-name-3", "0.2.0 reports the type arguments. The place is the name that is no function (high-level design, section 11)."],
    ...["without-constructor", "shared-object"].map(name => ["loans/access/advice:" + name, once]),
    ["syntax/names:name-as-value-7", value],
    ...["classes/under-construction:through-constructor-3", "unions/open-parts:changeable-part-8"].map(name => [name, overwritten]),
    ...[1, 3, 4].map(number => ["interfaces/interface-duties:behind-interface-" + number, edges]),
    ...[1, 4, 5, 7, 8, 9].map(number => ["ownership/finish/edges:each-way-out-" + number, edges]),
    ...[1, 2].map(number => ["ownership/finish/edges:generic-first-" + number, first]),
    ["unions/open-parts:open-arm-6", first],
    ...["open-arm-2", "changeable-part-1", "changeable-part-3"].map(name => ["unions/open-parts:" + name, types]),
    ...[9, 11, 12].map(number => ["unions/open-parts:changeable-part-" + number,
        "0.2.0 reports LOAN01. A changeable loan of only a part of a union is ACCESS02 (high-level design, section 11)."]),
    ["numbers/integers/bit-operands:bit-operand-20", "0.2.0 gives two literals the default type if a union is expected. An operation on bits hands on every expected type (high-level design, section 11)."],
    ...[9, 10, 13, 18, 20, 22].map(number => ["loans/choices/absent-arms:place-without-the-payload-" + number,
        "0.2.0 reports LOAN02. A loan of the payload does not depend on a place without it (high-level design, section 11)."]),
    ...[1, 2, 3, 4, 6, 8, 10, 11].map(number => [lifetimes + "finish-in-closure-" + number,
        "0.2.0 also reports FINISH02. A value that cannot go into a closure is only ARROW02 (high-level design, section 11)."]),
    ...[lifetimes + "finish-in-closure-9", "closures/captures/lifetimes:closure-of-one-instance-2"].map(name => [name,
        "0.2.0 refuses every closure of a template that takes a value of an unknown type. The instance decides (high-level design, section 11)."]),
    ...[1, 2, 3, 4].map(number => ["ownership/transfers/open-ownership:finish-in-shared-storage-" + number,
        "0.2.0 relates the payload or the object. The class that has to be finished is related (high-level design, section 11)."]),
    ["interfaces/interface-duties:interface-of-generic-class-3", "0.2.0 relates the interface. The class of the value is related (low-level design 05, section 6)."],
    ["ownership/transfers/open-ownership:release-of-unknown-type-2", "0.2.0 loses a value if a release fails. That is refused (high-level design, section 11)."],
    ["ownership/transfers/open-ownership:unfinished-result-4", "0.2.0 loses the result of a task. That is refused (high-level design, section 11)."],
    ["ownership/transfers/open-ownership:unfinished-result-6", brace],
    ["concurrency/waiting/suspension:temporary-waits-2", "0.2.0 accepts a loan of one of two temporaries. A temporary can wait only if exactly one operation makes the loan (low-level design 09, section 5)."],
    ["concurrency/waiting/suspension:temporary-waits-3", "0.2.0 relates only the object. The related place is the whole operand that makes the loan (low-level design 09, section 5)."],
    ...["tied-by-release-1", "tied-by-release-3"].map(name => [threads + name,
        "0.2.0 relates the function that is called or captured. The related place is the declaration of what is released (low-level design 09, section 6)."]),
    ...[2, 4, 5].map(number => [threads + "function-across-await-" + number, waits]),
    ...["methods-type-argument-relies-8",
        "methods-type-argument-relies-10", "methods-type-argument-relies-11"].map(name => [bounds + name, waits]),
    ...[3, 4, 5, 6, 10].map(number => [waiting + "owners-live-across-suspension-" + number, waits]),
    [waitingLoans + "what-caller-lends-task-sequence-6", keeps],
    ...["the-result-of-a-task", "an-open-type", "a-task", "a-sequence", "a-mutex-of-a-task", "a-class-with-a-task", "a-function-without-a-loan",
        "a-type-argument-that-is-not-needed-later"].map(name => ["concurrency/threads/one-thread:" + name, waits]),
    ...["a-function", "a-function-that-is-only-released", "moved-into-an-arrow", "in-a-sequence", "in-a-field", "a-value-of-an-interface",
        "a-type-argument", "a-type-argument-of-a-sequence", "a-loan-that-the-type-shows", "through-another-function"]
        .map(name => ["concurrency/threads/one-thread:" + name, keeps]),
    ...["a-method-of-an-interface", "a-function-value"].map(name => ["concurrency/threads/one-thread:" + name,
        "0.2.0 relates the use in the arrow. The related place is the declaration of what is lent (high-level design, section 11)."]),
    ...["loan-inside-input-1", "loan-inside-input-2"].map(name => [threads + name,
        "0.2.0 reports SUSPEND03. The body keeps the input, and the place is its declaration (low-level design 09, section 9)."]),
    ["loans/choices/absent-arms:arm-of-choice-1", hooks],
    ["loans/origins/loan-lifetimes:behind-one-class-4", "0.2.0 accepts it. The third object of one class on a path stands for all below it (low-level design 03, section 5)."],
    ["loans/origins/loan-lifetimes:payload-keeps-loan-1", backing],
    ...["loan-broken-before-the-release-on-the-last-way", "loan-of-something-else-on-the-last-way"].map(name => ["loans/origins/loan-lifetimes:" + name,
        "0.2.0 puts together what the ways to a finalizer hold. Edges with different states have a walk each (low-level design 08, section 6)."]),
    ["ownership/finish/edges:field-filled-again-before-one-of-two-returns",
        "0.2.0 relates the value of the last return. The finding names the first of the returns that wait with the same state (low-level design 08, section 6)."],
    ...[1, 2, 3].map(number => ["ownership/finish/edges:fails-while-waiting-" + number,
        "0.2.0 does not follow the path on which closing a sequence fails (high-level design, section 11)."]),
    ["ownership/finish/edges:finalizer-gives-up-result-1", "0.2.0 relates the value of the return. The related place is the whole return, which took the value (low-level design 03, section 3)."],
    ...[1, 2, 3, 4].map(number => ["ownership/finish/scope-ends:release-uses-loan-" + number,
        "0.2.0 reports LOAN02 for the whole block. The place is the closing brace (high-level design, section 11)."]),
    ["ownership/finish/scope-ends:release-uses-loan-5", "0.2.0 accepts a returned closure whose release uses a loan of an input (high-level design, section 11)."],
    ...[1, 3].map(number => ["ownership/finish/scope-ends:needs-something-ended-" + number, hooks]),
    [contextual + "arrow-waits-7", "0.2.0 names the later argument. Typed arguments come first, so the place is the arrow (low-level design 05, section 3)."],
    [contextual + "arrow-waits-10", "0.2.0 relates only the application. The input that the value depends on is related too (high-level design, section 11)."],
    [contextual + "arrow-waits-8", "0.2.0 reports CALL03. An arrow with a wrong number of parameters is ARROW01 in every call (high-level design, section 11)."],
    ["functions/selection/loops:nested-and-later-loops-6", "0.2.0 reports LOOP02. The call can fail inside of the try, so the write in the handler reaches the header whichever overload is chosen (low-level design 05, section 4)."],
    ...["classes/classes:renamed-core-decorator-class-both", "classes/classes:decorator-authority-comes-only-from-10",
        guards + "storage-shared-nothing-finish-lends-9", locks + "names-library-program-1", locks + "names-library-program-2",
        "generics/bounds/capabilities:only-actual-type-value-bindings-1", "numbers/expressions/core:name-passed-on-by-a-file-1",
        "unions/type-tests:pattern-spelling-does-not-confer-1"].map(name => [name, language]),
    ...["import-from-core", "import-from-collections", "import-from-resources", "pass-on-from-core", "old-array-construction", "old-index-factory",
        "a-guard-has-no-name", "types-and-values", "through-two-files", "only-as-a-type", "an-operation-is-no-type",
        "passed-on-at-an-entry"].map(name => ["modules/names/language-names:" + name, language]),
    ...["the-other-way-still-owes-it", "two-classes-that-have-to-be-finished", "a-field-does-not-discharge-its-object", "other-bounds",
        "an-unknown-class-with-a-type-that-can-be-copied"].map(name => [idle + name, brace]),
    ...["dropped", "overwritten", "a-copy-that-nobody-uses", "inside-of-an-object", "its-release-is-still-a-use-of-a-loan"]
        .map(name => [idle + name, copyable]),
    [known + "an-arm-that-nobody-asked-for", brace],
    [known + "in-a-loop", overwritten],
    [known + "one-value-on-some-paths", arms],
    [known + "local-that-has-a-value-on-one-path", "0.2.0 also reports the end of the block, where the new value is `null`. A value is lost once, where it is overwritten (high-level design, section 11)."],
    [known + "a-release-that-fails", "0.2.0 does not follow the path on which closing a task fails (high-level design, section 11)."],
    [idle + "a-temporary", "0.2.0 names the comparison. The place is the operation that made the temporary (high-level design, section 11)."],
    [idle + "a-method-that-can-change-the-object-around-it", member],
    [idle + "an-arrow-that-can-change-it", broken],
    ...["constants/values/results:aggregate-4", "loans/origins/location-contracts:string-coercion-not-implicit",
        "numbers/floats/operators:integer-floating-operators-select-one-123"].map(name => [name, texts]),
    ...["a-constant-of-a-module", "two-characters", "no-character", "a-text-that-is-not-known", "the-name-alone"]
        .map(name => ["text/characters:" + name, texts]),
    ...["literals-and-names", "adding-to-a-variable", "the-parts-are-read-in-their-order", "a-constant-of-a-module",
        "a-part-that-throws", "a-long-chain-of-names", "a-number-behind-a-text", "adding-a-number", "nothing"].map(name => ["text/joining:" + name, texts]),
    ...["the-same-characters", "a-method-that-is-not-called"].map(name => ["text/members:" + name, texts]),
    ...["texts-that-are-no-whole-number"].map(name => ["text/numbers:" + name, texts]),
    ...["the-ends", "equal-texts-share-their-positions", "a-part-with-two-texts", "its-number", "comparing-two",
        "the-order-of-two", "the-end-before-the-start", "a-number-in-its-place", "a-position-and-a-number"].map(name => ["text/positions:" + name, texts]),
    ...["adding-a-variable-to-itself"].map(name => ["text/templates:" + name, texts]),
    ...["a-value-that-is-replaced", "an-old-value-that-is-null", "the-end-of-a-block", "a-block-left-with-continue",
        "a-block-left-at-its-end", "a-store-before-the-end-of-a-block"].map(name => ["failure/releases/automatic:" + name, releases]),
    ["concurrency/async/arrows:without-async", once],
    ...["a-task-of-an-interface-value", "a-task-of-an-open-type"].map(name => ["concurrency/async/generator-items:" + name, waits]),
    ["modules/names/missing-names:only-logical-package-inventory-can-3", "0.2.0 refuses an import that ends in `.ts` (low-level design 13)."],
    ...["functions-constants-classes", "three-endings", "types-only", "a-local-name-hides-the-module", "behind-another-module",
        "a-missing-function", "a-missing-type", "not-exported", "the-module-alone"].map(name => ["modules/names/namespaces:" + name, namespaces]),
    ...["async-main", "async-main-without-await", "main-that-passes-a-task-on", "name-for-the-task", "name-for-the-value"]
        .map(name => ["modules/projects/entries:" + name, tasks]),
    ...["local", "written", "overload-closer", "overload-tie", "overload-body", "union-longer", "union-body", "in-a-conditional",
        "must-finish", "loan-result", "released-in-order", "a-method", "a-type-argument", "left-out-comes-later", "released-with-an-error",
        "union-or-plain", "union-same-length", "must-finish-in-an-instance", "released-once"]
        .map(name => ["closures/arrows/inputs:" + name, shorter]),
    ["closures/arrows/inputs:a-longer-arrow", broken],
    ["closures/arrows/inputs:must-finish-named", whole],
    ...["the-value-for-a-field", "the-value-for-a-field-and-the-whole"].map(name => ["ownership/places/held:" + name, destination]),
    ["patterns/members:replace-a-text", texts],
    ["closures/calls/inferred-results:one-round-gives-the-input-of-the-next", copyable],
    ["results/calls:a-method-of-a-generic-class", copyable],
    ["closures/calls/contextual-calls:arrow-waits-5", rounds],
    ...["a-body-comes-before-the-default-of-a-number", "two-bodies-disagree", "a-body-without-a-value", "the-whole-arrow-is-the-evidence",
        "the-bodies-of-a-round-are-all-checked", "arrows-inside-arrows"].map(name => ["closures/calls/inferred-results:" + name, rounds]),
    ...["a-default-gives-the-input", "a-finding-of-the-body-is-reported-once", "a-body-decides-between-two-functions",
        "a-parameter-that-can-be-null", "arrows-inside-arrows-of-two-functions", "inside-the-same-function"]
        .map(name => ["closures/calls/inferred-results:" + name, generic]),
    ...["value-of-running-code", "variable", "another-type", "declared-later", "its-value", "its-static-argument", "two-values", "two-static-arguments"]
        .map(name => ["constants/requests/local-inputs:" + name, broken]),
    ...["own-value-in-a-choice", "own-value-before-and", "own-value-before-or", "own-value-in-a-while", "own-value-in-a-comparison",
        "two-constants-in-a-circle", "name-of-an-outer-constant", "declared-later"].map(name => ["constants/narrowing/tested-inputs:" + name, broken]),
    ...["number", "no-number", "boolean", "no-boolean", "first-number-type", "second-number-type", "from-another-local",
        "from-a-local-with-a-smaller-type", "from-a-choice", "for-an-owner", "in-an-operator", "the-name-alone",
        "beside-the-running-value", "from-a-request", "from-a-request-with-a-union", "from-a-request-beside-the-running-value",
        "from-a-constant", "from-a-constant-with-a-union", "running-value"]
        .map(name => ["constants/narrowing/union-inputs:" + name, wider]),
    ...["in-a-loop", "read-twice", "before-the-arrow-of-the-request"].map(name => ["constants/values/moved-inputs:" + name, requested]),
    ...["moved-value-of-running-code", "moved-in-the-operand"].map(name => ["constants/values/moved-inputs:" + name, running]),
    ["constants/requests/local-inputs:a-failure", unasked],
    ["closures/captures/request-captures:part-of-an-input", broken],
    ...["moved-after-the-arrow", "left-by-a-moving-arrow", "returned", "in-two-arrows", "request-in-a-request", "beside-a-captured-name"]
        .map(name => ["closures/captures/request-captures:" + name, uncaptured]),
    ...["moved-before-the-arrow", "moved-on-one-path-before-the-arrow", "running-value-of-a-constant", "parameter", "variable",
        "declared-after-the-arrow", "moved-in-the-operand"].map(name => ["closures/captures/request-captures:" + name, broken]),
    ...["its-value-as-a-static-argument-later", "its-value-without-a-request"].map(name => ["constants/requests/local-inputs:" + name, once]),
    ...["not-null", "after-a-return", "in-an-operator", "null-itself", "value-of-a-request", "copy-of-another-constant", "field-of-an-object",
        "class-of-a-union", "in-a-generic-function", "choice-for-null", "choice-for-a-number", "the-value-for-null", "test-of-the-narrowed-value",
        "in-an-arrow", "null", "null-in-an-operator", "text", "number-that-is-not-null", "in-a-test-of-the-request", "field-that-is-null",
        "another-class"].map(name => ["constants/narrowing/narrowed-inputs:" + name, members]),
    ["constants/narrowing/narrowed-inputs:running-value", initialized],
    ...["union", "absent-value", "boolean-or-null", "two-number-types", "copy-of-another-constant", "value-of-a-request", "beside-a-number",
        "read-twice", "a-chain", "in-an-arrow", "test-with-a-union", "failure", "object"].map(name => ["constants/requests/question-locals:" + name, wider]),
    ...["running-value", "variable", "moved-before", "declared-later", "needs-itself"].map(name => ["constants/requests/question-locals:" + name, once]),
    ...["request", "request-without-a-written-type", "another-type", "unknown-name", "through-another-constant", "through-a-request", "in-an-arrow",
        "in-an-arrow-in-an-arrow", "two-arguments", "boolean", "running-value-in-a-request"]
        .map(name => ["constants/failure/refused-constants:" + name, once]),
    ...["moved-before", "moved-before-two-levels", "moved-on-one-path", "moved-in-the-round-before"].map(name => ["closures/captures/enclosing-constants:" + name,
        "0.2.0 forgets in an arrow that a constant around it has been moved. A moved one is no static argument (low-level design 05)."]),
    ...["an-argument-calls-a-later-function", "a-later-function-is-the-argument", "an-arrow-chooses-with-a-later-function"]
        .map(name => ["results/calls:" + name, generic]),
    ["functions/arguments/parameters:illicit-parameter-root-forms-cannot-7", points],
    ...["result-of-a-task", "across-a-suspension"].map(name => ["constants/failure/cleanup-requests:" + name, waited]),
    ["constants/failure/cleanup-requests:type-tests", "0.2.0 asks for the end of a `T | null` that is null. The arms count that the value can have there (high-level design, section 11)."],
    ...["branch-that-is-left-out", "local-without-a-value"].map(name => ["constants/failure/cleanup-requests:" + name, unreached]),
    ["limits/instances:functions-that-nothing-uses", uncounted],
    ...[4, 6].map(number => ["modules/names/binding:escaped-punctuation-incomplete-escapes-cannot-" + number, heads]),
    ...["a-class-around-a-class-with-little-work", "a-union-in-each-class"].map(name => ["limits/instances:" + name, nested]),
    ...["main-with-a-result", "task-with-a-number", "task-that-never-ends", "task-of-a-task", "task-or-null",
        "main-that-never-returns", "generator", "name-for-a-task-with-a-number"]
        .map(name => ["modules/projects/entries:" + name, result]),
    ["syntax/diagnostics:entry-selection-never-infers-winner-7", result],
    ...["overloads", "one-of-two-constructors"].map(name => ["generics/arguments/union-arguments:" + name, united]),
    ...["method", "behind-two-loans", "behind-an-interface-value", "a-member-of-a-union", "a-loan-of-a-field", "a-loan-from-a-call",
        "a-loan-behind-a-lock", "the-caller-knows-the-object", "another-type-behind-the-same-interface"].map(name => ["loans/origins/places:" + name, places]),
    ["loans/origins/places:a-hook-replaces-a-part", replaced],
    ["loans/origins/open-types:a-function-value-lends-a-place", places],
    ...["goes-on-in-a-result-of-the-same-type", "a-result-of-another-open-type", "a-result-made-from-a-loan-is-a-number", "a-result-made-from-a-loan-keeps-it",
        "the-function-that-makes-the-result-has-a-loan", "the-function-that-makes-the-result-gives-its-loan"].map(name => ["loans/origins/open-types:" + name, copied]),
    ...["one-of-two-inputs", "a-field-two-deep"].map(name => ["loans/origins/places:" + name, places]),
    ...["in-a-lent-object", "two-objects-deep", "in-an-object-that-is-given-away", "moved-on-before-the-change", "handed-on-to-another-function",
        "in-a-union-through-two-functions"].map(name => ["ownership/activation/hook-receivers:" + name, given]),
    ...["ownership/finish/edges:two-releases-that-fail", "failure/releases/failed-releases:a-return-two-scopes-deeper"].map(name => [name,
        "0.2.0 does not follow the error of a release. A value is refused or released on that edge too (high-level design, section 11)."]),
    ["ownership/finish/scope-ends:one-return-out-of-two-scopes", "0.2.0 reports LOAN02 for the whole block. The place is the return that releases the owner (low-level design 03, section 5)."],
    ["concurrency/inputs/unnamed-releases:field-of-a-constructor-that-fails",
        "0.2.0 reports LOAN01 for an object with loans that is made from a temporary, used or not (high-level design, section 11)."],
    [contextual + "arrow-waits-11", united],
    [threads + "each-type-argument-use-own-3", united],
    ...["other-name", "class", "behind-a-name"].map(name => ["functions/arguments/written-types:" + name, absent]),
    ["constants/requests/advice:running-name", once],
    ...["dropped", "class"].map(name => ["generics/arguments/advice:" + name, brace]),
    ["generics/arguments/advice:overwritten", overwritten],
    ...["optional-field", "function"].map(name => ["syntax/left-out:" + name, heads]),
    ...["handler-of-a-task", "through-a-further-function", "in-a-circle", "in-a-handler-of-a-handler", "arrow",
        "written-in-the-method", "in-a-called-function", "the-other-one-leaves"]
        .map(name => ["failure/handlers/released-handlers:" + name, failing]), ["failure/results/returned-before-handler:value-that-has-to-be-finished", failing],
    ...["handler-that-returns", "handler-that-throws", "handler-that-goes-on", "finalizer", "finalizer-that-returns",
        "after-the-other-values", "region-further-out", "both-regions", "in-a-loop", "return-in-a-handler",
        "return-in-a-finalizer", "object-under-construction"].map(name => ["failure/results/returned-before-handler:" + name, lost]),
    ...["arrow-double", "arrow-inside", "drop-double", "drop-inside", "finalizer-first", "handler-mark", "many-returns",
        "ordinary-local", "ordinary-local2"].map(name => ["failure/releases/after-a-finalizer:" + name, lost]), ["failure/results/suspended-results:task-double", lost],
    ...["nested-handler", "nested-rethrow", "second-local", "first-local", "second-drop", "first-drop", "outer-finally",
        "third-return", "a-handler-around", "no-region-around", "a-finalizer-around", "a-handler-that-throws",
        "an-owner-in-the-finalizer"].map(name => ["failure/results/several-lost-results:" + name, lost]),
    ...["after-an-await", "beside-a-handler", "in-an-ordinary-function", "after-an-error"]
        .map(name => ["failure/results/several-lost-results:" + name, waited]),
    ...["end-of-a-scope-after-the-hole", "return-after-the-hole", "break-after-the-hole", "old-value-with-the-hole",
        "old-value-in-a-finalizer"].map(name => ["failure/releases/open-releases:" + name, copyable]),
    ["failure/releases/failed-releases:input-that-is-replaced", failing],
    ["generics/instances/cleanup-methods:in-a-handler-that-a-release-leads-to", failing],
    ...["a-required-method-that-cannot-fail", "a-test-that-the-type-answers-with-no", "a-divisor-that-is-not-zero",
        "a-truth-value-that-is-false"].map(name => ["generics/instances/cleanup-methods:" + name, decided]),
    ...["an-open-arm-that-an-instance-lets-fail", "an-open-arm-that-an-instance-keeps-quiet"]
        .map(name => ["ownership/control/known-arms:" + name, decided]),
    ...["a-value-whose-release-fails-does", "after-a-test-the-arm-that-is-left-can-fail",
        "a-lost-result-and-an-arm-that-fails"].map(name => ["ownership/control/known-arms:" + name, failing]),
    ...["after-an-early-return", "after-the-inverted-test", "two-members", "field-of-a-generic-class", "value-with-a-release"]
        .map(name => ["generics/instances/identity:" + name, tested]),
    ["generics/instances/identity:a-member-with-the-type-parameter-is-released", copyable],
    ...["a-field-that-was-null", "an-arm-that-is-released-once"].map(name => ["ownership/control/conditions:" + name, tested]),
    ...["flag-and-the-arm", "flag-and-not-null"].map(name => ["ownership/control/conditions:" + name, brace]),
    ["ownership/control/conditions:beside-a-flag", overwritten],
    ...["over-a-value-that-may-be-there", "null-over-a-value-that-may-be-there"].map(name => ["ownership/control/early-exits:" + name, overwritten]),
    ...["after-null-was-written", "each-arm-in-turn", "the-release-of-the-box-fails"].map(name => ["ownership/control/early-exits:" + name, tested]),
    ...["finished-on-one-of-two-ways", "not-finished"].map(name => ["ownership/control/early-exits:" + name, brace]),
    ...["the-other-arm-is-released", "finished-in-one-branch-and-given-away-in-the-other"]
        .map(name => ["ownership/control/early-exits:" + name, "The output of 0.2.0 releases the field of an arm that is not there, and stops."]),
    ...["a-function-while-the-duty-is-open", "a-function-that-was-called-before", "the-second-function-of-a-local"]
        .map(name => ["failure/results/replaced-values:" + name, failing]),
    ...["replaced-and-quiet", "at-the-end-of-a-block-and-quiet", "a-failing-instance-that-nobody-asks-for", "the-old-value-has-its-error-caught"]
        .map(name => ["failure/results/replaced-values:" + name, copyable]),
    ...["replaced-and-failing", "at-the-end-of-a-block-and-failing"].map(name => ["failure/results/replaced-values:" + name, brace]),
    ["failure/results/replaced-values:the-second-value-of-a-local", overwritten],
    ...["the-suspension-comes-first", "the-suspension-is-in-the-handler", "the-suspension-is-in-the-finalizer", "a-loop-goes-on-after-it",
        "a-loop-ends-after-it", "a-task-that-has-failed-before-keeps-its-error", "before-the-first-suspension", "after-a-suspension",
        "the-handler-throws-again", "the-release-replaces-the-error"].map(name => ["failure/results/and-suspensions:" + name, waited]),
    ["ownership/control/conditions:with-an-owner-that-is-lost", "0.2.0 does not report the way out at the part that never returns (high-level design, section 11)."],
    ["generics/numbers/members:another-bound-in-front", reached],
    [bounds + "variable-that-gets-one-function", "0.2.0 takes a local with one arrow as a function that nobody knows (high-level design, section 11)."],
    ...["a-class", "an-alias-of-a-class", "through-a-bound", "from-an-owned-value"]
        .map(name => ["interfaces/interfaces:" + name, constructed]),
    ["ast/arrows:ast-behind-a-module-name", namespaces],
    ["ast/not-shown:instance-of-a-library-names-the-place-in-the-library", "0.2.0 refuses an import that ends in `.ts` (low-level design 13)."],
    ["code/bounds:a-value-that-is-not-finished-in-a-function", brace],
    ...["call-of-the-function-of-the-caller", "release-of-an-input-that-is-declared-before-a-call"].map(name => [bounds + name, reason]),
    ...["a-shift-32", "a-shift-by-a-sum-32", "a-shift-that-nothing-reaches-32", "an-arrow-in-an-arrow-32", "an-arrow-in-an-arrow-with-a-sum-32"]
        .map(name => ["constants/values/captured-values:" + name, broken]),
    ["constants/applications/results:an-operand-32", broken],
    ...["a-divisor-of-zero-with-a-constant-that-runs-it", "a-divisor-of-zero-in-a-function-with-a-constant-that-runs-it",
        "an-error-with-a-constant-that-runs-it"].map(name => ["constants/failure/cleanup-in-constants:" + name, cleanup]),
    ["constants/failure/later-failures:the-value-is-zero", cleanup],
    ["constants/failure/cleanup-in-constants:a-generic-class-that-only-a-constant-uses-2", decided],
    ["constants/failure/later-failures:an-end-that-is-not-reached", exact],
    ...["constants/applications/deferred:a-shift-one-call-further", ...["for-a-type-argument-from-a-local", "for-a-type-argument-from-a-local-that-is-read-too",
        "for-a-type-argument-that-runs-it", "for-a-local-and-a-constant-that-run-it", "operand-that-fails-when-it-runs",
        "operand-that-fails-for-a-local-and-a-constant", "operand-that-fails-in-it"].map(name => "constants/applications/calls:" + name)]
        .map(name => [name,
            "0.2.0 also relates the call that passes the type argument on. The application that names it is related (high-level design, section 11)."]),
    ...["parameter-in-local", "operand-in-local", "a-failed-local", "a-fault-in-an-ordinary-function", "a-failed-local-in-a-test-too",
        "two-failed-locals", "no-constant-beside-a-failed-local", "no-constant-in-another-function", "a-right-local-after-a-refused-function",
        "a-right-local-before-a-refused-function", "two-refused-functions", "a-refused-function-that-two-others-call",
        "one-application-in-two-functions", "one-application-with-an-operand-in-two-functions"].map(name => ["constants/failure/failed-questions:" + name, unasked]),
    ...["function-for-two", "function-for-three", "function-in-a-test-first", "two-functions", "an-operand-of-one-application-for-two",
        "an-error-for-two", "a-constant-for-one", "a-constant-for-two", "a-constant-that-a-function-reads", "an-operand-for-one", "an-operand-for-two",
        "an-operand-for-a-test-and-a-local", "two-constants", "the-same-operand-of-two-applications", "a-constant-with-a-function-for-two",
        "a-cycle-of-a-request-for-two", "a-cycle-of-an-application-for-two"]
        .map(name => ["constants/failure/repeated-causes:" + name, unasked]),
    ...["cleanup-that-divides-for-two", "cleanup-that-divides-for-three", "cleanup-that-divides-in-a-test-first", "cleanup-that-throws-for-two",
        "cleanup-that-throws-for-three", "cleanup-that-throws-in-a-test-first", "two-cleanup-methods"]
        .map(name => ["constants/failure/repeated-causes:" + name, cleanup.replace("the constant", "the request and the local that needs it")]),
    ["constants/failure/repeated-causes:a-function-as-a-value-for-two",
        "0.2.0 also refuses the locals that need the value, and relates the request to itself. The request has the finding (part 7, \"Independent failures\")."],
    ["constants/failure/repeated-causes:two-operands-of-one-function",
        "0.2.0 names only the first request that failed in the function, and refuses both locals. Each request has its own finding (part 7, \"Independent failures\")."],
    ...["constants/requests/module-constants:faults-required-only-on-executed-1", "constants/requests/order:test-without-value-1", "constants/failure/repeated-causes:a-constant-behind-a-constant"]
        .map(name => [name,
            "0.2.0 names the constant that reads the failed one. The finding is at the one that failed (part 7, \"Independent failures\")."]),
    ["constants/failure/failed-questions:one-application-in-a-test-and-in-another-function",
        "0.2.0 also refuses the local whose request failed, and relates the application in the test. The first request outside of a trial is related."],
    ["constants/values/text-costs:walk-with-next", texts],
    ...["outside-1", "outside-2", "outside-3", "outside-4", "a-fraction"].map(name => ["generics/numbers/known-members:" + name, united]),
    ...[5, 7, 8].map(number => ["loans/access/argument-order:lifetime-runs-through-all-arguments-" + number, awaited]),
    ["loans/access/argument-order:destination-stability-protects-only-invalidating-3", awaited],
    ...["three-kinds-of-read-scalar", "one-definition-two-scalar-instances", "closed-input-does-not-rescue-the-body",
        "interface-value-that-holds-the-object", "interface-value-that-holds-the-text", "function-that-holds-the-object",
        "field-of-a-constructor", "type-of-a-function", "one-to-read-and-one-to-write"].map(name => ["loans/choices/chosen-inputs:" + name, chosen]),
    ...["name", "field", "loan", "capture", "guard"].flatMap(place => [["loans/access/compound:read-int32-" + place, awaited],
        ["loans/access/compound:read-string-" + place, texts], ["loans/access/compound:change-string-" + place, texts]]),
    ["loans/access/compound:change-int32-capture", broken],
    ["loans/access/compound:assignment-through-a-loan", awaited],
    ["loans/access/compound:right-operand-through-a-read-loan", "0.2.0 reports LOAN02 at the right side. The loan for change waits until the write (high-level design, section 11)."],
    ["loans/access/compound:joined-text-reads-the-place-twice", texts],
    ...["name", "field", "loan", "capture", "guard"].flatMap(place => ["read", "read-through-call", "read-to-value"]
        .map(way => ["loans/origins/held-inputs:" + place + "-" + way, awaited])),
    ...["method-read", "function-value-read", "interface-read", "two-places-before-a-read"].map(name => ["loans/origins/held-inputs:" + name, awaited]),
    ...["capture-change", "capture-loan-stays"].map(name => ["loans/origins/held-inputs:" + name, broken]),
    ...["part-of-an-input-that-is-lent-itself", "input-of-a-call-that-gives-a-loan", "stored-by-a-constructor", "given-back"]
        .map(name => ["loans/origins/waiting-loans:" + name, awaited]),
    ...["local-field-independent", "local-field-lent"].map(name => ["loans/origins/kept-inputs:" + name, stored]),
    ["loans/origins/kept-inputs:a-reference-owner-still-keeps-the-view", backing],
    ["loans/origins/places:the-function-does-not-know-the-object", stored],
    ["loans/origins/open-types:an-input-of-the-same-function", stored],
    ...["a-local-loan-of-null", "wrong-origin-even-with-null-branch"].map(name => ["loans/choices/null-loans:" + name, absence]),
    ...[4, 10, 12].map(number => [choices + "prior-exclusive-grant-blocks-only-" + number, awaited]),
    [choices + "coalesce-tests-absent-conditional-leaf-3", awaited],
    ["ownership/activation/grants:owned-formal-copies-independently-before-2", awaited],
    ["ownership/places/replaced-values:the-old-value-ends-first-if-nobody-takes-it", texts],
    ...["direct-clear-if", "direct-clear-choice", "direct-fill-if", "direct-fill-choice", "open-clear-if", "open-clear-choice", "open-fill-if",
        "open-fill-choice"].map(name => ["loans/access/begun-loans:call-" + name, awaited]),
    ...["closed-plain", "closed-catch"].map(name => ["loans/access/begun-loans:" + name, awaited]),
    ...["call-generic-clear-if", "call-generic-clear-choice", "call-generic-fill-if", "call-generic-fill-choice", "generic-plain", "generic-catch",
        "generic-replace", "field-of-a-field", "receiver-of-a-method", "each-round-of-a-loop", "one-loan-after-the-other", "two-loans-for-one-call",
        "changed-before-the-function-fails", "input-that-fails-changes-nothing", "loan-of-a-loan", "evaluated-by-the-compiler"]
        .map(name => ["loans/access/begun-loans:" + name, copyable]),
    ...["read", "fail", "finally"].flatMap(way => [["loans/origins/exits:open-value-" + way, copyable], ["loans/origins/exits:open-field-" + way, copyable],
        ["loans/origins/exits:closed-value-" + way, awaited], ["loans/origins/exits:closed-field-" + way, awaited]]),
    ["loans/origins/location-contracts:loan-of-something-that-ends-first", backing],
    ...["local", "arg", "after"].flatMap(place => ["ctrl", "ctrl-fail", "test", "test-fail"].map(way => ["ownership/activation/begun-loans:" + place + "-" + way, tested])),
    ...["finish", "mixed"].flatMap(value => ["normal-exit", "normal-assign", "fail-exit", "fail-assign"]
        .map(way => ["ownership/activation/begun-loans:live-" + value + "-" + way, tested])),
    ...["field", "receiver-with-a-field", "other-member-of-a-union", "in-a-handler", "in-a-loop", "loan-of-a-loan", "evaluated-by-the-compiler", "open-type"]
        .map(name => ["ownership/activation/begun-loans:" + name, tested]),
    ...["at-the-end-of-the-scope", "where-it-is-overwritten", "after-the-call-failed"].map(name => ["ownership/activation/lent-values:" + name, awaited]),
    ...["never", "never-catch", "maybe", "maybe-catch", "maybe-reverse", "maybe-reverse-catch", "plain-control", "plain-control-catch", "maybe-control",
        "maybe-control-catch", "normal-control", "normal-control-catch", "finished-after-the-call"].map(name => ["ownership/activation/lent-values:" + name, tested]),
    ["constants/applications/deferred:one-cleanup-method", cleanup],
    ["constants/applications/deferred:in-an-arrow-that-another-function-calls",
        { error: "Expired activation", reason: "The evaluation of 0.2.0 stops with an error of its own when an arrow of a generic function fails." }],
    // The type of a call reaches a union with void in the called function.
    ...["call-in-a-test", "call-in-a-request", "call-in-a-test-and-a-wrong-body", "call-before-the-function-and-a-wrong-body"].map(name => ["constants/narrowing/values-in-a-test:" + name,
        { error: "Void is not a value type", reason: "0.2.0 stops with an error of its own when a type argument is void and a function that the called one calls needs a value." }]),
    ...["in-a-loop", "bound", "tested-arm", "caller-changes-the-place"].map(name => ["concurrency/inputs/own-inputs:" + name, copying]),
    ...["number", "later-argument-changes", "later-argument-moves", "receiver-changes", "class", "text", "union", "arm-of-a-union", "place-behind-a-result",
        "chosen-place", "in-a-loop", "function-value", "interface", "type-argument", "bound"].map(name => ["loans/origins/copied-inputs:" + name, copying]),
    ...["name-itself", "field-itself", "loan-itself", "capture-itself", "guard-itself"].map(name => ["loans/origins/held-inputs:" + name, copying]),
    ...["owned-copies-independent-read-temporaries-3", "prior-exclusive-grant-blocks-only-2", "read-coalesce-retains-both-possible", "read-coalesce-retains-local-input",
        "coalesce-tests-absent-conditional-leaf-2", "read-coalesce-known-absence-retains"].map(name => ["ownership/transfers/choices:" + name, copying]),
    ...["concurrency/waiting/suspension:borrowed-parameter-cannot-move-from", "concurrency/waiting/loans:loans-suspension-meets-3",
        "concurrency/waiting/loans:loans-suspension-meets-4", "concurrency/waiting/sequences:stores-around-suspension-1",
        "functions/control/branches:exclusive-test-call-branches-share-2", "interfaces/bounds:project-requirement-s-own-arguments-4",
        "loans/choices/absent-arms:place-without-the-payload-3", "loans/choices/absent-arms:place-without-the-payload-5", "loans/choices/absent-arms:place-without-the-payload-8",
        "loans/access/argument-order:lifetime-runs-through-all-arguments-2", "loans/access/argument-order:lifetime-runs-through-all-arguments-3",
        "loans/access/argument-order:lifetime-runs-through-all-arguments-6", "loans/access/argument-order:receiver-access-precedes-positional-access-3",
        "loans/access/exclusive-access:read-grants-reject-moved-owner-2", "loans/origins/waiting-loans:a-number-passed-by-read-is-copied",
        "ownership/fields/grants:field-moves-preserve-independent-sibling-2", "ownership/transfers/choice-fields:projected-conditional-reads-retain-selected-1",
        "ownership/transfers/choice-fields:projected-conditional-reads-retain-selected-2", "ownership/transfers/choice-fields:coalesced-receivers-retain-possible-fallback-1",
        "ownership/transfers/choice-fields:coalesced-receivers-retain-possible-fallback-2"].map(name => [name, copying]),
    ...["move-takes-every-used-variable-1", "move-takes-every-used-variable-3", "move-takes-every-used-variable-4", "move-takes-every-used-variable-6-taken",
        "move-takes-every-used-variable-7-taken"].map(name => ["closures/captures/variables:" + name, arrows]),
    ...["class", "input-in-a-result", "bound", "changed-field", "behind-a-loan", "field-behind-a-loan-for-change", "changed-constant"].map(name => ["closures/captures/moving-copies:" + name, arrows]),
    ...["closures/captures/lifetimes:closure-without-move-cannot-take-2-taken", "closures/captures/lifetimes:this-in-arrow-receiver-around-3"].map(name => [name, arrows]),
    ...["class-for-an-interface", "bound", "bound-of-a-written-argument", "type-parameter", "union-with-an-interface", "through-two-bounds", "union-in-a-claim",
        "method-and-static-function", "bound-with-the-type-of-the-class", "in-the-compiler", "constructor", "constructor-of-another-class", "open",
        "decided-by-another-argument", "two-that-disagree", "another-argument-does-not-fit", "second-choice", "exact-with-a-claim", "tie",
        "other-function-without-a-claim", "both-need-one", "result-of-the-body", "result-in-an-overload", "arrow-in-an-arrow", "answer-does-not-depend-on-the-outer-call"].map(name => ["generics/instances/claims:" + name, claimed]),
    ...["generics/arguments/calls:constructor-identities-survive-equal-expanded-4", "generics/constructors/bounds:every-type", "generics/constructors/bounds:an-argument-of-a-call",
        "generics/arguments/kinds:unrestricted-constructor-must-admit-arbitrary-1", "generics/arguments/kinds:unrestricted-constructor-must-admit-arbitrary-4",
        "generics/bounds/transfer-bounds:strongest-resolved-transfer-constraint-wins-7"].map(name => [name, bound]),
    ...["one-has-the-name-and-one-has-one-input", "the-input-that-is-not-named-is-free", "the-only-input-stays-lent", "without-the-name-and-with-two-inputs",
        "two-names-and-one-is-there", "the-name-comes-only-in-the-second"].map(name => ["classes/several-constructors:" + name, several]),
    ["classes/class-constants:class-without-a-body", "0.2.0 has no constants of a class, so it reports the class and what stands in it (low-level design 13)."],
    ["generics/arguments/defaults:circle-through-an-alias", "0.2.0 reads no default of a type parameter, so it does not know the name behind it (generics, \"Default types\")."],
    ...["without-a-bound", "loan-in-a-copy"].map(name => ["concurrency/inputs/own-inputs:" + name, "Each use that needs the lost loan is reported, with its whole place (high-level design, section 11)."]),
    ["loans/access/advice:field", "0.2.0 relates nothing. The related place is the constructor that has to name the loan (high-level design, section 11)."],
]);

// The reason of an entry if this outcome of 0.2.0 is the listed one, and otherwise null. `failed` is the text of its internal error.
export function reasonOf(entry, failed) {
    if (entry === undefined) return null;
    if (typeof entry === "string") return failed === undefined ? entry : null;
    return failed?.includes(entry.error) ? entry.reason : null;
}
