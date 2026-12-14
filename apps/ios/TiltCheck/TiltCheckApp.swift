// © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-14

import SwiftUI

@main
struct TiltCheckApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
        }
    }
}

struct RootView: View {
    var body: some View {
        TabView {
            OnboardingView()
                .tabItem { Label("Set Up", systemImage: "safari") }
            BuddyListView()
                .tabItem { Label("Buddy List", systemImage: "person.2") }
        }
    }
}

#Preview {
    RootView()
}
