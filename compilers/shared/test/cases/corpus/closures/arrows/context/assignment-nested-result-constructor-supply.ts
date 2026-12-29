class Handler { constructor(callback:(input:int8)=>int8){} }
        export function main():void {
            let callback:()=>int8;
            callback = () => 17;
            callback();
            const factory:()=>()=>int8 = () => () => 17;
            new Handler(input => input);
        }