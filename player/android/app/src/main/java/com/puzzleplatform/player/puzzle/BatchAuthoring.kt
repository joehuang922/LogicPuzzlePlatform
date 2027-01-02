package com.puzzleplatform.player.puzzle

/**
 * Pure, Android-free rules for the Admin batch-authoring flow, kept out of the
 * ViewModel so they stay JVM-unit-testable.
 *
 * The batch is a list of tiles, each parsed from one image and created on its own
 * through the server's solver gate. [ItemStatus] tracks where a tile is in that
 * lifecycle; [BatchRules] answers "should this tile be sent on the next
 * Create-all-valid press?" and "what difficulty does it resolve to?".
 */
enum class ItemStatus {
    /** Picked, not yet parsed. */
    PENDING,

    /** Parse request in flight. */
    PARSING,

    /** Parsed; grid seeded and editable; eligible to create. */
    PARSED,

    /** Parse failed (OCR/network); re-parse to retry. */
    PARSE_FAILED,

    /** Create request in flight. */
    CREATING,

    /** Created on the server; carries the new id; dropped from the eligible set. */
    CREATED,

    /** The solver gate (or network) rejected the create; fix and retry. */
    CREATE_FAILED,
}

object BatchRules {

    /**
     * A tile is sent on "Create all valid" only when it has a parsed grid, isn't
     * already created, and [hasProblems] is false (the red tiles — the type's
     * `problems()` check found something that can't be right). This is what makes the
     * button re-runnable: created tiles drop out, so a second press sends only the rest.
     * A tile the user doesn't want is removed from the batch outright, so there's no
     * "excluded but present" state.
     *
     * A red tile is held back because not every type has a solver gate behind it, so
     * sending it could store a broken board. The review screen's "Create anyway" sends
     * one on purpose ([canCreateAnyway]) unless the problem is a format problem.
     *
     * CREATE_FAILED is intentionally *not* eligible on its own — editing the tile
     * (which resets it to PARSED, see [afterEdit]) is what re-arms it, so a press that
     * changes nothing doesn't blindly re-POST a board the gate just rejected.
     */
    fun isEligibleToCreate(status: ItemStatus, createdId: String?, hasProblems: Boolean): Boolean =
        status == ItemStatus.PARSED && createdId == null && !hasProblems

    /**
     * A red tile that "Create all valid" skips but the admin may still send by hand —
     * not when [hasFormatProblems] (the grid can't be expressed as its canon, e.g. a
     * non-rectangular heyawake room, a ripple effect wall that closes off nothing, or a
     * slalom gate with two numbers), which only fixing the grid clears.
     */
    fun canCreateAnyway(
        status: ItemStatus,
        createdId: String?,
        hasProblems: Boolean,
        hasFormatProblems: Boolean,
    ): Boolean = status == ItemStatus.PARSED && createdId == null && hasProblems && !hasFormatProblems

    /** A tile's effective difficulty: its own override, else the shared batch default. */
    fun resolveDifficulty(itemDifficulty: Int?, defaultDifficulty: Int): Int =
        itemDifficulty ?: defaultDifficulty

    /**
     * The status an already-parsed tile returns to after the user edits its grid.
     * A CREATE_FAILED tile becomes PARSED again (re-eligible); a CREATED tile is left
     * alone (editing a shipped puzzle shouldn't silently queue a duplicate); anything
     * else keeps its status.
     */
    fun afterEdit(status: ItemStatus): ItemStatus =
        if (status == ItemStatus.CREATE_FAILED) ItemStatus.PARSED else status
}

/**
 * The puzzle types the Admin batch flow can author from photos. [puzzleType] is what the
 * parser is asked for and what the created question is stored as.
 */
/**
 * [jpLabel] is the type's Japanese name, as the web admin's type dropdown shows it.
 * Predefined so the dropdown never waits on the network; it must match `jp_label` in
 * `player/api/seed.sql` (checked by `AuthoringTypeTest`).
 */
