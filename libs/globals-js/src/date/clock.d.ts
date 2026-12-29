export declare class Clock {
    constructor(milliseconds: number);
    static now(): number;
    getDate(): number;
    getUTCDate(): number;
    getHours(): number;
    getUTCHours(): number;
    getMinutes(): number;
    getUTCMinutes(): number;
    getSeconds(): number;
    getUTCSeconds(): number;
    toString(): string;
    toDateString(): string;
    toTimeString(): string;
}

export function localInstant(localMilliseconds: number): number;
