function take(test:()=>boolean):void{}
        function run():void{
            const task:(input:int32|null,flag:boolean)=>int32=(input,flag)=>{
                let x=input;
                if(x===null)return 0;
                for(take(()=>{return flag;});flag;take(()=>{return flag;})){
                    if(x===null)break;
                    x=null;
                }
                return 1;
            };
            {return;}
        }export function main(): void {}