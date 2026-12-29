import { Arc } from "common:arc";


    class Ticket { @finish end(this:owned<Ticket>):void {} }
    function create():void { new Arc<Ticket>(new Ticket()); }export function main(): void {}