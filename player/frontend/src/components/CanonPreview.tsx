import SudokuBoard from "./SudokuBoard";
import ComboSudokuBoard from "./ComboSudokuBoard";
import NurimazeBoard from "./NurimazeBoard";
import DoubleChocoBoard from "./DoubleChocoBoard";
import SlitherlinkBoard from "./SlitherlinkBoard";
import NonogramBoard from "./NonogramBoard";
import MasyuBoard from "./MasyuBoard";
import PencilsBoard from "./PencilsBoard";
import NuritwinBoard from "./NuritwinBoard";
import SlalomBoard from "./SlalomBoard";
import ShakashakaBoard from "./ShakashakaBoard";
import KakuroBoard from "./KakuroBoard";
import BlockKakuroBoard from "./BlockKakuroBoard";
import YajilinBoard from "./YajilinBoard";
import FillominoBoard from "./FillominoBoard";
import LitsBoard from "./LitsBoard";
import ChocoBananaBoard from "./ChocoBananaBoard";
import NumberLinkBoard from "./NumberLinkBoard";
import AkariBoard from "./AkariBoard";
import HellGolfBoard from "./HellGolfBoard";
import TentaishowBoard from "./TentaishowBoard";
import HeyawakeBoard from "./HeyawakeBoard";
import ShikakuBoard from "./ShikakuBoard";
import NorinoriBoard from "./NorinoriBoard";
import NurikabeBoard from "./NurikabeBoard";
import RippleEffectBoard from "./RippleEffectBoard";
import HitoriBoard from "./HitoriBoard";
import PictoLinkBoard from "./PictoLinkBoard";
import KuralinBoard from "./KuralinBoard";
import UnequalSudokuBoard from "./UnequalSudokuBoard";
import ZigzagSudokuBoard from "./ZigzagSudokuBoard";
import DiagonalSudokuBoard from "./DiagonalSudokuBoard";
import JointSudokuBoard from "./JointSudokuBoard";
import DiffOneSudokuBoard from "./DiffOneSudokuBoard";
import FramedSudokuBoard from "./FramedSudokuBoard";
import ArrowSudokuBoard from "./ArrowSudokuBoard";
import CalcSudokuBoard from "./CalcSudokuBoard";
import ChainSudokuBoard from "./ChainSudokuBoard";
import CornerChainBoard from "./CornerChainBoard";
import SinkaminoBoard from "./SinkaminoBoard";
import BalanceLinkBoard from "./BalanceLinkBoard";
import LRingBoard from "./LRingBoard";
import PerfectLRingBoard from "./PerfectLRingBoard";
import DoubleLRingBoard from "./DoubleLRingBoard";
import MannequinGate2Board from "./MannequinGate2Board";
import HashiBoard from "./HashiBoard";
import SkeletonPuzzleBoard from "./SkeletonPuzzleBoard";
import NumberSkeletonBoard from "./NumberSkeletonBoard";
import BalloonBoxBoard from "./BalloonBoxBoard";
import ZebraRopeBoard from "./ZebraRopeBoard";
import WhimsicalKnightBoard from "./WhimsicalKnightBoard";
import OminoTreeBoard from "./OminoTreeBoard";
import MinusRoomBoard from "./MinusRoomBoard";
import TilePaintBoard from "./TilePaintBoard";
import CountryRoadBoard from "./CountryRoadBoard";
import PicturesqueMazeBoard from "./PicturesqueMazeBoard";
import ColorNonogramBoard from "./ColorNonogramBoard";
import IrregularNonogramBoard from "./IrregularNonogramBoard";
import YajilixBoard from "./YajilixBoard";
import MajorityYajilixBoard from "./MajorityYajilixBoard";
import HalfFullPaintBoard from "./HalfFullPaintBoard";
import MelonPieBoard from "./MelonPieBoard";
import TetroChainKBoard from "./TetroChainKBoard";
import ChainBlockBoard from "./ChainBlockBoard";
import KurodokoBoard from "./KurodokoBoard";
import SukoroBoard from "./SukoroBoard";
import YajisanKazusanBoard from "./YajisanKazusanBoard";
import MiddleLoopBoard from "./MiddleLoopBoard";
import DotchiLoopBoard from "./DotchiLoopBoard";
import KinkonkanBoard from "./KinkonkanBoard";
import IcebarnBoard from "./IcebarnBoard";
import NikuzukeBoard from "./NikuzukeBoard";
import HeyamaruBoard from "./HeyamaruBoard";
import OreDangoBoard from "./OreDangoBoard";
import DotPlateBoard from "./DotPlateBoard";
import StaringArrows2Board from "./StaringArrows2Board";
import FakeArrowBoard from "./FakeArrowBoard";
import ThreeWayRoadBoard from "./ThreeWayRoadBoard";
import DumbbellBoard from "./DumbbellBoard";
import { IcebarnCanon, KinkonkanCanon, NurimazeCanon, DoubleChocoCanon, SlitherlinkCanon, NonogramCanon, MasyuCanon, PencilsCanon, NuritwinCanon, SlalomCanon, ShakashakaCanon, KakuroCanon, YajilinCanon, FillominoCanon, LitsCanon, ChocoBananaCanon, NumberLinkCanon, AkariCanon, HellGolfCanon, TentaishowCanon, HeyawakeCanon, ShikakuCanon, NorinoriCanon, NurikabeCanon, RippleEffectCanon, HitoriCanon, PictoLinkCanon, KuralinCanon, UnequalSudokuCanon, ZigzagSudokuCanon, ChainSudokuCanon, CornerChainCanon, SinkaminoCanon, BalanceLinkCanon, LRingCanon, PerfectLRingCanon, DoubleLRingCanon, MannequinGate2Canon, HashiCanon, SkeletonPuzzleCanon, NumberSkeletonCanon, ZebraRopeCanon, WhimsicalKnightCanon, OminoTreeCanon, MinusRoomCanon, TilePaintCanon, CountryRoadCanon, PicturesqueMazeCanon, IrregularNonogramCanon, YajilixCanon, MajorityYajilixCanon, HalfFullPaintCanon, MelonPieCanon, TetroChainKCanon, ChainBlockCanon, NikuzukeCanon, HeyamaruCanon, ThreeWayRoadCanon, DumbbellCanon, OreDangoCanon, DotPlateCanon, StaringArrows2Canon, FakeArrowCanon, BlockKakuroCanon, DiagonalSudokuCanon, JointSudokuCanon, FramedSudokuCanon, ArrowSudokuCanon, DiffOneSudokuCanon, CalcSudokuCanon, BalloonBoxCanon, ColorNonogramCanon, KurodokoCanon, SukoroCanon, YajisanKazusanCanon, MiddleLoopCanon, DotchiLoopCanon } from "../types/canon";

