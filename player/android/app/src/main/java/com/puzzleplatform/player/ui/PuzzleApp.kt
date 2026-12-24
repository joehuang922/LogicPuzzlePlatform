package com.puzzleplatform.player.ui

import androidx.compose.runtime.Composable
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.runtime.getValue
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.puzzleplatform.player.ui.screens.AdminBrowseScreen
import com.puzzleplatform.player.ui.screens.AdminCollectionEditScreen
import com.puzzleplatform.player.ui.screens.AdminCollectionScreen
import com.puzzleplatform.player.ui.screens.AdminDashboardScreen
import com.puzzleplatform.player.ui.screens.AdminPublishersScreen
import com.puzzleplatform.player.ui.screens.AdminPuzzleEditScreen
import com.puzzleplatform.player.ui.screens.AdminQuestionScreen
import com.puzzleplatform.player.ui.screens.AdminScreen
import com.puzzleplatform.player.ui.screens.HomeScreen
import com.puzzleplatform.player.ui.screens.PlayScreen
import com.puzzleplatform.player.ui.screens.ProfileScreen

object Routes {
    const val HOME = "home"
    const val PROFILE = "profile"
    const val ADMIN = "admin"
    const val ADMIN_DASHBOARD = "admin/dashboard"
    const val ADMIN_COLLECTION = "admin/collection"
    const val ADMIN_COLLECTION_EDIT = "admin/collection/edit"
    const val ADMIN_PUBLISHERS = "admin/publishers"
    const val ADMIN_QUESTION = "admin/question"
    const val ADMIN_BROWSE = "admin/browse"
    // admin/puzzle/{puzzleId}
    const val ADMIN_PUZZLE = "admin/puzzle/{puzzleId}"
    // play/{puzzleId}?attempt={attemptId}
    const val PLAY = "play/{puzzleId}?attempt={attemptId}"

    fun play(puzzleId: String, attemptId: String) = "play/$puzzleId?attempt=$attemptId"
    fun adminPuzzle(puzzleId: String) = "admin/puzzle/$puzzleId"
}

/** Home's saved-state key for a type to open (set by a Profile mission link). */
private const val OPEN_TYPE_KEY = "openTypeId"

/** With [OPEN_TYPE_KEY]: the collection to open inside that type (a focus mission), or null. */
private const val OPEN_TYPE_COLLECTION_KEY = "openTypeCollectionId"

@Composable
fun PuzzleApp() {
    val navController = rememberNavController()

    NavHost(navController = navController, startDestination = Routes.HOME) {
        composable(Routes.HOME) { entry ->
            val openTypeId by entry.savedStateHandle
                .getStateFlow<Int?>(OPEN_TYPE_KEY, null)
                .collectAsStateWithLifecycle()
            HomeScreen(
                openTypeId = openTypeId,
                openTypeCollectionId = { entry.savedStateHandle[OPEN_TYPE_COLLECTION_KEY] },
                onOpenTypeHandled = { entry.savedStateHandle[OPEN_TYPE_KEY] = null },
                onOpenAttempt = { puzzleId, attemptId ->
                    navController.navigate(Routes.play(puzzleId, attemptId))
                },
                onOpenProfile = { navController.navigate(Routes.PROFILE) },
                onOpenAdmin = { navController.navigate(Routes.ADMIN) },
            )
        }
        composable(
            route = Routes.PLAY,
            arguments = listOf(
                navArgument("puzzleId") { type = NavType.StringType },
                navArgument("attemptId") { type = NavType.StringType },
            ),
        ) { backStackEntry ->
            val puzzleId = backStackEntry.arguments?.getString("puzzleId").orEmpty()
            val attemptId = backStackEntry.arguments?.getString("attemptId").orEmpty()
            PlayScreen(
                puzzleId = puzzleId,
                attemptId = attemptId,
                onBack = { navController.popBackStack() },
                onOpenAttempt = { pid, aid ->
                    // Replace the current play route so Back doesn't return to the
                    // stale attempt after an opt-in reload of an updated puzzle.
                    navController.navigate(Routes.play(pid, aid)) {
                        popUpTo(Routes.PLAY) { inclusive = true }
                    }
                },
            )
        }
        composable(Routes.PROFILE) {
            ProfileScreen(
                onBack = { navController.popBackStack() },
                onOpenType = { typeId, collectionId ->
                    // Profile is always opened from Home: hand Home the type and go back.
                    navController.previousBackStackEntry?.savedStateHandle?.let {
                        it[OPEN_TYPE_COLLECTION_KEY] = collectionId
                        it[OPEN_TYPE_KEY] = typeId
                    }
                    navController.popBackStack()
                },
                onOpenAttempt = { puzzleId, attemptId ->
                    navController.navigate(Routes.play(puzzleId, attemptId))
                },
            )
        }
        composable(Routes.ADMIN) {
            AdminScreen(
                onBack = { navController.popBackStack() },
                onDashboard = { navController.navigate(Routes.ADMIN_DASHBOARD) },
                onCreateCollection = { navController.navigate(Routes.ADMIN_COLLECTION) },
                onEditCollection = { navController.navigate(Routes.ADMIN_COLLECTION_EDIT) },
                onPublishers = { navController.navigate(Routes.ADMIN_PUBLISHERS) },
                onCreateQuestion = { navController.navigate(Routes.ADMIN_QUESTION) },
                onEditQuestions = { navController.navigate(Routes.ADMIN_BROWSE) },
            )
        }
        composable(Routes.ADMIN_DASHBOARD) {
            AdminDashboardScreen(onBack = { navController.popBackStack() })
        }
        composable(Routes.ADMIN_COLLECTION) {
            AdminCollectionScreen(onBack = { navController.popBackStack() })
        }
        composable(Routes.ADMIN_COLLECTION_EDIT) {
            AdminCollectionEditScreen(onBack = { navController.popBackStack() })
        }
        composable(Routes.ADMIN_PUBLISHERS) {
            AdminPublishersScreen(onBack = { navController.popBackStack() })
        }
        composable(Routes.ADMIN_QUESTION) {
            AdminQuestionScreen(onBack = { navController.popBackStack() })
        }
        composable(Routes.ADMIN_BROWSE) {
            AdminBrowseScreen(
                onBack = { navController.popBackStack() },
                onEditPuzzle = { navController.navigate(Routes.adminPuzzle(it)) },
            )
        }
        composable(
            route = Routes.ADMIN_PUZZLE,
            arguments = listOf(navArgument("puzzleId") { type = NavType.StringType }),
        ) { backStackEntry ->
            AdminPuzzleEditScreen(
                puzzleId = backStackEntry.arguments?.getString("puzzleId").orEmpty(),
                onBack = { navController.popBackStack() },
            )
        }
    }
}
