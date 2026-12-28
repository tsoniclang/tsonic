import type { HostFailure } from "common:failure";

export declare function message(error: Error): string;
export declare function hostFailure(error: Error): HostFailure | null;
export declare function claim(error: mut<Error>): boolean;
export declare function damaged(message: string): never;
export declare function stack(): string;
