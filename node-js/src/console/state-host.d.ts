export declare class ConsoleState {
    constructor();
    depth(): number;
    setDepth(value: number): void;
    count(label: string): string | null;
    setCount(label: string, value: string): void;
    start(label: string): string | null;
    setStart(label: string, value: string | null): void;
}
export declare function defaultState(): ConsoleState;
