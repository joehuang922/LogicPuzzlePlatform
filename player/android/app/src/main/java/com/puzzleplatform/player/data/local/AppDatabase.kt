package com.puzzleplatform.player.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

/**
 * The on-device mirror of the remote data. Reference data is cached for offline
 * play; attempts/snapshots are created locally and synced upstream.
 */
@Database(
    entities = [
        PuzzleTypeEntity::class,
        CollectionEntity::class,
        PuzzleEntity::class,
        AttemptEntity::class,
        SnapshotEntity::class,
        CollectionDownloadEntity::class,
        RelayGroupEntity::class,
    ],
    version = 5,
    exportSchema = false,
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun puzzleTypeDao(): PuzzleTypeDao
    abstract fun collectionDao(): CollectionDao
    abstract fun puzzleDao(): PuzzleDao
    abstract fun attemptDao(): AttemptDao
    abstract fun snapshotDao(): SnapshotDao
    abstract fun syncDao(): SyncDao
    abstract fun collectionDownloadDao(): CollectionDownloadDao
    abstract fun relayGroupDao(): RelayGroupDao

    companion object {
        @Volatile
        private var instance: AppDatabase? = null

        /**
         * v1 -> v2: add puzzles.solutionRepr for the offline hint "reveal" fallback.
         * A plain additive column migration — reference data is server-authoritative
         * and re-synced, but attempts/snapshots live in this same DB, so we migrate
         * rather than drop (which would lose unsynced progress).
         */
        private val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE puzzles ADD COLUMN solutionRepr TEXT")
            }
        }

        /** v2 -> v3: add collections.sealed, so the admin pickers can hide sealed ones offline. */
        private val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE collections ADD COLUMN sealed INTEGER NOT NULL DEFAULT 0")
            }
        }

        /** v3 -> v4: add puzzle_types.incubating, so offline lists still put incubating types last. */
        private val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE puzzle_types ADD COLUMN incubating INTEGER NOT NULL DEFAULT 0")
            }
        }

        /** v4 -> v5: add relay_groups, so relay locks and the relay finale work offline. */
        val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "CREATE TABLE IF NOT EXISTS `relay_groups` (`id` INTEGER NOT NULL, `srcCollection` INTEGER NOT NULL, " +
                        "`name` TEXT, `members` TEXT NOT NULL, PRIMARY KEY(`id`))"
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_relay_groups_srcCollection` ON `relay_groups` (`srcCollection`)")
            }
        }

        fun get(context: Context): AppDatabase =
            instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "puzzle-player.db",
                ).addMigrations(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4, MIGRATION_4_5).build().also { instance = it }
            }
    }
}
