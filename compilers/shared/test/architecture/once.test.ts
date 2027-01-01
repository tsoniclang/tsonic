import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

// A whole-project pass must account for functions produced by evaluating code.
// The key says when that pass sees added rows or why it can ignore them.
const decisions = {
    continueAtFirstNewRow: [
        // declarations and names of the text
        "Declarations.collect",
        "Resolver.run",
        "Resolver.nodes",
        // the tables of types, values and exports have a place for each name; a new word gets an empty one
        "Heads.constructor",
        // the names of record types that the text writes
        "declareRecords",
        // static values in the types that it writes
        "HeaderInputs.request",
        // what its body needs before it is checked
        "Order.functions",
        "Order.results",
        // which bodies have requests
        "Sources.select",
        "Sources.selected",
        // the body
        "Templates.prove",
    ],
    appendOneText: [
        // the text of one place
        "Rounds.add",
        // the nodes, the declaration and the names of one text
        "Surroundings.append",
        "Bindings.append",
        "Declarations.append",
        "Resolver.late",
        "allowed",
        // its header
        "SignatureFormation.append",
        "Order.further",
    ],
    finishNewApplications: [
        // Validation consumes claims. A closed table of types cannot be closed twice.
        // all declarations / the header of the made function
        "HeaderTasks.declare",
        "HeaderTasks.collect",
        // all tasks, then `validate` / the new tasks alone
        "Order.headers",
        // all applications of types, then the table is closed / the new applications alone
        "HeaderTasks.settle",
        "HeaderTasks.applications",
        // Each written annotation keeps just its new applications until its own static inputs are ready.
        "Ranges.resolveRange",
    ],
    afterLastRound: [
        // the published names of all declarations, including those of generated functions
        "publishDeclarations",
        // written attribute uses after the last round, including signatures and uses inside generated functions.
        // Skip this pass for a program without requests.
        "subjectLinks",
        // the bodies of the program. A body that was checked before a constant had its value is checked again here:
        // `x => x << k` with `k` from a function is NUM04 at 32 and right at 31
        "Bodies.collect",
        // the constants of the program
        "Execution.again",
        "Execution.note",
        "Execution.distribute",
        "Execution.answers",
        "Execution.requested",
        // the places of operations; a place in a text becomes that of `code`
        "sites",
        // Published names include the sites of generated definitions.
        "name",
        // after a finding
        "checkRemaining",
        "Intact.names",
        "Intact.after",
    ],
    cannotBeGenerated: [
        // Generated functions add no module constants. A local quote is checked in its own body.
        "moduleQuotes",
        // only classes, interfaces, their members and aliases
        "typeOrder",
        "declareContents",
        "declareLayouts",
        "PathRequest.descend",
        "SignatureFormation.declareAggregate",
        "Storage.declare",
        "Storage.components",
        "Frame.take",
        "collect",
        "HeaderTasks.inferParts",
        "checkConstructors",
        "Contracts.add",
        // only what belongs to a class or an interface, or implements one
        "declareCapabilities",
        "preventsClaim",
        "checkCapabilities",
        "HeaderTasks.membersReady",
        "HeaderTasks.promises",
        "Proof.structural",
        "slotsOnly",
        "requirements",
        "headersOf",
        "reliedMethods",
        "Derivation.project",
        "Schema.node",
        // a generated function adds no public export or member to the common module signatures
        "checkPublicForms",
        "Surface.declaration",
        // a generated function declares no class whose form must be published
        "publishClassForms",
        // a made function has no name, so it is in no family
        "checkOverloads",
        // only the bound and the default of a written type parameter: the names of a text have neither, and the
        // parameters around it are closed
        "SignatureFormation.sealConditions",
        "expectDefaults",
        // only external declarations, and a text can name only those that are there
        "checkContents",
        "checkCallbacks",
        "bindProviders",
        // A generated function has no paired host and device declarations.
        "checkPairedBodies",
        "executorType",
        // only files and modules, and a text is neither
        "Components.constructor",
        "constructors",
        "compareForms",
        "Forms.members",
        "Forms.fields",
        "Bindings.constructor",
        "driverFile",
        "compareValues",
        "FixedValues.members",
        "exportedConstants",
        "lines",
        // only constants of a module
        "Initializers.number",
        "Order.types",
        "Order.initializers",
        "PrivateGroup.constructor",
        "PrivateGroup.count",
    ],
    originalSourcesOnly: [
        // Import spellings and comments are taken only from original files.
        // A generated function adds no module alias.
        "publishImports",
        "publishComments",
        // choose dependencies of the supplied modules and automatic imports before checking bodies. A generated
        // function cannot add an import
        "Discovery.activeUses",
        // the module that the project names for a regular expression literal is found with the other modules
        "Discovery.closeSlashes",
        // the module directives `attr(...)` of the files. A generated function has no module directive of its own.
        // Their constant arguments are read after the last round
        "requestsOf",
        // whether some source has a name behind a point. A target was asked for these names, and never for one that
        // only a text has
        "asked",
    ],
    beforeFirstText: [
        // the facts about the functions of the AST
        "stateLanguage",
    ],
    growingTableSize: [
        "bindProject",
        "HeaderTasks.constructor",
        "HeaderTasks.extend",
        "HeaderTasks.taskCount",
        "HeaderTasks.needsEvaluation",
        "HeaderTasks.argumentCount",
        "Execution.start",
    ],
    originalClassConstants: [
        // The uses of the original class constants determine which declarations need a class application.
        "Associations.collect",
    ],
    eachRound: [
        // the places of `code` without a function and the static quantities needed before projecting calls
        "waitingIn",
        // starts at the constants and the current question only. Leave all other definitions, including those from
        // generated text, to the project walk
        "Early.prerequisites",
    ],
};