enum class AuthoringType(
    val label: String,
    val jpLabel: String,
    val puzzleType: Int,
    // Experimental one-off type, listed last; must match `incubating` in seed.sql (also
    // checked by `AuthoringTypeTest`).
    val incubating: Boolean = false,
) {
    SUDOKU("Sudoku", "数独", SudokuAuthoring.PUZZLE_TYPE),
    COMBO_SUDOKU("Combo Sudoku", "合体数独", ComboSudokuAuthoring.PUZZLE_TYPE),
    NONOGRAM("Nonogram", "お絵かきロジック", NonogramAuthoring.PUZZLE_TYPE),
    KAKURO("Kakuro", "カックロ", KakuroAuthoring.PUZZLE_TYPE),
    SLITHERLINK("Slitherlink", "スリザーリンク", SlitherlinkAuthoring.PUZZLE_TYPE),
    NURIKABE("Nurikabe", "ぬりかべ", NurikabeAuthoring.PUZZLE_TYPE),
    HEYAWAKE("Heyawake", "へやわけ", HeyawakeAuthoring.PUZZLE_TYPE),
    PICTO_LINK("Picto Link", "ピクトリンク", PictoLinkAuthoring.PUZZLE_TYPE),
    YAJILIN("Yajilin", "ヤジリン", YajilinAuthoring.PUZZLE_TYPE),
    RIPPLE_EFFECT("Ripple Effect", "波及効果", RippleEffectAuthoring.PUZZLE_TYPE),
    MASYU("Masyu", "ましゅ", MasyuAuthoring.PUZZLE_TYPE),
    SLALOM("Slalom", "スラローム", SlalomAuthoring.PUZZLE_TYPE),
    SHAKASHAKA("Shakashaka", "シャカシャカ", ShakashakaAuthoring.PUZZLE_TYPE),
    AKARI("Akari", "美術館", AkariAuthoring.PUZZLE_TYPE),
    NUMBER_LINK("Number Link", "ナンバーリンク", NumberLinkAuthoring.PUZZLE_TYPE),
    SHIKAKU("Shikaku", "四角に切れ", ShikakuAuthoring.PUZZLE_TYPE),
    FILLOMINO("Fillomino", "フィルオミノ", FillominoAuthoring.PUZZLE_TYPE),
    KURALIN("Kuralin", "クラリン", KuralinAuthoring.PUZZLE_TYPE),
    NORINORI("Norinori", "のりのり", NorinoriAuthoring.PUZZLE_TYPE),
    DOUBLE_CHOCO("Double Choco", "ダブルチョコ", DoubleChocoAuthoring.PUZZLE_TYPE),
    LITS("LITS", "LITS", LitsAuthoring.PUZZLE_TYPE),
    NURIMAZE("Nurimaze", "ぬりめいず", NurimazeAuthoring.PUZZLE_TYPE),
    HITORI("Hitori", "ひとりにしてくれ", HitoriAuthoring.PUZZLE_TYPE),
    NURITWIN("Nuritwin", "ぬりツイン", NuritwinAuthoring.PUZZLE_TYPE),
    TENTAISHOW("Tentaishow", "天体ショー", TentaishowAuthoring.PUZZLE_TYPE),
    UNEQUAL_SUDOKU("Unequal Sudoku", "不等号ナンプレ", UnequalSudokuAuthoring.PUZZLE_TYPE),
    CORNER_CHAIN("Corner Chain", "隅角チェーン", CornerChainAuthoring.PUZZLE_TYPE),
    SINKAMINO("Sinkamino", "シンカミノ", SinkaminoAuthoring.PUZZLE_TYPE),
    BALANCE_LINK("Balance Link", "バランスリンク", BalanceLinkAuthoring.PUZZLE_TYPE),
    L_RING("L-Ring", "えるりんぐ", LRingAuthoring.PUZZLE_TYPE),
    HASHI("Hashi", "橋をかけろ", HashiAuthoring.PUZZLE_TYPE),
    SKELETON_PUZZLE("Skeleton Puzzle", "スケルトンパズル", SkeletonPuzzleAuthoring.PUZZLE_TYPE),
    NUMBER_SKELETON("Number Skeleton", "ナンスケ", NumberSkeletonAuthoring.PUZZLE_TYPE),
    PENCILS("Pencils", "ペンシルズ", PencilsAuthoring.PUZZLE_TYPE),
    CHOCO_BANANA("Choco Banana", "チョコバナナ", ChocoBananaAuthoring.PUZZLE_TYPE),
    HELL_GOLF("Hell Golf", "ヘルゴルフ", HellGolfAuthoring.PUZZLE_TYPE),
    ZEBRA_ROPE("Zebra Rope", "シマシマロープ", ZebraRopeAuthoring.PUZZLE_TYPE),
    TILE_PAINT("Tile Paint", "タイルペイント", TilePaintAuthoring.PUZZLE_TYPE),
    COUNTRY_ROAD("Country Road", "カントリーロード", CountryRoadAuthoring.PUZZLE_TYPE),
    PICTURESQUE_MAZE("Picturesque Maze", "浮き出しメイロ", PicturesqueMazeAuthoring.PUZZLE_TYPE),
    IRREGULAR_NONOGRAM("Irregular Nonogram", "変形ロジック", IrregularNonogramAuthoring.PUZZLE_TYPE),
    COLOR_NONOGRAM("Color Nonogram", "カラーロジック", ColorNonogramAuthoring.PUZZLE_TYPE),
    HALF_FULL_PAINT("Half-Full Paint", "半全ペイント", HalfFullPaintAuthoring.PUZZLE_TYPE),
    CHAIN_BLOCK("Chain Block", "チェンブロ", ChainBlockAuthoring.PUZZLE_TYPE),
    KURODOKO("Kurodoko", "黒どこ", KurodokoAuthoring.PUZZLE_TYPE),
    SUKORO("Sukoro", "数コロ", SukoroAuthoring.PUZZLE_TYPE),
    YAJISAN_KAZUSAN("Yajisan-Kazusan", "やじさんかずさん", YajisanKazusanAuthoring.PUZZLE_TYPE),
    MIDDLE_LOOP("Middle Loop", "ミッドループ", MiddleLoopAuthoring.PUZZLE_TYPE),
    DOTCHI_LOOP("Dotchi Loop", "ドッチループ", DotchiLoopAuthoring.PUZZLE_TYPE),
    KINKONKAN("Kinkonkan", "キンコンカン", KinkonkanAuthoring.PUZZLE_TYPE),
    ICEBARN("Icebarn", "アイスバーン", IcebarnAuthoring.PUZZLE_TYPE),
    ZIGZAG_SUDOKU("Zigzag Sudoku", "ジグザグ数独", ZigzagSudokuAuthoring.PUZZLE_TYPE),
    FRAMED_SUDOKU("Framed Sudoku", "フレーム数独", FramedSudokuAuthoring.PUZZLE_TYPE),
    CHAIN_SUDOKU("Chain Sudoku", "数鎖数独", ChainSudokuAuthoring.PUZZLE_TYPE),
    BLOCK_KAKURO("Block Kakuro", "ブロックカックロ", BlockKakuroAuthoring.PUZZLE_TYPE),
    DIAGONAL_SUDOKU("Diagonal Sudoku", "対角線数独", DiagonalSudokuAuthoring.PUZZLE_TYPE),
    JOINT_SUDOKU("Joint Sudoku", "ジョイント数独", JointSudokuAuthoring.PUZZLE_TYPE),
    DIFF_ONE_SUDOKU("Diff-1 Sudoku", "一差ナンプレ", DiffOneSudokuAuthoring.PUZZLE_TYPE),
    ARROW_SUDOKU("Arrow Sudoku", "アローナンプレ", ArrowSudokuAuthoring.PUZZLE_TYPE),
    CALC_SUDOKU("Calc Sudoku", "演算ナンプレ", CalcSudokuAuthoring.PUZZLE_TYPE),
    WHIMSICAL_KNIGHT("Whimsical Knight", "気まぐれナイト", WhimsicalKnightAuthoring.PUZZLE_TYPE, incubating = true),
    OMINO_TREE("Omino Tree", "オミノツリー", OminoTreeAuthoring.PUZZLE_TYPE, incubating = true),
    MINUS_ROOM("Minus Room", "マイナルーム", MinusRoomAuthoring.PUZZLE_TYPE, incubating = true),
    PERFECT_L_RING("Perfect L-Ring", "完全えるりんぐ", PerfectLRingAuthoring.PUZZLE_TYPE, incubating = true),
    MANNEQUIN_GATE_2("Mannequin Gate 2", "マネキンゲート2", MannequinGate2Authoring.PUZZLE_TYPE, incubating = true),
    YAJILIX("Yajilix", "ヤジリックス", YajilixAuthoring.PUZZLE_TYPE, incubating = true),
    MAJORITY_YAJILIX("Majority Yajilix", "多数派ヤジリックス", MajorityYajilixAuthoring.PUZZLE_TYPE, incubating = true),
    MELON_PIE("Melon Pie", "メロンパイ", MelonPieAuthoring.PUZZLE_TYPE, incubating = true),
    TETRO_CHAIN_K("Tetro Chain K", "テトロチェーンK", TetroChainKAuthoring.PUZZLE_TYPE, incubating = true),
    NIKUZUKE("Nikuzuke", "にくづけ", NikuzukeAuthoring.PUZZLE_TYPE, incubating = true),
    HEYAMARU("Heyamaru", "へやまる", HeyamaruAuthoring.PUZZLE_TYPE, incubating = true),
    THREE_WAY_ROAD("Three-way Road", "サンサロード", ThreeWayRoadAuthoring.PUZZLE_TYPE, incubating = true),
    DUMBBELL("Dumbbell", "ダンベル", DumbbellAuthoring.PUZZLE_TYPE, incubating = true),
    ORE_DANGO("Ore Dango", "おれだんご", OreDangoAuthoring.PUZZLE_TYPE, incubating = true),
    DOT_PLATE("Dot Plate", "点プレート", DotPlateAuthoring.PUZZLE_TYPE, incubating = true),
    STARING_ARROWS_2("Staring Arrows 2", "見つめあう矢印2", StaringArrows2Authoring.PUZZLE_TYPE, incubating = true),
    FAKE_ARROW("Fake Arrow", "フェイクアロー", FakeArrowAuthoring.PUZZLE_TYPE, incubating = true),
    DOUBLE_L_RING("Double L-Ring", "だぶるえるりんぐ", DoubleLRingAuthoring.PUZZLE_TYPE, incubating = true),
    BALLOON_BOX("Balloon Box", "風船箱", BalloonBoxAuthoring.PUZZLE_TYPE, incubating = true),
    ;

    companion object {
        /** Dropdown order: as declared, with incubating types last. */
        val ordered: List<AuthoringType> get() = entries.sortedBy { it.incubating }

        /** The authoring type a stored question of [puzzleType] is edited as, if any. */
        fun forPuzzleType(puzzleType: Int): AuthoringType? = entries.firstOrNull { it.puzzleType == puzzleType }
    }
}
