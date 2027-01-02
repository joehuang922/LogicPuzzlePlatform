import { SatPlugin, SolverPlugin } from "./types";
import { sudokuPlugin } from "./plugins/sudoku";
import { kakuroPlugin } from "./plugins/kakuro";
import { blockKakuroPlugin } from "./plugins/block-kakuro";
import { litsPlugin } from "./plugins/lits";
import { slitherlinkPlugin } from "./plugins/slitherlink";
import { nonogramPlugin } from "./plugins/nonogram";
import { comboSudokuPlugin } from "./plugins/combo-sudoku";
import { nurimazePlugin } from "./plugins/nurimaze";
import { masyuPlugin } from "./plugins/masyu";
import { yajilinPlugin } from "./plugins/yajilin";
import { kuralinPlugin } from "./plugins/kuralin";
import { hellGolfPlugin } from "./plugins/hell-golf";
import { tentaishowPlugin } from "./plugins/tentaishow";
import { sinkaminoPlugin } from "./plugins/sinkamino";
import { ominoTreePlugin } from "./plugins/omino-tree";
import { numberSkeletonPlugin, skeletonPuzzlePlugin } from "./plugins/skeleton";
import { rippleEffectPlugin } from "./plugins/ripple-effect";
import { nuritwinPlugin } from "./plugins/nuritwin";
import { norinoriPlugin } from "./plugins/norinori";
import { hitoriPlugin } from "./plugins/hitori";
import { heyawakePlugin } from "./plugins/heyawake";
import { nurikabePlugin } from "./plugins/nurikabe";
import { cornerChainPlugin } from "./plugins/corner-chain";
import { akariPlugin } from "./plugins/akari";
import { fillominoPlugin } from "./plugins/fillomino";
import { pencilsPlugin } from "./plugins/pencils";
import { shikakuPlugin } from "./plugins/shikaku";
import { picturesqueMazePlugin } from "./plugins/picturesque-maze";
import { irregularNonogramPlugin } from "./plugins/irregular-nonogram";
import { colorNonogramPlugin } from "./plugins/color-nonogram";
import { zebraRopePlugin } from "./plugins/zebra-rope";
import { slalomPlugin } from "./plugins/slalom";
import { unequalSudokuPlugin } from "./plugins/unequal-sudoku";
import { pictoLinkPlugin } from "./plugins/picto-link";
import { tilePaintPlugin } from "./plugins/tile-paint";
import { shakashakaPlugin } from "./plugins/shakashaka";
import { numberLinkPlugin } from "./plugins/number-link";
import { balanceLinkPlugin } from "./plugins/balance-link";
import { lRingPlugin, perfectLRingPlugin } from "./plugins/l-ring";
import { tetroChainKPlugin } from "./plugins/tetro-chain-k";
import { balloonBoxPlugin } from "./plugins/balloon-box";
import { mannequinGate2Plugin } from "./plugins/mannequin-gate-2";
import { hashiPlugin } from "./plugins/hashi";
import { whimsicalKnightPlugin } from "./plugins/whimsical-knight";
import { melonPiePlugin } from "./plugins/melon-pie";
import { chainBlockPlugin } from "./plugins/chain-block";
import { kurodokoPlugin } from "./plugins/kurodoko";
import { sukoroPlugin } from "./plugins/sukoro";
import { yajisanKazusanPlugin } from "./plugins/yajisan-kazusan";
import { middleLoopPlugin } from "./plugins/middle-loop";
import { dotchiLoopPlugin } from "./plugins/dotchi-loop";
import { kinkonkanPlugin } from "./plugins/kinkonkan";
import { icebarnPlugin } from "./plugins/icebarn";
import { nikuzukePlugin } from "./plugins/nikuzuke";
import { heyamaruPlugin } from "./plugins/heyamaru";
import { threeWayRoadPlugin } from "./plugins/three-way-road";
import { dumbbellPlugin } from "./plugins/dumbbell";
import { oreDangoPlugin } from "./plugins/ore-dango";
import { dotPlatePlugin } from "./plugins/dot-plate";
import { staringArrows2Plugin } from "./plugins/staring-arrows-2";
import { fakeArrowPlugin } from "./plugins/fake-arrow";
import { doubleLRingPlugin } from "./plugins/double-l-ring";
import { countryRoadPlugin } from "./plugins/country-road";
import { halfFullPaintPlugin } from "./plugins/half-full-paint";
import { minusRoomPlugin } from "./plugins/minus-room";
import { majorityYajilixPlugin, yajilixPlugin } from "./plugins/yajilix";
import { chocoBananaPlugin } from "./plugins/choco-banana";
import { zigzagSudokuPlugin } from "./plugins/zigzag-sudoku";
import { diagonalSudokuPlugin } from "./plugins/diagonal-sudoku";
import { jointSudokuPlugin } from "./plugins/joint-sudoku";
import { calcSudokuPlugin } from "./plugins/calc-sudoku";
import { framedSudokuPlugin } from "./plugins/framed-sudoku";
import { arrowSudokuPlugin } from "./plugins/arrow-sudoku";
import { diffOneSudokuPlugin } from "./plugins/diff-one-sudoku";
import { doubleChocoPlugin } from "./plugins/double-choco";
import { chainSudokuPlugin } from "./plugins/chain-sudoku";

