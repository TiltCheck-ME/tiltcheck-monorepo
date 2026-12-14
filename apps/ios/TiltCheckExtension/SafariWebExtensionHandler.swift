// © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-14
//
// Native side of the TiltCheck Safari Web Extension.
// The web extension does not call browser.runtime.sendNativeMessage today, so this
// handler only acknowledges messages. Message contents are not logged.

import SafariServices
import os.log

final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    private let logger = Logger(subsystem: "me.tiltcheck.app.extension", category: "native-messaging")

    func beginRequest(with context: NSExtensionContext) {
        let request = context.inputItems.first as? NSExtensionItem
        let hasMessage = request?.userInfo?[SFExtensionMessageKey] != nil
        logger.debug("Native message received (has payload: \(hasMessage, privacy: .public))")

        let response = NSExtensionItem()
        response.userInfo = [SFExtensionMessageKey: ["ok": true]]
        context.completeRequest(returningItems: [response], completionHandler: nil)
    }
}
