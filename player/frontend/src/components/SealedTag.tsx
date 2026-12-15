/**
 * "Sealed" pill beside a collection's name: a sealed collection is closed to new
 * puzzles. Same shape as Home's CompletionTag. Native <option>s can't hold it;
 * they append " (sealed)" instead.
 */
export default function SealedTag() {
  return (
    <span
      title="Sealed: this collection takes no new puzzles"
      style={{
        display: "inline-block",
        marginLeft: "0.5rem",
        padding: "0 0.45rem",
        borderRadius: 999,
        background: "#455a64",
        color: "white",
        fontSize: "0.65rem",
        fontWeight: "bold",
        lineHeight: "1.4",
        verticalAlign: "middle",
      }}
    >
      🔒 Sealed
    </span>
  );
}
