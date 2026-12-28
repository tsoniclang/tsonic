export class ChildProcess {
    private constructor();
    readonly killed: boolean;
    readonly exitCode: number | null;
    readonly signalCode: string | null;
    ref(): void;
    unref(): void;
}