export default function CanonPreview({
  puzzleType,
  canonRepr,
  nonogramMarks,
}: {
  puzzleType: number;
  canonRepr: string;
  /** Nonogram only: lines to tint (the parse check's fixed and suspect lines). */
  nonogramMarks?: { axis: "row" | "col"; index: number; color: string }[];
}) {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(canonRepr);
  } catch {
    return null;
  }

  if (puzzleType === 1 && parsed.hints) {
    return (
      <SudokuBoard
        hints={parsed.hints as number[][]}
        roomWidth={(parsed.room_width as number | undefined) ?? 3}
        roomHeight={(parsed.room_height as number | undefined) ?? 3}
      />
    );
  }
  if (puzzleType === 2 && parsed.subboards) {
    return <ComboSudokuBoard subboards={parsed.subboards as { x: number; y: number; hints: number[][] }[]} />;
  }
  if (puzzleType === 3 && parsed.cells && parsed.grids) {
    return <NurimazeBoard canon={parsed as unknown as NurimazeCanon} readonly />;
  }
  if (puzzleType === 4 && parsed.cells) {
    return <DoubleChocoBoard canon={parsed as unknown as DoubleChocoCanon} readonly />;
  }
  if (puzzleType === 5 && parsed.cells) {
    return <SlitherlinkBoard canon={parsed as unknown as SlitherlinkCanon} readonly />;
  }
  if (puzzleType === 6 && parsed.rowClues && parsed.colClues) {
    return <NonogramBoard canon={parsed as unknown as NonogramCanon} readonly markedLines={nonogramMarks} />;
  }
  if (puzzleType === 7 && parsed.cells) {
    return <MasyuBoard canon={parsed as unknown as MasyuCanon} readonly />;
  }
  if (puzzleType === 8 && parsed.cells) {
    return <PencilsBoard canon={parsed as unknown as PencilsCanon} readonly />;
  }
  if (puzzleType === 9 && parsed.cells && parsed.grids) {
    return <NuritwinBoard canon={parsed as unknown as NuritwinCanon} readonly />;
  }
  if (puzzleType === 10 && parsed.cells && parsed.gates) {
    return <SlalomBoard canon={parsed as unknown as SlalomCanon} readonly />;
  }
  if (puzzleType === 11 && parsed.cells) {
    return <ShakashakaBoard canon={parsed as unknown as ShakashakaCanon} readonly />;
  }
  if (puzzleType === 12 && parsed.cells) {
    return <KakuroBoard canon={parsed as unknown as KakuroCanon} readonly />;
  }
  if (puzzleType === 62 && parsed.cells && Array.isArray(parsed.blocks)) {
    return <BlockKakuroBoard canon={parsed as unknown as BlockKakuroCanon} readonly />;
  }
  if (puzzleType === 13 && parsed.cells) {
    return <YajilinBoard canon={parsed as unknown as YajilinCanon} readonly />;
  }
  if (puzzleType === 14 && parsed.cells) {
    return <FillominoBoard canon={parsed as unknown as FillominoCanon} readonly />;
  }
  if (puzzleType === 15 && parsed.grids) {
    return <LitsBoard canon={parsed as unknown as LitsCanon} readonly />;
  }
  if (puzzleType === 16 && parsed.cells) {
    return <ChocoBananaBoard canon={parsed as unknown as ChocoBananaCanon} readonly />;
  }
  if (puzzleType === 17 && parsed.cells) {
    return <NumberLinkBoard canon={parsed as unknown as NumberLinkCanon} readonly />;
  }
  if (puzzleType === 18 && parsed.cells) {
    return <AkariBoard canon={parsed as unknown as AkariCanon} readonly />;
  }
  if (puzzleType === 19 && parsed.lakes) {
    return <HellGolfBoard canon={parsed as unknown as HellGolfCanon} readonly />;
  }
  if (puzzleType === 20 && parsed.dots) {
    return <TentaishowBoard canon={parsed as unknown as TentaishowCanon} readonly />;
  }
  if (puzzleType === 21 && parsed.rooms) {
    return <HeyawakeBoard canon={parsed as unknown as HeyawakeCanon} readonly />;
  }
  if (puzzleType === 22 && parsed.cells) {
    return <ShikakuBoard canon={parsed as unknown as ShikakuCanon} readonly />;
  }
  if (puzzleType === 23 && parsed.grids) {
    return <NorinoriBoard canon={parsed as unknown as NorinoriCanon} readonly />;
  }
  if (puzzleType === 24 && parsed.cells) {
    return <NurikabeBoard canon={parsed as unknown as NurikabeCanon} readonly />;
  }
  if (puzzleType === 25 && parsed.cells && parsed.edges) {
    return <RippleEffectBoard canon={parsed as unknown as RippleEffectCanon} readonly />;
  }
  if (puzzleType === 26 && parsed.cells) {
    return <HitoriBoard canon={parsed as unknown as HitoriCanon} readonly />;
  }
  if (puzzleType === 27 && parsed.cells) {
    return <PictoLinkBoard canon={parsed as unknown as PictoLinkCanon} readonly />;
  }
  if (puzzleType === 28 && parsed.circles) {
    return <KuralinBoard canon={parsed as unknown as KuralinCanon} readonly />;
  }
  if (puzzleType === 53 && parsed.hints && parsed.links) {
    return <ChainSudokuBoard canon={parsed as unknown as ChainSudokuCanon} readonly />;
  }
  if (puzzleType === 63 && parsed.hints) {
    return <DiagonalSudokuBoard canon={parsed as unknown as DiagonalSudokuCanon} readonly />;
  }
  if (puzzleType === 64 && parsed.hints && parsed.right && parsed.down) {
    return <JointSudokuBoard canon={parsed as unknown as JointSudokuCanon} readonly />;
  }
  if (puzzleType === 67 && parsed.hints && parsed.right && parsed.down) {
    return <DiffOneSudokuBoard canon={parsed as unknown as DiffOneSudokuCanon} readonly />;
  }
  if (puzzleType === 66 && parsed.hints && parsed.right && parsed.down) {
    return <CalcSudokuBoard canon={parsed as unknown as CalcSudokuCanon} readonly />;
  }
  if (puzzleType === 65 && parsed.hints && parsed.sums && parsed.edges) {
    return <FramedSudokuBoard canon={parsed as unknown as FramedSudokuCanon} readonly />;
  }
  if (puzzleType === 72 && parsed.hints && parsed.arrows) {
    return <ArrowSudokuBoard canon={parsed as unknown as ArrowSudokuCanon} readonly />;
  }
  if (puzzleType === 52 && parsed.hints && parsed.edges) {
    return <ZigzagSudokuBoard canon={parsed as unknown as ZigzagSudokuCanon} readonly />;
  }
  if (puzzleType === 29 && parsed.hints && parsed.right && parsed.down) {
    return <UnequalSudokuBoard canon={parsed as unknown as UnequalSudokuCanon} readonly />;
  }
  if (puzzleType === 30 && parsed.cells) {
    return <CornerChainBoard canon={parsed as unknown as CornerChainCanon} readonly />;
  }
  if (puzzleType === 31 && parsed.cells && parsed.arrows) {
    return <SinkaminoBoard canon={parsed as unknown as SinkaminoCanon} readonly />;
  }
  if (puzzleType === 32 && parsed.cells) {
    return <BalanceLinkBoard canon={parsed as unknown as BalanceLinkCanon} readonly />;
  }
  if (puzzleType === 33 && parsed.cells) {
    return <LRingBoard canon={parsed as unknown as LRingCanon} readonly />;
  }
  if (puzzleType === 42 && parsed.cells) {
    return <PerfectLRingBoard canon={parsed as unknown as PerfectLRingCanon} readonly />;
  }
  if (puzzleType === 68 && parsed.cells) {
    return <DoubleLRingBoard canon={parsed as unknown as DoubleLRingCanon} readonly />;
  }
  if (puzzleType === 43 && Array.isArray(parsed.lines)) {
    return <MannequinGate2Board canon={parsed as unknown as MannequinGate2Canon} readonly />;
  }
  if (puzzleType === 34 && parsed.cells) {
    return <HashiBoard canon={parsed as unknown as HashiCanon} readonly />;
  }
  if (puzzleType === 35 && parsed.cells && parsed.words) {
    return <SkeletonPuzzleBoard canon={parsed as unknown as SkeletonPuzzleCanon} readonly />;
  }
  if (puzzleType === 69 && Array.isArray(parsed.cells) && Array.isArray(parsed.numbers)) {
    return <NumberSkeletonBoard canon={parsed as unknown as NumberSkeletonCanon} readonly />;
  }
  if (puzzleType === 70 && Array.isArray(parsed.cells)) {
    return <BalloonBoxBoard canon={parsed as unknown as BalloonBoxCanon} readonly />;
  }
  if (puzzleType === 36 && parsed.ropes && parsed.circles) {
    return <ZebraRopeBoard canon={parsed as unknown as ZebraRopeCanon} readonly />;
  }
  if (puzzleType === 37 && parsed.gray && parsed.circles) {
    return <WhimsicalKnightBoard canon={parsed as unknown as WhimsicalKnightCanon} readonly />;
  }
  if (puzzleType === 38 && parsed.numbers && parsed.arrows) {
    return <OminoTreeBoard canon={parsed as unknown as OminoTreeCanon} readonly />;
  }
  if (puzzleType === 39 && parsed.cells && parsed.edges && parsed.circles) {
    return <MinusRoomBoard canon={parsed as unknown as MinusRoomCanon} readonly />;
  }
  if (puzzleType === 40 && parsed.cells && parsed.grids) {
    return <TilePaintBoard canon={parsed as unknown as TilePaintCanon} readonly />;
  }
  if (puzzleType === 41 && parsed.cells && parsed.grids) {
    return <CountryRoadBoard canon={parsed as unknown as CountryRoadCanon} readonly />;
  }
  if (puzzleType === 44 && parsed.walls && parsed.entrance && parsed.exit) {
    return <PicturesqueMazeBoard canon={parsed as unknown as PicturesqueMazeCanon} readonly />;
  }
  if (puzzleType === 45 && parsed.cells && parsed.rowClues && parsed.colClues) {
    return <IrregularNonogramBoard canon={parsed as unknown as IrregularNonogramCanon} readonly />;
  }
  if (puzzleType === 71 && parsed.palette && parsed.rowClues && parsed.colClues) {
    return <ColorNonogramBoard key={canonRepr} canon={parsed as unknown as ColorNonogramCanon} readonly />;
  }
  if (puzzleType === 46 && parsed.cells) {
    return <YajilixBoard canon={parsed as unknown as YajilixCanon} readonly />;
  }
  if (puzzleType === 47 && parsed.cells) {
    return <MajorityYajilixBoard canon={parsed as unknown as MajorityYajilixCanon} readonly />;
  }
  if (puzzleType === 48 && parsed.grids && parsed.circles) {
    return <HalfFullPaintBoard canon={parsed as unknown as HalfFullPaintCanon} readonly />;
  }
  if (puzzleType === 49 && parsed.circles && parsed.width && parsed.height) {
    return <MelonPieBoard canon={parsed as unknown as MelonPieCanon} readonly />;
  }
  if (puzzleType === 50 && parsed.circles && parsed.width && parsed.height) {
    return <TetroChainKBoard canon={parsed as unknown as TetroChainKCanon} readonly />;
  }
  if (puzzleType === 51 && Array.isArray(parsed.cells)) {
    return <ChainBlockBoard canon={parsed as unknown as ChainBlockCanon} readonly />;
  }
  if (puzzleType === 73 && Array.isArray(parsed.cells)) {
    return <KurodokoBoard canon={parsed as unknown as KurodokoCanon} readonly />;
  }
  if (puzzleType === 74 && Array.isArray(parsed.cells)) {
    return <SukoroBoard canon={parsed as unknown as SukoroCanon} readonly />;
  }
  if (puzzleType === 75 && Array.isArray(parsed.cells)) {
    return <YajisanKazusanBoard canon={parsed as unknown as YajisanKazusanCanon} readonly />;
  }
  if (puzzleType === 76 && Array.isArray(parsed.dots)) {
    return <MiddleLoopBoard canon={parsed as unknown as MiddleLoopCanon} readonly />;
  }
  if (puzzleType === 77 && Array.isArray(parsed.cells) && parsed.grids) {
    return <DotchiLoopBoard canon={parsed as unknown as DotchiLoopCanon} readonly />;
  }
  if (puzzleType === 78 && parsed.clues && parsed.grids) {
    return <KinkonkanBoard canon={parsed as unknown as KinkonkanCanon} readonly />;
  }
  if (puzzleType === 79 && Array.isArray(parsed.cells) && parsed.arrows && parsed.in && parsed.out) {
    return <IcebarnBoard canon={parsed as unknown as IcebarnCanon} readonly />;
  }
  if (puzzleType === 54 && Array.isArray(parsed.cells) && Array.isArray(parsed.skeletons)) {
    return <NikuzukeBoard canon={parsed as unknown as NikuzukeCanon} readonly />;
  }
  if (puzzleType === 55 && typeof parsed.width === "number" && typeof parsed.height === "number" && Array.isArray(parsed.rooms)) {
    return <HeyamaruBoard canon={parsed as unknown as HeyamaruCanon} readonly />;
  }
  if (puzzleType === 56 && parsed.width && parsed.height && Array.isArray(parsed.triangles) && Array.isArray(parsed.circles)) {
    return <ThreeWayRoadBoard canon={parsed as unknown as ThreeWayRoadCanon} readonly />;
  }
  if (puzzleType === 57 && Array.isArray(parsed.cells) && parsed.grids) {
    return <DumbbellBoard canon={parsed as unknown as DumbbellCanon} readonly />;
  }
  if (puzzleType === 58 && Array.isArray(parsed.circles) && Array.isArray(parsed.clues) && Array.isArray(parsed.links)) {
    return <OreDangoBoard canon={parsed as unknown as OreDangoCanon} readonly />;
  }
  if (puzzleType === 59 && Array.isArray(parsed.dots) && parsed.grids) {
    return <DotPlateBoard canon={parsed as unknown as DotPlateCanon} readonly />;
  }
  if (puzzleType === 60 && Array.isArray(parsed.cells)) {
    return <StaringArrows2Board canon={parsed as unknown as StaringArrows2Canon} readonly />;
  }
  if (puzzleType === 61 && Array.isArray(parsed.cells) && parsed.grids) {
    return <FakeArrowBoard canon={parsed as unknown as FakeArrowCanon} readonly />;
  }
  return <p style={{ color: "#666", fontSize: "0.85rem" }}>No preview available for this puzzle type.</p>;
}
