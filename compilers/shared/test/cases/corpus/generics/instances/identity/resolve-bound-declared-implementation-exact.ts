interface Show<U>{show(input:U):int32;}
class Row<U> implements Show<U>{show(value:U):int32{return 1;}}
class Other implements Show<boolean>{show(value:boolean):int32{return 2;}}
class View<T extends Show<U>,U>{render(item:T,argument:U):int32{return item.show(argument);}}
function start(v:View<Row<string>,string>,w:View<Other,boolean>,x:Row<string>,y:Other):void{
    v.render(x,"input");w.render(y,true);
}export function main(): void {}