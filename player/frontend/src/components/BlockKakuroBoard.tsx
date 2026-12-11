import { BlockKakuroCanon } from "../types/canon";
import KakuroBoard from "./KakuroBoard";

/** Block Kakuro (type 62): the kakuro board, which draws and checks the canon's blocks. */
export default function BlockKakuroBoard(props: {
  canon: BlockKakuroCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}) {
  return <KakuroBoard {...props} />;
}
