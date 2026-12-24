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
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "diagnose", returnType: CAPPluginReturnPromise)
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
        guard AppStore.canMakePayments else {
            return call.resolve(["products": [], "restricted": true])
        }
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
            let (ids, skipped) = await ownedIds()
            call.resolve(["ids": ids, "skipped": skipped])
        }
    }

    /// What an error report needs to tell a purchase problem apart from another: whether this phone may buy at all (Screen
    /// Time and parental limits can say no), which country's App Store it is, and which App Store the app came from
    /// (production, TestFlight's sandbox, or Xcode). None of it says who the person is.
    @objc func diagnose(_ call: CAPPluginCall) {
        Task {
            var result: [String: Any] = ["canMakePayments": AppStore.canMakePayments]
            if let storefront = await Storefront.current {
                result["storefront"] = storefront.countryCode
            }
            do {
                switch try await AppTransaction.shared {
                case .verified(let app), .unverified(let app, _):
                    result["environment"] = app.environment.rawValue
                    result["appVersion"] = app.appVersion
                }
            } catch {
                result["environment"] = "unknown: \(why(error))"
            }
            call.resolve(result)
        }
    }

    @objc func buy(_ call: CAPPluginCall) {
        guard AppStore.canMakePayments else { return call.reject("Purchases are restricted on this device") }
        guard let id = call.getString("id") else { return call.reject("No product given") }
        Task {
            do {
                guard let product = try await Product.products(for: [id]).first,
                      !product.displayPrice.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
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
                let (ids, skipped) = await ownedIds()
                call.resolve(["ids": ids, "skipped": skipped])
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

    /// The products owned, and the ones the App Store lists but that don't count (not verified, or refunded), with why.
    private func ownedIds() async -> ([String], [String]) {
        var ids: [String] = []
        var skipped: [String] = []
        for await entitlement in Transaction.currentEntitlements {
            switch entitlement {
            case .verified(let transaction):
                if transaction.revocationDate == nil {
                    ids.append(transaction.productID)
                } else {
                    skipped.append("\(transaction.productID): refunded")
                }
            case .unverified(let transaction, let error):
                skipped.append("\(transaction.productID): not verified (\(why(error)))")
            }
        }
        return (ids, skipped)
    }
}
