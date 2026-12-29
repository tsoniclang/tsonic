class Ticket{}
        function relay<T>(value:owned<T>):T{return move(value);}
        export function main():void{
            relay<Ticket>(new Ticket());
            const item=new Ticket();
            relay<Ticket>(move(item));
        }