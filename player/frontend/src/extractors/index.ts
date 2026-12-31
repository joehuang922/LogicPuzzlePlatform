import { AnswerExtractor, PuzzleDefinition } from "../types/puzzle";
import { sudokuExtractor } from "./sudoku";
import { comboSudokuExtractor } from "./comboSudoku";
import { nurimazeExtractor } from "./nurimaze";
import { doubleChocoExtractor } from "./doubleChoco";
import { slitherlinkExtractor } from "./slitherlink";
import { nonogramExtractor } from "./nonogram";
import { masyuExtractor } from "./masyu";
import { pencilsExtractor } from "./pencils";
import { nuritwinExtractor } from "./nuritwin";
import { slalomExtractor } from "./slalom";
import { shakashakaExtractor } from "./shakashaka";
import { kakuroExtractor } from "./kakuro";
import { yajilinExtractor } from "./yajilin";
import { fillominoExtractor } from "./fillomino";
import { litsExtractor } from "./lits";
import { chocoBananaExtractor } from "./chocoBanana";
import { numberLinkExtractor } from "./numberLink";
import { akariExtractor } from "./akari";
import { hellGolfExtractor } from "./hellGolf";
import { tentaishowExtractor } from "./tentaishow";
import { heyawakeExtractor } from "./heyawake";
import { shikakuExtractor } from "./shikaku";
import { norinoriExtractor } from "./norinori";
import { nurikabeExtractor } from "./nurikabe";
import { rippleEffectExtractor } from "./rippleEffect";
import { hitoriExtractor } from "./hitori";
import { pictoLinkExtractor } from "./pictoLink";
import { kuralinExtractor } from "./kuralin";
import { unequalSudokuExtractor } from "./unequalSudoku";
import { jointSudokuExtractor } from "./jointSudoku";
import { calcSudokuExtractor } from "./calcSudoku";
import { framedSudokuExtractor } from "./framedSudoku";
import { arrowSudokuExtractor } from "./arrowSudoku";
import { diffOneSudokuExtractor } from "./diffOneSudoku";
import { zigzagSudokuExtractor } from "./zigzagSudoku";
import { diagonalSudokuExtractor } from "./diagonalSudoku";
import { chainSudokuExtractor } from "./chainSudoku";
import { cornerChainExtractor } from "./cornerChain";
import { sinkaminoExtractor } from "./sinkamino";
import { balanceLinkExtractor } from "./balanceLink";
import { lRingExtractor } from "./lRing";
import { perfectLRingExtractor } from "./perfectLRing";
import { doubleLRingExtractor } from "./doubleLRing";
import { mannequinGate2Extractor } from "./mannequinGate2";
import { hashiExtractor } from "./hashi";
import { skeletonPuzzleExtractor } from "./skeletonPuzzle";
import { numberSkeletonExtractor } from "./numberSkeleton";
import { balloonBoxExtractor } from "./balloonBox";
import { zebraRopeExtractor } from "./zebraRope";
import { whimsicalKnightExtractor } from "./whimsicalKnight";
import { ominoTreeExtractor } from "./ominoTree";
import { minusRoomExtractor } from "./minusRoom";
import { tilePaintExtractor } from "./tilePaint";
import { countryRoadExtractor } from "./countryRoad";
import { picturesqueMazeExtractor } from "./picturesqueMaze";
import { colorNonogramExtractor } from "./colorNonogram";
import { irregularNonogramExtractor } from "./irregularNonogram";
import { yajilixExtractor } from "./yajilix";
import { majorityYajilixExtractor } from "./majorityYajilix";
import { halfFullPaintExtractor } from "./halfFullPaint";
import { melonPieExtractor } from "./melonPie";
import { tetroChainKExtractor } from "./tetroChainK";
import { chainBlockExtractor } from "./chainBlock";
import { kurodokoExtractor } from "./kurodoko";
import { nikuzukeExtractor } from "./nikuzuke";
import { heyamaruExtractor } from "./heyamaru";
import { oreDangoExtractor } from "./oreDango";
import { threeWayRoadExtractor } from "./threeWayRoad";
import { dumbbellExtractor } from "./dumbbell";
import { dotPlateExtractor } from "./dotPlate";
import { staringArrows2Extractor } from "./staringArrows2";
import { fakeArrowExtractor } from "./fakeArrow";
import { blockKakuroExtractor } from "./blockKakuro";

