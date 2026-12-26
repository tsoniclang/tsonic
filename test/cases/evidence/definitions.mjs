// Generate the observations and their required names from the same compiler definitions.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";

const source = new URL("../../../src/", import.meta.url);
const read = file => readFileSync(new URL(file + ".ts", source), "utf8");
const operations = readdirSync(new URL("core/operations/", source)).filter(name => name.endsWith(".ts"))
    .map(name => "core/operations/" + name.slice(0, -3)).sort();
const domains = "types/domains/domains";

function readDefinitions(extra) {
    const classes = new Map(), unions = new Map(), kinds = [], conversions = [];
    for (const file of [...operations, "syntax/nodes/statement", "types/rows/type-rows", domains]) {
        const text = read(file) + (file === domains ? extra : "");
        const tree = ts.createSourceFile(file + ".ts", text, ts.ScriptTarget.Latest);
        assert.equal(tree.parseDiagnostics.length, 0, file);
        for (const row of tree.statements) {
            if (ts.isClassDeclaration(row)) classes.set(row.name.text, file);
            if (ts.isTypeAliasDeclaration(row) && ts.isUnionTypeNode(row.type)) {
                unions.set(row.name.text, row.type.types.map(part => part.getText(tree)));
            }
            if (file !== domains || !ts.isVariableStatement(row)) continue;
            for (const { name, initializer } of row.declarationList.declarations) {
                if (!initializer || !ts.isNewExpression(initializer)) continue;
                if (initializer.expression.text === "Kind") kinds.push(name.text);
                if (initializer.expression.text === "ConversionRule") {
                    assert.ok(ts.isStringLiteral(initializer.arguments[0]));
                    conversions.push(initializer.arguments[0].text);
                }
            }
        }
    }
    return { classes, unions, kinds, conversions };
}

function formDefinitions(classes, unions, kinds, conversions) {
    function members(name) {
        if (unions.has(name)) return unions.get(name).flatMap(members);
        assert.ok(classes.has(name), "No definition of " + name);
        return [name];
    }
    const imports = new Map(), required = new Set();
    function use(file, name) {
        if (!imports.has(file)) imports.set(file, new Set());
        imports.get(file).add(name);
    }
    function requireAll(group, names) {
        assert.ok(names.length > 0, group);
        for (const name of names) {
            const key = group + "/" + name;
            assert.ok(!required.has(key), "Repeated " + key);
            required.add(key);
        }
    }
    function choices(group, variable, names) {
        requireAll(group, names);
        return names.map(name => {
            use(classes.get(name), name);
            return '        if (is<' + name + '>(' + variable + ')) appendRow(result, "' + group + '/' + name + '");';
        });
    }
    const code = [];
    for (const [group, field] of [["Operation", "operations"], ["Statement", "statements"], ["Exit", "exits"], ["Type", "types"]]) {
        code.push("    for (let i: uint32 = 0; i < rowCount(rows." + field + "); i += 1) {",
            "        const item = rowAt(rows." + field + ", i);",
            ...choices(group, group === "Type" ? "item.shape" : "item", members(group)));
        if (group === "Type") {
            requireAll("Kind", kinds);
            code.push("        const kind = item.kind();");
            for (const name of kinds) {
                use(domains, name);
                code.push('        if (kind.same(' + name + ')) appendRow(result, "Kind/' + name + '");');
            }
        }
        code.push("    }");
    }
    requireAll("Conversion", conversions);
    code.push("    for (let i: uint32 = 0; i < rowCount(rows.conversions); i += 1) {",
        "        const value = rowAt(rows.conversions, i);",
        ...conversions.map(name => '        if (value === "' + name + '") appendRow(result, "Conversion/' + name + '");'), "    }");
    // Part 0 excludes these operations from a published program. Part 12 distinguishes a value from a type-level argument.
    for (const name of ["Operation/OpenCompute", "Operation/Quoted", "Type/Variable", "Type/SelfType", "Type/Application", "Type/Wildcard",
        "Type/ConstructorType", "Type/StaticValue", "Type/StaticCalculation",
        "Kind/kindVariable", "Kind/kindSelf", "Kind/kindApplication", "Kind/kindWildcard",
        "Kind/kindTypeConstructor", "Kind/kindStaticValue"]) assert.ok(required.delete(name), "Obsolete distinction for " + name);
    return { code, imports, required };
}

// The additional text is used only by the negative control.
export function definitions(extra = "") {
    const { classes, unions, kinds, conversions } = readDefinitions(extra);
    const { code, imports, required } = formDefinitions(classes, unions, kinds, conversions);
    const text = [
        'import { is, move, type uint32 } from "../../src/platform/core.js";',
        'import { appendRow, createList, type List, rowAt, rowCount } from "../../src/platform/list.js";',
        'import type { Observations } from "../../test/cases/evidence/reached.tsonic.js";',
        ...[...imports].map(([file, names]) => 'import { ' + [...names].join(", ") + ' } from "../../src/' + file + '.js";'),
        "export function forms(rows: Observations): List<string> {",
        "    let result = createList<string>();", ...code, "    return move(result);", "}",
    ].join("\n");
    return { text, required };
}
