import StoreKit
import os

private let logger = Logger(subsystem: Bundle.main.bundleIdentifier!, category: "StoreKitManager")

class StoreKitManager: NSObject, SKProductsRequestDelegate, SKPaymentTransactionObserver {
  static let shared = StoreKitManager()

  // Several may run at once: the prices for the offer, and the look at the trial.
  private var productRequests: [SKProductsRequest: ([SKProduct]) -> Void] = [:]
  private var purchaseHandler: ((Result<SKPaymentTransaction, Error>) -> Void)?
  /// A purchase came that no window waits for.
  var onLatePurchase: (() -> Void)?

  private override init() {
    super.init()
  }

  private var observing = false

  /// Asked at every offer: one observer is enough.
  func initialize() {
    guard !observing else { return }
    observing = true
    SKPaymentQueue.default().add(self)
  }

  deinit {
    SKPaymentQueue.default().remove(self)
  }

  func fetchProducts(productIds: [String], completion: @escaping ([SKProduct]) -> Void) {
    let request = SKProductsRequest(productIdentifiers: Set(productIds))
    request.delegate = self
    DispatchQueue.main.async { [weak self] in
      self?.productRequests[request] = completion
      request.start()
    }
  }

  struct SubscriptionFacts {
    /// The free days it starts with, for a reader who still has a right to them.
    var trialDays = 0
    /// Renewed at the end of the period, or stopped by the reader; nil without a subscription.
    var renews: Bool?
  }

  /// What only StoreKit 2 (iOS 15) knows: whether a trial was already taken, and
  /// whether the subscription goes on.
  func subscriptionFacts(
    productIds: [String], completion: @escaping ([String: SubscriptionFacts]) -> Void
  ) {
    guard #available(iOS 15.0, macOS 12.0, *) else {
      completion([:])
      return
    }
    Task {
      var facts: [String: SubscriptionFacts] = [:]
      let products = (try? await StoreKit.Product.products(for: productIds)) ?? []
      for product in products {
        guard let subscription = product.subscription else { continue }
        var fact = SubscriptionFacts()
        if let offer = subscription.introductoryOffer,
          offer.paymentMode == .freeTrial,
          await subscription.isEligibleForIntroOffer
        {
          let unit: Int
          switch offer.period.unit {
          case .day: unit = 1
          case .week: unit = 7
          case .month: unit = 30
          case .year: unit = 365
          @unknown default: unit = 0
          }
          fact.trialDays = unit * offer.period.value * max(1, offer.periodCount)
        }
        for status in (try? await subscription.status) ?? [] {
          guard status.state == .subscribed || status.state == .inGracePeriod,
            let renewal = try? status.renewalInfo.payloadValue
          else { continue }
          fact.renews = (fact.renews ?? false) || renewal.willAutoRenew
        }
        facts[product.id] = fact
      }
      let found = facts
      DispatchQueue.main.async { completion(found) }
    }
  }

  func purchase(
    product: SKProduct, completion: @escaping (Result<SKPaymentTransaction, Error>) -> Void
  ) {
    guard SKPaymentQueue.canMakePayments() else {
      completion(
        .failure(
          NSError(
            domain: "iap", code: 0, userInfo: [NSLocalizedDescriptionKey: "Purchases disabled."])))
      return
    }
    purchaseHandler = completion
    let payment = SKPayment(product: product)
    SKPaymentQueue.default().add(payment)
  }

  struct OwnedPurchase {
    let productId: String
    let transactionId: String
    let originalTransactionId: String
    let date: Date
  }

  enum RestoreFailure: Error {
    case cancelled
    case unreachable
  }

  /// What this reader has now: the latest transaction of each subscription under
  /// way. Only StoreKit 2 (iOS 15) says that; the older way gives back every period
  /// ever paid. `silent`: only what the iPhone knows already. Otherwise, when it
  /// knows of none, the App Store is asked, with its own password window.
  func ownedPurchases(
    silent: Bool, completion: @escaping (Result<[OwnedPurchase], RestoreFailure>) -> Void
  ) {
    guard #available(iOS 15.0, macOS 12.0, *) else {
      completion(.success([]))
      return
    }
    Task {
      var owned = await StoreKitManager.entitlements()
      var failure: RestoreFailure?
      if owned.isEmpty && !silent {
        do {
          try await AppStore.sync()
          owned = await StoreKitManager.entitlements()
        } catch StoreKitError.userCancelled {
          failure = .cancelled
        } catch {
          logger.error("Restore purchases failed: \(error.localizedDescription)")
          failure = .unreachable
        }
      }
      let result: Result<[OwnedPurchase], RestoreFailure>
      if let failure = failure {
        result = .failure(failure)
      } else {
        result = .success(owned)
      }
      DispatchQueue.main.async { completion(result) }
    }
  }

  @available(iOS 15.0, macOS 12.0, *)
  private static func entitlements() async -> [OwnedPurchase] {
    var owned: [OwnedPurchase] = []
    for await entitlement in StoreKit.Transaction.currentEntitlements {
      guard case .verified(let transaction) = entitlement else { continue }
      owned.append(
        OwnedPurchase(
          productId: transaction.productID,
          transactionId: String(transaction.id),
          originalTransactionId: String(transaction.originalID),
          date: transaction.purchaseDate))
    }
    return owned
  }

  // MARK: - SKProductsRequestDelegate
  func productsRequest(_ request: SKProductsRequest, didReceive response: SKProductsResponse) {
    DispatchQueue.main.async { [weak self] in
      self?.productRequests.removeValue(forKey: request)?(response.products)
    }
  }

  func request(_ request: SKRequest, didFailWithError error: Error) {
    DispatchQueue.main.async { [weak self] in
      logger.error("Products request failed: \(error.localizedDescription)")
      guard let request = request as? SKProductsRequest else { return }
      self?.productRequests.removeValue(forKey: request)?([])
    }
  }

  // MARK: - SKPaymentTransactionObserver
  func paymentQueue(
    _ queue: SKPaymentQueue, updatedTransactions transactions: [SKPaymentTransaction]
  ) {
    for transaction in transactions {
      switch transaction.transactionState {
      case .purchased:
        SKPaymentQueue.default().finishTransaction(transaction)
        // Nobody waiting: a renewal, or a purchase paid after all (a new card, new
        // terms, a parent). The page is told, and `ownedPurchases` finds it.
        DispatchQueue.main.async { [weak self] in
          guard let handler = self?.purchaseHandler else {
            self?.onLatePurchase?()
            return
          }
          self?.purchaseHandler = nil
          handler(.success(transaction))
        }
      case .failed:
        SKPaymentQueue.default().finishTransaction(transaction)
        let error =
          transaction.error
          ?? NSError(
            domain: "iap", code: -1, userInfo: [NSLocalizedDescriptionKey: "Unknown purchase error"]
          )
        DispatchQueue.main.async { [weak self] in
          self?.purchaseHandler?(.failure(error))
          self?.purchaseHandler = nil
        }
      case .restored:
        SKPaymentQueue.default().finishTransaction(transaction)
      case .deferred:
        // « Ask to Buy »: a parent answers later. Nothing is bought yet, the page
        // must not wait; once agreed, it finds the purchase at an opening.
        DispatchQueue.main.async { [weak self] in
          self?.purchaseHandler?(
            .failure(
              NSError(
                domain: "iap", code: -2,
                userInfo: [NSLocalizedDescriptionKey: "Waiting for approval"])))
          self?.purchaseHandler = nil
        }
      case .purchasing:
        break
      @unknown default:
        break
      }
    }
  }
}
