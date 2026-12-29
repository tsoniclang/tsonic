export declare class Engine {
    constructor(pattern: string, flags: string);
    test(text: string): boolean;
    search(text: string, from: number): bigint[] | null;
}
export declare function test(pattern: string, flags: string, text: string): boolean;
export declare function search(pattern: string, flags: string, text: string, from: number): bigint[] | null;
