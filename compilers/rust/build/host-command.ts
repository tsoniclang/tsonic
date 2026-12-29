// Staged beside the command and the selected reader for a private service build.
import { listed, quoted } from "@command/output/json";
import { run } from "@command/run";
import { List, rowAt, rowCount } from "@platform/list";
import type { FailurePlan } from "@program/targets/selection/failure";
import type { Program } from "@program/rows/program";
import { argv, exit } from "node:process";
import { checkedAliases, checkedOperations, checkedShape, NamedShape, Operation, Part, Shape } from "./reader";
import { Rust } from "./target";

class Graph {
    queue: uint32[];
    private seen: Set<uint32>;

    constructor() {
        this.queue = [];
        this.seen = new Set<uint32>();
    }

    include(this: mut<Graph>, id: uint32): void {
        if (this.seen.add(id)) {
            this.queue.add(id);
        }
    }

    alias(this: mut<Graph>, value: NamedShape): string {
        this.include(value.type);
        return `{"instance":${quoted(value.instance)},"module":${quoted(value.module)},"name":${quoted(value.name)},"type":${value.type}}`;
    }

    private part(this: mut<Graph>, value: Part): string {
        this.include(value.type);
        return `{"name":${quoted(value.name)},"type":${value.type},"mode":${quoted(value.mode)},"restricted":${value.restricted ? "true" : "false"}}`;
    }

    private parts(this: mut<Graph>, values: List<Part>): string {
        let parts: string[] = [];
        for (let i: uint32 = 0; i < rowCount(values); i += 1) {
            parts.add(this.part(rowAt(values, i)));
        }
        return listed(parts);
    }

    operation(this: mut<Graph>, value: Operation): string {
        const identity = `"instance":${quoted(value.instance)},"module":${quoted(value.module)},"name":${quoted(value.name)}`;
        const body = `"source":${value.source},"body":${value.body},"receiver":${value.receiver ? "true" : "false"},"fails":${value.fails ? "true" : "false"}`;
        const inputs = this.parts(value.inputs);
        const result = this.part(value.result);
        return `{${identity},${body},"inputs":${inputs},"result":${result}}`;
    }

    shape(this: mut<Graph>, value: Shape): string {
        const extent = value.extent;
        const length = extent === null ? "null" : `${extent}`;
        const identity = `"id":${value.id},"family":${quoted(value.family)},"label":${quoted(value.label)}`;
        const parts = this.parts(value.parts);
        return `{${identity},"open":${value.open ? "true" : "false"},"implicit":${value.implicit ? "true" : "false"},"extent":${length},"parts":${parts}}`;
    }
}

function failureOf(graph: mut<Graph>, plan: FailurePlan | null): string {
    if (plan === null) {
        return "null";
    }
    graph.include(plan.report.position);
    graph.include(plan.detail.position);
    let kinds: string[] = [];
    for (let i: uint32 = 0; i < plan.count(); i += 1) {
        const id = plan.kind(i).position;
        graph.include(id);
        kinds.add(`{"id":${id},"name":${quoted(plan.name(i))}}`);
    }
    const ids = `"factory":${plan.factory.position},"report":${plan.report.position},"detail":${plan.detail.position}`;
    return `{${ids},"kinds":${listed(kinds)}}`;
}

function project(program: Program, failure: FailurePlan | null): string {
    const entries = checkedOperations(program);
    let graph = new Graph();
    let operations: string[] = [];
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        operations.add(graph.operation(rowAt(entries, i)));
    }
    const names = checkedAliases(program);
    let aliases: string[] = [];
    for (let i: uint32 = 0; i < rowCount(names); i += 1) {
        aliases.add(graph.alias(rowAt(names, i)));
    }
    const plan = failureOf(graph, failure);
    let shapes: string[] = [];
    for (let i: uint32 = 0; i < graph.queue.count; i += 1) {
        const id = graph.queue[i];
        const shape = checkedShape(program, id);
        shapes.add(graph.shape(shape));
    }
    return `{"operations":${listed(operations)},"aliases":${listed(aliases)},"failurePlan":${plan},"shapes":${listed(shapes)}}\n`;
}

export function main(): void {
    let target = new Rust(project);
    const code = run(target, argv().slice(2));
    if (code !== 0) {
        exit(code);
    }
}
