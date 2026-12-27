export declare function local():void;

        function close():void { try { local(); } catch (e) {} }
        class Handle { @drop release(this:mut<Handle>):void { close(); } }
        function send<T extends Sendable>(x:T):void {}
        function f(h:Handle):void { send<Handle>(h); }export function main(): void {}