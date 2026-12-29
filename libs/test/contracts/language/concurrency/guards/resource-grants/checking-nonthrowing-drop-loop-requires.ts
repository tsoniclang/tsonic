import { Atomic } from "common:atomic";


        class Pending {
            flag: Atomic<boolean>;
            constructor() { this.flag = new Atomic<boolean>(true); }
            @drop end(this:mut<Pending>):void { while(this.flag.load()) {} }
        }export function main(): void {}