const extractorRegistry = new Map<number, AnswerExtractor>();

function registerExtractor(extractor: AnswerExtractor) {
  extractorRegistry.set(extractor.puzzleType, extractor);
}

registerExtractor(sudokuExtractor);
registerExtractor(comboSudokuExtractor);
registerExtractor(nurimazeExtractor);
registerExtractor(doubleChocoExtractor);
registerExtractor(slitherlinkExtractor);
registerExtractor(nonogramExtractor);
registerExtractor(masyuExtractor);
registerExtractor(pencilsExtractor);
registerExtractor(nuritwinExtractor);
registerExtractor(slalomExtractor);
registerExtractor(shakashakaExtractor);
registerExtractor(kakuroExtractor);
registerExtractor(yajilinExtractor);
registerExtractor(fillominoExtractor);
registerExtractor(litsExtractor);
registerExtractor(chocoBananaExtractor);
registerExtractor(numberLinkExtractor);
registerExtractor(akariExtractor);
registerExtractor(hellGolfExtractor);
registerExtractor(tentaishowExtractor);
registerExtractor(heyawakeExtractor);
registerExtractor(shikakuExtractor);
registerExtractor(norinoriExtractor);
registerExtractor(nurikabeExtractor);
registerExtractor(rippleEffectExtractor);
registerExtractor(hitoriExtractor);
registerExtractor(pictoLinkExtractor);
registerExtractor(kuralinExtractor);
registerExtractor(unequalSudokuExtractor);
registerExtractor(jointSudokuExtractor);
registerExtractor(calcSudokuExtractor);
registerExtractor(framedSudokuExtractor);
registerExtractor(arrowSudokuExtractor);
registerExtractor(diffOneSudokuExtractor);
registerExtractor(zigzagSudokuExtractor);
registerExtractor(diagonalSudokuExtractor);
registerExtractor(chainSudokuExtractor);
registerExtractor(cornerChainExtractor);
registerExtractor(sinkaminoExtractor);
registerExtractor(balanceLinkExtractor);
registerExtractor(lRingExtractor);
registerExtractor(perfectLRingExtractor);
registerExtractor(doubleLRingExtractor);
registerExtractor(mannequinGate2Extractor);
registerExtractor(hashiExtractor);
registerExtractor(skeletonPuzzleExtractor);
registerExtractor(numberSkeletonExtractor);
registerExtractor(balloonBoxExtractor);
registerExtractor(zebraRopeExtractor);
registerExtractor(whimsicalKnightExtractor);
registerExtractor(ominoTreeExtractor);
registerExtractor(minusRoomExtractor);
registerExtractor(tilePaintExtractor);
registerExtractor(countryRoadExtractor);
registerExtractor(picturesqueMazeExtractor);
registerExtractor(irregularNonogramExtractor);
registerExtractor(colorNonogramExtractor);
registerExtractor(yajilixExtractor);
registerExtractor(majorityYajilixExtractor);
registerExtractor(halfFullPaintExtractor);
registerExtractor(melonPieExtractor);
registerExtractor(tetroChainKExtractor);
registerExtractor(chainBlockExtractor);
registerExtractor(kurodokoExtractor);
registerExtractor(nikuzukeExtractor);
registerExtractor(heyamaruExtractor);
registerExtractor(oreDangoExtractor);
registerExtractor(threeWayRoadExtractor);
registerExtractor(dumbbellExtractor);
registerExtractor(dotPlateExtractor);
registerExtractor(staringArrows2Extractor);
registerExtractor(fakeArrowExtractor);
registerExtractor(blockKakuroExtractor);

export function getExtractor(puzzleType: number): AnswerExtractor | undefined {
  return extractorRegistry.get(puzzleType);
}

export function extractAnswer(
  puzzle: PuzzleDefinition,
  userValues: Record<string, number>
): Record<string, unknown> {
  const extractor = extractorRegistry.get(puzzle.puzzleType);
  if (!extractor) {
    throw new Error(`No answer extractor for puzzle type ${puzzle.puzzleType}`);
  }
  return extractor.extract(puzzle, userValues);
}
