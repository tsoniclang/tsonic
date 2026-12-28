import type { HostFailure } from "./failure";

export declare function hostFailure(e: Error): HostFailure | null;
export declare function claim(error: mut<Error>): boolean;
export declare function damaged(message: string): never;
