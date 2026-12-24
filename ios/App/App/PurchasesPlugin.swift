import Capacitor
import StoreKit

/// Sells the sound packs: three one-time In-App Purchases, handled with StoreKit 2. The app keeps no record of
/// who bought what and sends no purchase details anywhere (only failures, to be fixed): the phone asks the App Store what it owns (which also works offline).
@objc(PurchasesPlugin)
public class PurchasesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PurchasesPlugin"
    public let jsName = "Purchases"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "owned", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise)
    ]

    private var updates: Task<Void, Never>?

    /// Purchases that finish outside the app (an "Ask to Buy" a parent approves later, a purchase on another device)
    /// arrive here. They are marked as finished so the App Store does not keep offering them; what is owned is asked
    /// again the next time the Sound packs screen opens.
    override public func load() {
        updates = Task.detached {
            for await update in Transaction.updates {
                if case .verified(let transaction) = update {
                    await transaction.finish()
                }
            }
        }
    }

    deinit {
        updates?.cancel()
    }

    @objc func products(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                let found = try await Product.products(for: ids)
                call.resolve(["products": found.map { ["id": $0.id, "price": $0.displayPrice] }])
            } catch {
                call.reject("Couldn't reach the App Store: \(why(error))", nil, error)
            }
        }
    }

    @objc func owned(_ call: CAPPluginCall) {
        Task {
            call.resolve(["ids": await ownedIds()])
        }
    }

    @objc func buy(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { return call.reject("No product given") }
        Task {
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    return call.reject("The App Store doesn't know this product yet: \(id)")
                }
                switch try await product.purchase() {
                case .success(let verification):
                    guard case .verified(let transaction) = verification else {
                        return call.reject("The App Store could not confirm the purchase")
                    }
                    await transaction.finish()
                    call.resolve(["result": "purchased"])
                case .userCancelled:
                    call.resolve(["result": "cancelled"])
                case .pending:
                    call.resolve(["result": "pending"])
                @unknown default:
                    call.reject("The purchase did not go through (unknown result)")
                }
            } catch {
                call.reject("The purchase did not go through: \(why(error))", nil, error)
            }
        }
    }

    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                call.resolve(["ids": await ownedIds()])
            } catch {
                call.reject("Couldn't reach the App Store: \(why(error))", nil, error)
            }
        }
    }

    /// What went wrong, in words an error report can use (the kind of error and its number tell StoreKit's errors apart).
    private func why(_ error: Error) -> String {
        let e = error as NSError
        return "\(e.localizedDescription) [\(e.domain) \(e.code)]"
    }

    private func ownedIds() async -> [String] {
        var ids: [String] = []
        for await entitlement in Transaction.currentEntitlements {
            if case .verified(let transaction) = entitlement, transaction.revocationDate == nil {
                ids.append(transaction.productID)
            }
        }
        return ids
    }
}
