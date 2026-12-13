import { PuzzleDefinition } from "../types/puzzle";
import { computeSudokuProgress } from "./sudoku";
import { computeComboSudokuProgress } from "./comboSudoku";
import { computeNurimazeProgress } from "./nurimaze";
import { computeDoubleChocoProgress } from "./doubleChoco";
import { computeSlitherlinkProgress } from "./slitherlink";
import { computeNonogramProgress } from "./nonogram";
import { computeMasyuProgress } from "./masyu";
import { computePencilsProgress } from "./pencils";
import { computeNuritwinProgress } from "./nuritwin";
import { computeSlalomProgress } from "./slalom";
import { computeShakashakaProgress } from "./shakashaka";
import { computeKakuroProgress } from "./kakuro";
import { computeYajilinProgress } from "./yajilin";
import { computeFillominoProgress } from "./fillomino";
import { computeLitsProgress } from "./lits";
import { computeChocoBananaProgress } from "./chocoBanana";
import { computeNumberLinkProgress } from "./numberLink";
import { computeAkariProgress } from "./akari";
import { computeHellGolfProgress } from "./hellGolf";
import { computeTentaishowProgress } from "./tentaishow";
import { computeHeyawakeProgress } from "./heyawake";
import { computeShikakuProgress } from "./shikaku";
import { computeNorinoriProgress } from "./norinori";
import { computeNurikabeProgress } from "./nurikabe";
import { computeRippleEffectProgress } from "./rippleEffect";
import { computeHitoriProgress } from "./hitori";
import { computePictoLinkProgress } from "./pictoLink";
import { computeKuralinProgress } from "./kuralin";
import { computeUnequalSudokuProgress } from "./unequalSudoku";
import { computeZigzagSudokuProgress } from "./zigzagSudoku";
import { computeDiagonalSudokuProgress } from "./diagonalSudoku";
import { computeChainSudokuProgress } from "./chainSudoku";
import { computeCornerChainProgress } from "./cornerChain";
import { computeSinkaminoProgress } from "./sinkamino";
import { computeBalanceLinkProgress } from "./balanceLink";
import { computeLRingProgress } from "./lRing";
import { computePerfectLRingProgress } from "./perfectLRing";
import { computeMannequinGate2Progress } from "./mannequinGate2";
import { computeHashiProgress } from "./hashi";
import { computeSkeletonPuzzleProgress } from "./skeletonPuzzle";
import { computeZebraRopeProgress } from "./zebraRope";
import { computeWhimsicalKnightProgress } from "./whimsicalKnight";
import { computeOminoTreeProgress } from "./ominoTree";
import { computeMinusRoomProgress } from "./minusRoom";
import { computeTilePaintProgress } from "./tilePaint";
import { computeCountryRoadProgress } from "./countryRoad";
import { computePicturesqueMazeProgress } from "./picturesqueMaze";
import { computeIrregularNonogramProgress } from "./irregularNonogram";
import { computeYajilixProgress } from "./yajilix";
import { computeMajorityYajilixProgress } from "./majorityYajilix";
import { computeHalfFullPaintProgress } from "./halfFullPaint";
import { computeMelonPieProgress } from "./melonPie";
import { computeTetroChainKProgress } from "./tetroChainK";
import { computeChainBlockProgress } from "./chainBlock";
import { computeNikuzukeProgress } from "./nikuzuke";
import { computeHeyamaruProgress } from "./heyamaru";
import { computeOreDangoProgress } from "./oreDango";
import { computeThreeWayRoadProgress } from "./threeWayRoad";
import { computeDumbbellProgress } from "./dumbbell";
import { computeDotPlateProgress } from "./dotPlate";
import { computeStaringArrows2Progress } from "./staringArrows2";
import { computeFakeArrowProgress } from "./fakeArrow";
import { computeBlockKakuroProgress } from "./blockKakuro";

export interface ProgressCalculator {
  puzzleType: number;
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number;
}

const progressRegistry = new Map<number, ProgressCalculator>();

function register(calc: ProgressCalculator) {
  progressRegistry.set(calc.puzzleType, calc);
}

register(computeSudokuProgress);
register(computeComboSudokuProgress);
register(computeNurimazeProgress);
register(computeDoubleChocoProgress);
register(computeSlitherlinkProgress);
register(computeNonogramProgress);
register(computeMasyuProgress);
register(computePencilsProgress);
register(computeNuritwinProgress);
register(computeSlalomProgress);
register(computeShakashakaProgress);
register(computeKakuroProgress);
register(computeYajilinProgress);
register(computeFillominoProgress);
register(computeLitsProgress);
register(computeChocoBananaProgress);
register(computeNumberLinkProgress);
register(computeAkariProgress);
register(computeHellGolfProgress);
register(computeTentaishowProgress);
register(computeHeyawakeProgress);
register(computeShikakuProgress);
register(computeNorinoriProgress);
register(computeNurikabeProgress);
register(computeRippleEffectProgress);
register(computeHitoriProgress);
register(computePictoLinkProgress);
register(computeKuralinProgress);
register(computeUnequalSudokuProgress);
register(computeZigzagSudokuProgress);
register(computeDiagonalSudokuProgress);
register(computeChainSudokuProgress);
register(computeCornerChainProgress);
register(computeSinkaminoProgress);
register(computeBalanceLinkProgress);
register(computeLRingProgress);
register(computePerfectLRingProgress);
register(computeMannequinGate2Progress);
register(computeHashiProgress);
register(computeSkeletonPuzzleProgress);
register(computeZebraRopeProgress);
register(computeWhimsicalKnightProgress);
register(computeOminoTreeProgress);
register(computeMinusRoomProgress);
register(computeTilePaintProgress);
register(computeCountryRoadProgress);
register(computePicturesqueMazeProgress);
register(computeIrregularNonogramProgress);
register(computeYajilixProgress);
register(computeMajorityYajilixProgress);
register(computeHalfFullPaintProgress);
register(computeMelonPieProgress);
register(computeTetroChainKProgress);
register(computeChainBlockProgress);
register(computeNikuzukeProgress);
register(computeHeyamaruProgress);
register(computeOreDangoProgress);
register(computeThreeWayRoadProgress);
register(computeDumbbellProgress);
register(computeDotPlateProgress);
register(computeStaringArrows2Progress);
register(computeFakeArrowProgress);
register(computeBlockKakuroProgress);

export function computeProgress(
  puzzle: PuzzleDefinition,
  userValues: Record<string, number>
): number {
  const calc = progressRegistry.get(puzzle.puzzleType);
  if (!calc) return 0;
  return calc.compute(puzzle, userValues);
}
