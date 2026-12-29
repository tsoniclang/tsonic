import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const path = process.env.TSONIC_TEST_GRAPH;
if (!path) {
    throw Error("Set TSONIC_TEST_GRAPH to the checked producer host-graph.json");
}
const graph = JSON.parse(readFileSync(path, "utf8"));
const shapes = new Map(graph.shapes.map(row => [row.id, row]));

function alternatives(shape) {
    assert.equal(shape.family, "union");
    assert.equal(shape.parts.length, 2);
    const none = shape.parts.findIndex(part => shapes.get(part.type).family === "null");
    assert.notEqual(none, -1);
    return { none, some: 1 - none };
}

function entry(module, name) {
    const rows = graph.operations.filter(
        row => row.instance === "project" && row.module === module + ".ts" && row.name === name,
    );
    assert.equal(rows.length, 1, module + "." + name);
    return rows[0];
}

export function recordTag(module, name, first) {
    const shape = shapes.get(entry(module, name).result.type);
    assert.equal(shape.family, "union");
    const tag = shape.parts.findIndex(arm => shapes.get(arm.type).parts[0]?.name === first);
    assert(tag >= 0);
    return tag;
}

export function tags(module, name, input = null, field = null) {
    const row = entry(module, name);
    const part = input === null ? row.result : row.inputs[input];
    let shape = shapes.get(part.type);
    for (const key of field === null ? [] : [field].flat()) {
        if (shape.family === "union") {
            shape = shapes.get(shape.parts[alternatives(shape).some].type);
        }
        if (shape.family === "list") {
            shape = shapes.get(shape.parts[0].type);
        }
        shape = shapes.get(shape.parts.find(row => row.name === key).type);
    }
    return alternatives(shape);
}
