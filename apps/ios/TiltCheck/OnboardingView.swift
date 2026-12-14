// © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-14
//
// Explains how to turn on the TiltCheck Safari extension.
// iOS has no public URL that opens Settings > Safari > Extensions, so this screen
// gives instructions only.

import SwiftUI

struct OnboardingStep: Identifiable {
    let id: Int
    let title: String
    let detail: String
}

struct OnboardingView: View {
    private let steps: [OnboardingStep] = [
        OnboardingStep(
            id: 1,
            title: "Open Settings",
            detail: "Leave this app and open the Settings app."
        ),
        OnboardingStep(
            id: 2,
            title: "Go to Safari > Extensions",
            detail: "On iOS 17: Settings > Safari > Extensions. On iOS 18 and later: Settings > Apps > Safari > Extensions."
        ),
        OnboardingStep(
            id: 3,
            title: "Turn on TiltCheck",
            detail: "Tap TiltCheck and switch on Allow Extension."
        ),
        OnboardingStep(
            id: 4,
            title: "Allow it on the sites you play",
            detail: "Under Permissions, set the sites you want covered to Allow. TiltCheck only runs where you allow it."
        ),
        OnboardingStep(
            id: 5,
            title: "Check it in Safari",
            detail: "In Safari, tap the extensions button in the address bar and pick TiltCheck to see your brakes and limits."
        ),
    ]

    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Brakes for your browser")
                            .font(.title2.bold())
                        Text("TiltCheck adds spin pauses, session limits, and cash-out reminders inside Safari. It reads the page. It never touches your money or your accounts.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 4)
                }

                Section("Turn on the extension") {
                    ForEach(steps) { step in
                        HStack(alignment: .top, spacing: 12) {
                            Text("\(step.id)")
                                .font(.headline)
                                .frame(width: 28, height: 28)
                                .background(Circle().fill(Color.accentColor.opacity(0.15)))
                            VStack(alignment: .leading, spacing: 4) {
                                Text(step.title).font(.headline)
                                Text(step.detail)
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                        }
                        .padding(.vertical, 2)
                    }
                }

                Section {
                    Text("This app cannot open the Safari extension settings for you. iOS keeps that screen in Settings.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    Text("Need to talk to someone now? Call or text 1-800-GAMBLER.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("TiltCheck")
        }
    }
}

#Preview {
    OnboardingView()
}
