export class Store {
    static most = 8;
    static named(name) { return new Store(name); }
    values = new Map();
    label = undefined;
    constructor(first) { if (first !== undefined) this.values.set("first", first); }
    get size() { return this.values.size; }
    set(key, value) { this.values.set(key, value); return this; }
    get(key) { return this.values.get(key); }
    each(call) { this.values.forEach((value, key) => call(value, key)); }
}
export let count = 0;
export const version = "2.1.0";
export function increase(by = 1) { count += by; }
export const map = (list, call) => list.map(call);
export const longest = list => list.toSorted((a, b) => b.length - a.length)[0];
export const later = (milliseconds, value) => new Promise(resolve => setTimeout(resolve, milliseconds, value));
export async function failing(value) { throw value; }
export const split = text => Array.from(text.matchAll(/ +|[^ ]+/g), found => ({ kind: found[0][0] === " " ? "space" : "word", text: found[0], at: found.index }));
export function show(token, settings) {
    const text = "at" in token ? token.text + "@" + token.at : token.text;
    return settings?.upper ? text.toUpperCase().slice(0, settings.limit) : text;
}
export function read(text, options) {
    if (options?.as === "bytes") return Buffer.from(text);
    return options?.upper ? text.toUpperCase() : text;
}
export async function sum(bytes) { return bytes.reduce((a, b) => a + b, 0); }
export const waiting = async work => await work() + 1;
export const compile = pattern => (text, from = 0) => text.includes(pattern, from);
export const rule = name => ({ name, accept: text => text.includes(name) });
export const check = (rule, text) => rule.accept(text);
