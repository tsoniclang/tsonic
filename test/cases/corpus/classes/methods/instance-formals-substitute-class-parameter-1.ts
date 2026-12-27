class Box<T> {
        shadow<T>(v:T):void{}
        same(this:Box<T>, v:T):void{}
        static same(v:string):void{}
    }function via(b:Box<boolean>):void{(b).same(true);(Box).same('x');}export function main(): void {}