// A registered plugin with its type parameters erased. The registry is the boundary where
// per-type Canon/Board/Solution shapes meet the generic drivers, so `any` here is
// deliberate: the gate drives each plugin through its own model and serializer, which
// stay internally type-safe. (Plugins keep their precise types at their definition sites.)
type AnyPlugin = SolverPlugin<any, any, any> | (SatPlugin<any, any> & Partial<SolverPlugin<any, any, any>>);

// Registry keyed by puzzleType, mirroring player/frontend/src/progress/index.ts.
// A type with a registered plugin is gated (D8); others bypass until their plugin lands.
const registry = new Map<number, AnyPlugin>();

function register(plugin: AnyPlugin) {
  registry.set(plugin.puzzleType, plugin);
}

register(sudokuPlugin);
register(kakuroPlugin);
register(blockKakuroPlugin);
register(litsPlugin);
register(slitherlinkPlugin);
register(nonogramPlugin);
register(comboSudokuPlugin);
register(nurimazePlugin);
register(masyuPlugin);
register(yajilinPlugin);
register(kuralinPlugin);
register(hellGolfPlugin);
register(tentaishowPlugin);
register(sinkaminoPlugin);
register(ominoTreePlugin);
register(skeletonPuzzlePlugin);
register(numberSkeletonPlugin);
register(rippleEffectPlugin);
register(nuritwinPlugin);
register(norinoriPlugin);
register(hitoriPlugin);
register(heyawakePlugin);
register(nurikabePlugin);
register(cornerChainPlugin);
register(akariPlugin);
register(fillominoPlugin);
register(pencilsPlugin);
register(shikakuPlugin);
register(picturesqueMazePlugin);
register(irregularNonogramPlugin);
register(colorNonogramPlugin);
register(zebraRopePlugin);
register(slalomPlugin);
register(unequalSudokuPlugin);
register(pictoLinkPlugin);
register(tilePaintPlugin);
register(shakashakaPlugin);
register(numberLinkPlugin);
register(balanceLinkPlugin);
register(lRingPlugin);
register(perfectLRingPlugin);
register(yajilixPlugin);
register(majorityYajilixPlugin);
register(minusRoomPlugin);
register(halfFullPaintPlugin);
register(countryRoadPlugin);
register(doubleLRingPlugin);
register(fakeArrowPlugin);
register(staringArrows2Plugin);
register(dotPlatePlugin);
register(oreDangoPlugin);
register(dumbbellPlugin);
register(threeWayRoadPlugin);
register(heyamaruPlugin);
register(nikuzukePlugin);
register(chainBlockPlugin);
register(kurodokoPlugin);
register(sukoroPlugin);
register(yajisanKazusanPlugin);
register(middleLoopPlugin);
register(dotchiLoopPlugin);
register(kinkonkanPlugin);
register(icebarnPlugin);
register(melonPiePlugin);
register(whimsicalKnightPlugin);
register(hashiPlugin);
register(mannequinGate2Plugin);
register(balloonBoxPlugin);
register(tetroChainKPlugin);
register(chocoBananaPlugin);
register(zigzagSudokuPlugin);
register(diagonalSudokuPlugin);
register(jointSudokuPlugin);
register(calcSudokuPlugin);
register(framedSudokuPlugin);
register(arrowSudokuPlugin);
register(diffOneSudokuPlugin);
register(doubleChocoPlugin);
register(chainSudokuPlugin);

export function getPlugin(puzzleType: number): AnyPlugin | undefined {
  return registry.get(puzzleType);
}

/** Every puzzle type with a registered solver, e.g. for the backfill's row filter. */
export function registeredPuzzleTypes(): number[] {
  return [...registry.keys()].sort((a, b) => a - b);
}