const folders = ["names", "signatures", "typing", "program"];
const asks = [
    /(?:^|\.)bindings(?:\(\))?\.count\(\)$/,
    /(?:^|\.)(?:syntax(?:\(\))?|tree)\.count\(\)$/,
    /\.(?:definitionCount|nameCount|fileCount|formEnd|taskCount|argumentCount|applicationCount)\(\)$/,
    /(?:^|\.)(?:syntax(?:\(\))?|tree)\.modules(?:\(\))?$/,
    /\bkinds\.applications$/,
];

// A class can hold such a table itself: the tasks of the headers, the constants of the modules, the checked bodies.
const held = new Map([
    ["HeaderTasks", "inputs.count()"],
    ["Order", "inputs.count()"],
    ["PrivateGroup", "inputs.count()"],
    ["Sources", "this.marked.count()"],
    ["Execution", "this.requests.end()"],
]);

function owner(node: ts.Node): string {
    const parts: string[] = [];
    for (let up: ts.Node | undefined = node; up; up = up.parent) {
        if (ts.isConstructorDeclaration(up)) {
            parts.unshift("constructor");
        } else if (
            (ts.isMethodDeclaration(up) || ts.isFunctionDeclaration(up) || ts.isClassDeclaration(up)) &&
            up.name
        ) {
            parts.unshift(up.name.getText());
        }
    }
    return parts.join(".");
}

function asking(name: string, source: string): Set<string> {
    const tree = ts.createSourceFile(name, source, ts.ScriptTarget.ESNext, true);
    const found = new Set<string>();
    function visit(node: ts.Node): void {
        if (ts.isCallExpression(node) || ts.isPropertyAccessExpression(node)) {
            const text = node.getText(),
                place = owner(node);
            if (
                asks.some(row => row.test(text)) ||
                held.get(place.split(".")[0] ?? "") === text.replace(/^this\.(?=inputs)/, "")
            ) {
                found.add(place);
            }
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return found;
}

test("a check that runs once over the project has a decision for the functions out of texts", () => {
    const found = new Set<string>();
    for (const folder of folders) {
        for (const file of readdirSync("src/" + folder, { encoding: "utf8", recursive: true }).filter(name =>
            name.endsWith(".ts"),
        )) {
            for (const name of asking(file, readFileSync("src/" + folder + "/" + file, "utf8"))) {
                found.add(name);
            }
        }
    }
    const decided = Object.values(decisions).flat();
    assert.equal(new Set(decided).size, decided.length, "a function has two decisions");
    assert.deepEqual(
        [[...found].filter(name => !decided.includes(name)).sort(), decided.filter(name => !found.has(name)).sort()],
        [[], []],
        "functions without a decision, and decisions about a function that does not ask",
    );
});

test("the check finds each form of such a question", () => {
    for (const source of [
        "bindings.count()",
        "this.bindings.count()",
        "bindings.syntax().count()",
        "syntax.modules",
        "work.kinds.applications",
        "tasks.taskCount()",
    ]) {
        assert.deepEqual([...asking("a.ts", "class A { f(): void { g(" + source + "); } }")], ["A.f"], source);
    }
    assert.deepEqual(
        [
            ...asking(
                "a.ts",
                "class Order { f(): void { this.inputs.count(); } } class B { f(): void { this.inputs.count(); } }",
            ),
        ],
        ["Order.f"],
    );
    assert.deepEqual([...asking("a.ts", "function f(): void { rows.count(); }")], []);
});
