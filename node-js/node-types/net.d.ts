export function getDefaultAutoSelectFamily(): boolean;
export function getDefaultAutoSelectFamilyAttemptTimeout(): number;
export function setDefaultAutoSelectFamily(value: boolean): void;
export function setDefaultAutoSelectFamilyAttemptTimeout(value: number): void;
export class Server {
    protected constructor();
    listen(port: number, host?: string): this;
    listen(path: string): this;
}
export class Socket {
    protected constructor();
    ref(): this;
    unref(): this;
    setNoDelay(noDelay: boolean): this;
    setKeepAlive(enable: boolean, initialDelay: number): this;
    setTimeout(milliseconds: number): this;
}
