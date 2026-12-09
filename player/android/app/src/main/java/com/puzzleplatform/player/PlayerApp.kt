package com.puzzleplatform.player

import android.app.Application
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.ui.theme.Cosmetics

class PlayerApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Wire the Context-dependent singletons (Room, WorkManager, sync) once.
        ServiceLocator.init(this)
        Cosmetics.init(this)
    }
}
