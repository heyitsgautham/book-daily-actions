package com.dailypage.v2.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoStories
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.dailypage.v2.AppContainer
import com.dailypage.v2.ui.library.LibraryScreen
import com.dailypage.v2.ui.library.LibraryViewModel
import com.dailypage.v2.ui.profile.ProfileScreen
import com.dailypage.v2.ui.profile.ProfileViewModel
import com.dailypage.v2.ui.stats.StatsScreen
import com.dailypage.v2.ui.stats.StatsViewModel
import com.dailypage.v2.ui.theme.LocalDailyPageTokens
import com.dailypage.v2.ui.today.TodayScreen
import com.dailypage.v2.ui.today.TodayViewModel

enum class Tab(val route: String, val label: String, val icon: ImageVector) {
    Today("today", "Today", Icons.Outlined.Home),
    Library("library", "Library", Icons.Outlined.AutoStories),
    Stats("stats", "Stats", Icons.Outlined.BarChart),
    Profile("profile", "Profile", Icons.Outlined.Person)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RootNav(container: AppContainer) {
    val nav = rememberNavController()
    val tokens = LocalDailyPageTokens.current
    val entry by nav.currentBackStackEntryAsState()
    val currentRoute = entry?.destination?.route
    // The window shrinks above the keyboard, so the tab bar would sit on top
    // of it and cover the field being typed in. Typing hides the bar.
    val showTabBar = !WindowInsets.isImeVisible
    // viewModel {} keeps each tab's view model in its back stack entry, so it
    // survives a rotation and is cleared when the tab leaves the back stack.

    Box(modifier = Modifier.fillMaxSize().background(tokens.paper)) {
        NavHost(
            navController = nav,
            startDestination = Tab.Today.route,
            modifier = Modifier.fillMaxSize().padding(bottom = if (showTabBar) 80.dp else 0.dp)
        ) {
            composable(Tab.Today.route) {
                val vm = viewModel { TodayViewModel(container.planRepo, container.settings, container.db) }
                val state by vm.state.collectAsState()
                TodayScreen(state, vm)
            }
            composable(Tab.Library.route) {
                val vm = viewModel { LibraryViewModel(container.db, container.seedLoader) }
                val state by vm.state.collectAsState()
                LibraryScreen(state, vm)
            }
            composable(Tab.Stats.route) {
                val vm = viewModel { StatsViewModel(container.planRepo, container.db) }
                val state by vm.state.collectAsState()
                StatsScreen(state)
            }
            composable(Tab.Profile.route) {
                val vm = viewModel { ProfileViewModel(container.settings, container) }
                val state by vm.state.collectAsState()
                ProfileScreen(state, vm)
            }
        }

        if (showTabBar) {
            TabBar(
                current = currentRoute,
                tokens = tokens,
                onSelect = { tab ->
                    nav.navigate(tab.route) {
                        popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                        launchSingleTop = true
                        restoreState = true
                    }
                },
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
    }
}

@Composable
private fun TabBar(
    current: String?,
    tokens: com.dailypage.v2.ui.theme.DailyPageTokens,
    onSelect: (Tab) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(16.dp)
            .clip(RoundedCornerShape(28.dp))
            .background(tokens.paper2)
            .padding(vertical = 8.dp, horizontal = 8.dp)
            .testTag("tab-bar"),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Tab.values().forEach { tab ->
            val selected = current == tab.route
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(20.dp))
                    .clickable { onSelect(tab) }
                    .padding(vertical = 8.dp)
                    .testTag("tab-${tab.route}")
            ) {
                Icon(
                    imageVector = tab.icon,
                    contentDescription = tab.label,
                    tint = if (selected) tokens.amber else tokens.inkSoft,
                    modifier = Modifier.height(22.dp)
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = tab.label,
                    fontSize = 10.sp,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                    color = if (selected) tokens.amber else tokens.inkSoft
                )
            }
        }
    }
}
