import type { MemberSelectionKey, ParseTir, PrintTir, TirOperationsOf, VerifyTir, VerifyTirModule } from "./contract.js";
import type { IsLayoutOperandBody, LayoutArgumentSlots, LayoutBindingOf, LayoutObservationOf, RawValueTypeOf } from "./contract.js";
import type { AdmitDefaultInitializer, BodyOccurrenceSlots, ChapterStatementSyntax, ChapterSyntaxSlots, DefaultInitializerSlot, DefaultInitializerSyntax, IndexChapterSyntax, ReadChapterSyntaxSlot, TirBodySyntaxOf } from "./contract.js";
import { admitDefaultInitializer as admitInitializer, bodyOccurrenceSlots as occurrenceSlots,
  chapterStatementSyntax as statementSyntax, chapterSyntaxSlots as chapterSlots, chapterTransportSlots as transportSlots,
  defaultInitializerSlot as initializerSlot, isLayoutOperandBody as layoutOperandBody,
  defaultInitializerSyntax as initializerSyntax, indexChapterSyntax as indexChapter,
  layoutArgumentSlots as argumentSlots, layoutBindingOf as layoutBinding, layoutObservationOf as layoutObservation, rawValueTypeOf as rawValueType,
  readChapterSyntaxSlot as readChapterSlot, tirBodySyntaxOf as bodySyntaxOf } from "./chapter-syntax.js";
import { parseTypedBody } from "./parse.js";
import { printTypedBody } from "./print.js";
import { selectionKey } from "./selection-key.js";
import type { CallArgumentOperation, ClassConstructionOf, TupleArrayElementOperation, VisitConstructionPlacements } from "./contract.js";
import { callArgumentOperation as argumentOperation } from "./argument-operation.js";
import type { ForwardedOverloadOf, SameForwardedFormalResult, SynchronousForwardingOf } from "./contract.js";
import { forwardedOverloadOf as forwardedOverload, sameForwardedFormalResult as sameForwardedResult,
  synchronousForwardingOf as forwardingOf } from "./forwarding-result.js";
import { classConstructionOf as constructionOf, visitConstructionPlacements as constructionPlacements } from "./class-construction.js";
import { tupleArrayElementOperation as arrayElementOperation } from "./verify-applications.js";
import { tirOperationsOf as operationsOf, verifyTypedBody, verifyTypedModule } from "./verify.js";

export const printTir: PrintTir = printTypedBody;
export const parseTir: ParseTir = parseTypedBody;
export const layoutArgumentSlots: LayoutArgumentSlots = argumentSlots;
export const verifyTir: VerifyTir = verifyTypedBody;
export const verifyTirModule: VerifyTirModule = verifyTypedModule;
export const memberSelectionKey: MemberSelectionKey = selectionKey;
export const tirOperationsOf: TirOperationsOf = operationsOf;
export const visitConstructionPlacements: VisitConstructionPlacements = constructionPlacements;
export const classConstructionOf: ClassConstructionOf = constructionOf;
export const chapterSyntaxSlots: ChapterSyntaxSlots = chapterSlots;
export const chapterTransportSlots: ChapterSyntaxSlots = transportSlots;
export const isLayoutOperandBody: IsLayoutOperandBody = layoutOperandBody;
export const tirBodySyntaxOf: TirBodySyntaxOf = bodySyntaxOf;
export const indexChapterSyntax: IndexChapterSyntax = indexChapter;
export const bodyOccurrenceSlots: BodyOccurrenceSlots = occurrenceSlots;
export const readChapterSyntaxSlot: ReadChapterSyntaxSlot = readChapterSlot;
export const chapterStatementSyntax: ChapterStatementSyntax = statementSyntax;
export const admitDefaultInitializer: AdmitDefaultInitializer = admitInitializer;
export const defaultInitializerSlot: DefaultInitializerSlot = initializerSlot;
export const defaultInitializerSyntax: DefaultInitializerSyntax = initializerSyntax;
export const layoutBindingOf: LayoutBindingOf = layoutBinding;
export const layoutObservationOf: LayoutObservationOf = layoutObservation;
export const rawValueTypeOf: RawValueTypeOf = rawValueType;
export const callArgumentOperation: CallArgumentOperation = argumentOperation;
export const synchronousForwardingOf: SynchronousForwardingOf = forwardingOf;
export const forwardedOverloadOf: ForwardedOverloadOf = forwardedOverload;
export const sameForwardedFormalResult: SameForwardedFormalResult = sameForwardedResult;
export const tupleArrayElementOperation: TupleArrayElementOperation = arrayElementOperation;
