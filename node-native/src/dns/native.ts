export {
    createResolverNative, currentResolver, defaultOrder, setOrder, resolverSetLocalAddressNative,
    resolverSetServersNative, beginQuery, complete, listenForCancel, interestCount, readiness, advance,
    checkAnswer, answerCount, answerKind, answerTtl, answerText, answerNumber, answerAddress, answerEntries,
    answerBytes, ResolverRef, Query
} from "platform:dns/native";
