import Capacitor
import Foundation
import StoreKit

@objc(StoreKitPlugin)
public class StoreKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StoreKitPlugin"
    public let jsName = "BlokbitStoreKit"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProduct", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkEntitlement", returnType: CAPPluginReturnPromise)
    ]

    private var updatesTask: Task<Void, Never>?

    override public func load() {
        updatesTask = Task.detached { [weak self] in
            for await result in Transaction.updates {
                guard let self else { return }
                if let transaction = try? self.verifyTransaction(result) {
                    await transaction.finish()
                }
            }
        }
    }

    deinit {
        updatesTask?.cancel()
    }

    @objc public func getProduct(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.resolve(["available": false])
            return
        }
        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.resolve([
                        "productId": productId,
                        "available": false
                    ])
                    return
                }
                call.resolve([
                    "productId": product.id,
                    "displayName": product.displayName,
                    "displayPrice": product.displayPrice,
                    "available": true
                ])
            } catch {
                call.resolve([
                    "productId": productId,
                    "available": false
                ])
            }
        }
    }

    @objc public func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.resolve(["status": "error", "errorMessage": "Missing productId"])
            return
        }
        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.resolve(["status": "unavailable", "errorMessage": "Product not found"])
                    return
                }
                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    let transaction = try self.verifyTransaction(verification)
                    await transaction.finish()
                    call.resolve([
                        "status": "purchased",
                        "transactionId": String(transaction.id)
                    ])
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                case .pending:
                    call.resolve(["status": "pending"])
                @unknown default:
                    call.resolve(["status": "error", "errorMessage": "Unknown purchase result"])
                }
            } catch {
                call.resolve([
                    "status": "error",
                    "errorMessage": error.localizedDescription
                ])
            }
        }
    }

    @objc public func restorePurchases(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.resolve(["restored": false, "unlocked": false])
            return
        }
        Task {
            do {
                try await AppStore.sync()
                if let transactionId = await self.findActiveTransactionId(for: productId) {
                    call.resolve([
                        "restored": true,
                        "unlocked": true,
                        "transactionId": transactionId
                    ])
                } else {
                    call.resolve([
                        "restored": false,
                        "unlocked": false
                    ])
                }
            } catch {
                call.resolve([
                    "restored": false,
                    "unlocked": false,
                    "errorMessage": error.localizedDescription
                ])
            }
        }
    }

    @objc public func checkEntitlement(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.resolve(["unlocked": false])
            return
        }
        Task {
            if let transactionId = await self.findActiveTransactionId(for: productId) {
                call.resolve([
                    "unlocked": true,
                    "transactionId": transactionId
                ])
            } else {
                call.resolve(["unlocked": false])
            }
        }
    }

    private func findActiveTransactionId(for productId: String) async -> String? {
        for await verification in Transaction.currentEntitlements {
            if let transaction = try? verifyTransaction(verification),
               transaction.productID == productId,
               transaction.revocationDate == nil {
                return String(transaction.id)
            }
        }
        return nil
    }

    private func verifyTransaction<T>(_ result: VerificationResult<T>) throws -> T {
        switch result {
        case .unverified(_, let error):
            throw error
        case .verified(let safe):
            return safe
        }
    }
}
