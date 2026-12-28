import { test } from "node:test";
import { exercise } from "../support/project.mjs";
import { built } from "../support/packages.mjs";

// Ways to write a type that well-known packages of npm use. Each package here is small and does what it says.

const run = (types, code, source, check) => exercise(built({ sample: { types, code } }, source, ["all"]), check);
const settled = "api.all()";

test("a type that TypeScript computes from a type parameter has a form", () => run(`
    type If<Yes, No, Valid extends boolean> = Valid extends true ? Yes : Valid extends false ? No : Yes | No;
    export declare class Moment<Valid extends boolean = true | false> { text(): If<string, null, Valid>; static at(ok: boolean): Moment; }
    export declare function side<T extends object>(value: T): T extends string[] ? string : number;
    export interface Answer<T extends string = "none"> { code(): number; label(): T }
    export declare function request<T extends string = "none">(url: string): Promise<Answer<T>>;
    export declare function same<T = string>(text: string): NoInfer<T>;`, `
    export class Moment { constructor(ok) { this.ok = ok; } text() { return this.ok ? "now" : null; } static at(ok) { return new Moment(ok); } }
    export const side = value => Array.isArray(value) ? "list" : 1;
    export const request = async url => ({ code: () => url.length, label: () => "none" });
    export const same = text => text + text;`, `
    import { Moment, request, same } from "sample";
    export async function all(): Task<string> { const answer = await request("abc"); return \`\${Moment.at(true).text() ?? "null"} \${Moment.at(false).text() ?? "null"} \${answer.code()} \${answer.label()} \${same("a")}\`; }`,
`assert.equal(await ${settled}, "now null 3 none aa");`));

test("a value that is there or comes later is a task", () => run(`
    export declare function parse(text: string): string | Promise<string>;
    export declare function done(text: string): void | Promise<void>;
    export interface Reading extends Promise<string> { text(): Later }
    export type Later = Promise<string> & { upper(): Later };
    export declare function read(): Reading;
    export declare function original(value: Reading): Promise<string>;
    export declare function result(value: Later): Promise<string>;`, `
    export const parse = text => text === "now" ? "at once" : new Promise(give => setTimeout(() => give("later"), 1));
    export const done = () => undefined;
    const later = text => Object.assign(Promise.resolve(text), { upper: () => later(text.toUpperCase()) });
    export const original = value => value, result = value => value;
    export const read = () => Object.assign(Promise.resolve("read"), { text: () => later("text") });`, `
    import { done, parse, read, original, result } from "sample";
    export async function all(): Task<string> {
        await done("x"); const one = await parse("now"); const two = await parse("no"); const three = await original(read()); const four = await result(read().text().upper());
        return \`\${one} \${two} \${three} \${four}\`; }`,
`assert.equal(await ${settled}, "at once later read TEXT");`));

test("a list and a text are given for types that only read them", () => run(`
    type List<T> = ArrayLike<T>;
    export declare function chunk<T>(list: List<T> | null | undefined, size?: number): T[][];
    export declare function count(items: Iterable<string>): number;`, `
    export const chunk = (list, size = 1) => Array.from({ length: Math.ceil(list.length / size) }, (_, at) => Array.from(list).slice(at * size, (at + 1) * size));
    export const count = items => [...items].length;`, `
    import { chunk, count } from "sample";
    export function all(): string { const list = ["a", "b", "c"]; const parts = chunk(list, 2); return \`\${parts.count} \${chunk(list).count} \${count(list)} \${count("four")}\`; }`,
'assert.equal(api.all(), "2 3 3 4");'));

test("what no value of a program can be does not refuse a call", () => run(`
    export declare function get(key: string | Buffer): string;
    export declare function on(event: symbol, call: () => void): string;
    export declare function on(event: string, call: () => void): string;
    export interface Stream { pipe(): void; submit(): void }
    export declare function query<T extends Stream>(stream: T): T;
    export declare function query<I = unknown[]>(config: { text: string; values?: I }): number;
    export declare function query<I = unknown[]>(text: string | { text: string; values?: I }): string;
    export declare function route<H extends (path: string) => void>(first: H & Function, second: H): string;
    export declare function route<P extends string>(path: P, call: (path: P) => void): string;`, `
    export const get = key => "got " + key;
    export const on = (event, call) => { call(); return "on " + event; };
    export const query = text => "asked " + text;
    export const route = (path, call) => { call(path); return "at " + path; };`, `
    import { get, on, query, route } from "sample";
    export function all(): string { return \`\${get("a")}, \${on("b", () => { })}, \${query("c")}, \${route("d", path => { })}\`; }`,
'assert.equal(api.all(), "got a, on b, asked c, at d");'));

test("a call with a text means the first signature that takes every text", () => run(`
    type Rest<T, Found extends unknown[] = []> = T extends \`\${infer _}%s\${infer More}\` ? Rest<More, [...Found, unknown]> : Found;
    export interface Log { <M extends string = string>(message: M, ...rest: Rest<M>): string; <T, M extends string = string>(value: [T] extends [object] ? T & {} : T, message?: T extends string ? never : M, ...rest: Rest<M> | []): string }
    export interface Logger { info: Log }
    export declare function logger(): Logger;`, `
    export const logger = () => ({ info: message => "log " + message });`, `
    import { logger } from "sample";
    export function all(): string { return logger().info("a"); }`,
'assert.equal(api.all(), "log a");'));

test("options take other texts beside their list, and leave out fields with any name", () => run(`
    type Known<T extends string> = T | (Pick<string, never> & { _?: never | undefined });
    export interface Options { parser: Known<"babel" | "css">; kind?: "a" | (string & {}); wide?: number; [name: string]: unknown }
    export declare function format(text: string, options?: Partial<Options>): string;`, `
    export const format = (text, options = {}) => text + JSON.stringify(options);`, `
    import { format, format_options } from "sample";
    export function all(): string { let options = new format_options(); options.parser = "mine"; options.kind = "b"; options.wide = 3; return format("x", options); }`,
`assert.equal(api.all(), 'x{"parser":"mine","kind":"b","wide":3}');`));
