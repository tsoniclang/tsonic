function mutate(x:mut<int32>):void{x=1;}
        function identity<T>(x:T):void{}
        function run(input:mut<int32|null>,flag:boolean):void{
            if(input===null)return;
            while(flag){
                let y=input;
                identity(y);
                if(y!==null)mutate(y);
                input=null;
            }
        }export function main(): void {}