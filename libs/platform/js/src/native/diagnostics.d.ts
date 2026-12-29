export declare class Fault {
    constructor(raw: number | string | null);
    kind(): number;
    code(): number | null;
    name(): string | null;
}
export declare function fault(error: Error): Fault | null;
export declare function claim(error: Error): boolean;
export declare function damaged(text: string): never;
export declare function stack(): string;
