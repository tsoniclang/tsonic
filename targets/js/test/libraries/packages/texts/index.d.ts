export declare let count: number;
export declare const version: string;
export declare function increase(by?: number): void;
export declare function map(list: string[], call: (item: string, index: number) => string): string[];
export declare function longest(list: string[]): string | undefined;
export declare function later(milliseconds: number, value: string): Promise<string>;
export declare function failing(value: string): Promise<string>;
export declare function sum(bytes: Uint8Array): Promise<number>;
export declare function waiting(work: () => Promise<number>): Promise<number>;
export declare function split(text: string): Token[];
export interface Token { kind: string; text: string; at?: number }
export interface Settings { upper?: boolean; limit?: number }
export declare function show(token: Token, settings?: Settings): string;
export declare function compile(pattern: string): (text: string, from?: number) => boolean;
export interface Rule { name: string; accept(text: string): boolean }
export declare function rule(name: string): Rule;
export declare function check(rule: Rule, text: string): boolean;
