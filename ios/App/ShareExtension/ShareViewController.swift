import MobileCoreServices
import Social
import UIKit
import UniformTypeIdentifiers

class ShareItem {
    var title: String?
    var type: String?
    var url: String?
}

class ShareViewController: UIViewController {
    private var shareItems: [ShareItem] = []

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        self.extensionContext!.completeRequest(returningItems: [], completionHandler: nil)
    }

    private func sendData() {
        let queryItems = shareItems.map {
            [
                URLQueryItem(name: "title", value: $0.title?.addingPercentEncoding(withAllowedCharacters: .urlHostAllowed) ?? ""),
                URLQueryItem(name: "description", value: ""),
                URLQueryItem(name: "type", value: $0.type?.addingPercentEncoding(withAllowedCharacters: .urlHostAllowed) ?? ""),
                URLQueryItem(name: "url", value: $0.url?.addingPercentEncoding(withAllowedCharacters: .urlHostAllowed) ?? ""),
            ]
        }.flatMap { $0 }
        var urlComps = URLComponents(string: "simplebudget://")!
        urlComps.queryItems = queryItems
        openURL(urlComps.url!)
    }

    private func handleTypeText(_ attachment: NSItemProvider) async throws -> ShareItem {
        let results = try await attachment.loadItem(forTypeIdentifier: UTType.text.identifier, options: nil)
        let item = ShareItem()
        item.title = results as? String
        item.type = "text/plain"
        return item
    }

    private func handleTypeUrl(_ attachment: NSItemProvider) async throws -> ShareItem {
        let results = try await attachment.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil)
        let item = ShareItem()
        if let url = results as? URL {
            item.title = url.absoluteString
            item.url = url.absoluteString
        }
        item.type = "text/plain"
        return item
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        shareItems.removeAll()
        guard let extensionItem = extensionContext?.inputItems.first as? NSExtensionItem,
              let attachments = extensionItem.attachments else { return }
        Task {
            try await withThrowingTaskGroup(of: ShareItem.self) { group in
                for attachment in attachments {
                    if attachment.hasItemConformingToTypeIdentifier(UTType.text.identifier) {
                        group.addTask { try await self.handleTypeText(attachment) }
                    } else if attachment.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                        group.addTask { try await self.handleTypeUrl(attachment) }
                    }
                }
                for try await item in group { self.shareItems.append(item) }
            }
            self.sendData()
        }
    }

    @objc func openURL(_ url: URL) {
        var responder: UIResponder? = self
        while responder != nil {
            if let application = responder as? UIApplication {
                application.open(url, options: [:], completionHandler: nil)
                return
            }
            responder = responder?.next
        }
    }
}
