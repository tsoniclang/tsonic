function run(flag:boolean):void {
        let value:int32 = 1;
        while(flag) {
            const task=():int32=>{ for(;;){break;} return comptime(later()); };
            value=2;
            move(value);
            task();
        }
        { true; }
    }
    function later():int32 {return 7;}export function main(): void {}