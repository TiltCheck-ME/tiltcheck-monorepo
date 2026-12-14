// © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-14
//
// Placeholder buddy list in the style of a classic AIM window.
// Sign-in will be Discord login, with buddies taken from Discord. Telegram login may be
// added later as a second option. No networking yet: the sign-in button is disabled and
// every group is empty.

import SwiftUI

struct Buddy: Identifiable, Hashable {
    let id: String
    let name: String
}

struct BuddyGroup: Identifiable {
    let id: String
    let title: String
    let buddies: [Buddy]
}

private enum AimStyle {
    static let headerTop = Color(red: 1.0, green: 0.86, blue: 0.25)
    static let headerBottom = Color(red: 0.98, green: 0.72, blue: 0.10)
    static let windowBlue = Color(red: 0.12, green: 0.25, blue: 0.62)
    static let groupText = Color(red: 0.10, green: 0.10, blue: 0.10)
}

struct BuddyListView: View {
    // Empty until Discord sign-in and a backend exist.
    private let groups: [BuddyGroup] = [
        BuddyGroup(id: "online", title: "Buddies", buddies: []),
        BuddyGroup(id: "away", title: "Away", buddies: []),
    ]

    @State private var expanded: Set<String> = ["online", "away"]

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                header
                List {
                    ForEach(groups) { group in
                        Section {
                            if expanded.contains(group.id) {
                                if group.buddies.isEmpty {
                                    Text("No one here yet")
                                        .font(.footnote)
                                        .foregroundStyle(.secondary)
                                } else {
                                    ForEach(group.buddies) { buddy in
                                        Text(buddy.name)
                                    }
                                }
                            }
                        } header: {
                            groupHeader(group)
                        }
                    }

                    Section {
                        emptyState
                    }
                }
                .listStyle(.plain)
            }
            .navigationTitle("Buddy List")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    private var header: some View {
        HStack(spacing: 12) {
            Image(systemName: "figure.walk")
                .font(.system(size: 28, weight: .bold))
                .foregroundStyle(AimStyle.windowBlue)
            VStack(alignment: .leading, spacing: 2) {
                Text("TiltCheck Buddy List")
                    .font(.headline)
                    .foregroundStyle(AimStyle.groupText)
                Text("My status: Signed off")
                    .font(.caption)
                    .foregroundStyle(AimStyle.groupText.opacity(0.7))
            }
            Spacer()
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(
            LinearGradient(
                colors: [AimStyle.headerTop, AimStyle.headerBottom],
                startPoint: .top,
                endPoint: .bottom
            )
        )
        .overlay(alignment: .bottom) {
            Rectangle().fill(AimStyle.windowBlue).frame(height: 2)
        }
    }

    private func groupHeader(_ group: BuddyGroup) -> some View {
        Button {
            if expanded.contains(group.id) {
                expanded.remove(group.id)
            } else {
                expanded.insert(group.id)
            }
        } label: {
            HStack(spacing: 6) {
                Image(systemName: expanded.contains(group.id) ? "arrowtriangle.down.fill" : "arrowtriangle.right.fill")
                    .font(.system(size: 9))
                Text("\(group.title) (\(group.buddies.count)/\(group.buddies.count))")
                    .font(.subheadline.bold())
                Spacer()
            }
            .foregroundStyle(AimStyle.windowBlue)
        }
        .buttonStyle(.plain)
    }

    private var emptyState: some View {
        VStack(spacing: 12) {
            Image(systemName: "person.2.circle")
                .font(.system(size: 44))
                .foregroundStyle(.secondary)
            Text("Real friends coming soon")
                .font(.headline)
            Text("Your buddies will come from Discord. Sign in with Discord to see who is around and check in with each other.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Button {
                // Discord sign-in is not built yet.
            } label: {
                Label("Sign in with Discord", systemImage: "person.crop.circle.badge.checkmark")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .tint(Color(red: 0.345, green: 0.396, blue: 0.949))
            .disabled(true)
            Text("Coming soon. Telegram sign-in may be added later.")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 16)
        .listRowSeparator(.hidden)
    }
}

#Preview {
    BuddyListView()
}
