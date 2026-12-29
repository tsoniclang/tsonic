function choose(op:(b:boolean)=>boolean):boolean{return op(true);}function choose(op:(i:int32)=>int32):int32{return op(1);}
            function run():void {
                choose(input=>input+int32(1));
                choose(input=>!input);
                choose(input=>{while(true){return input+int32(1);}});
                choose(input=>{return true;});
            }export function main(): void {}