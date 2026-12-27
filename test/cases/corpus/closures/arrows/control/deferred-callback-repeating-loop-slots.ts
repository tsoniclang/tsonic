function take(test:()=>boolean):void{test();}
export function run(value:int32, active:boolean):int32{
    const task:(input:int32|null,flag:boolean)=>int32=(input,flag)=>{
        let x=input;
        if(x===null)return 0;
        for(take(()=>{return flag;});flag;take(()=>{return flag;})){
            if(x===null)break;
            x=null;
        }
        if(x===null)return 2;
        return 1;
    };
    return task(value,active);
}