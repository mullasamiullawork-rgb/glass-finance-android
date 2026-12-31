package com.samiulla.glassfinance

import android.app.Application
import com.samiulla.glassfinance.autotrack.AutoTrackRepository

class GlassFinanceApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Warm the repository so a notification arriving at cold start is handled without delay.
        // Off the main thread: building Room/SharedPreferences on cold start must never
        // block (or crash) the first frame. get() is synchronised, and a failed warm
        // simply retries on the next real access.
        Thread { try { AutoTrackRepository.get(this) } catch (_: Exception) {} }.start()
    }
}
