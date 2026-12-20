import { DoubleLRingCanon, DoubleLRingAnswer } from "../types/canon";
import LRingBoard from "./LRingBoard";

interface DoubleLRingBoardProps {
  canon: DoubleLRingCanon;
  initialAnswer?: DoubleLRingAnswer | null;
  onAnswerChange?: (answer: DoubleLRingAnswer) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

/**
 * Double L-Ring (type 68): L-Ring's board in two-loop mode. The loops may cross each
 * other straight through a cell, drawn as an overpass.
 */
export default function DoubleLRingBoard(props: DoubleLRingBoardProps) {
  return <LRingBoard {...props} double />;
}
