import StoreKit
import os

private let logger = Logger(subsystem: Bundle.main.bundleIdentifier!, category: "StoreKitManager")

class StoreKitManager: NSObject, SKProductsRequestDelegate, SKPaymentTransactionObserver {
  static let shared = StoreKitManager()

  private var productsRequest: SKProductsRequest?
  private var productResponseHandler: (([SKProduct]) -> Void)?
  private var purchaseHandler: ((Result<SKPaymentTransaction, Error>) -> Void)?
  private var restoreHandler: (([SKPaymentTransaction]) -> Void)?
  // Kept as they come: finished at once, they may have left the queue by its end.
  private var restored: [SKPaymentTransaction] = []

  private override init() {
    super.init()
  }

  func initialize() {
    SKPaymentQueue.default().add(self)
  }

  deinit {
    SKPaymentQueue.default().remove(self)
  }

  func fetchProducts(productIds: [String], completion: @escaping ([SKProduct]) -> Void) {
    let ids = Set(productIds)
    productsRequest = SKProductsRequest(productIdentifiers: ids)
    productsRequest?.delegate = self
    productResponseHandler = completion
    productsRequest?.start()
  }

  /// The free days each subscription starts with, for a reader who still has a right
  /// to them: only StoreKit 2 (iOS 15) knows whether a trial was already taken.
  func trialDays(productIds: [String], completion: @escaping ([String: Int]) -> Void) {
    guard #available(iOS 15.0, macOS 12.0, *) else {
      completion([:])
      return
    }
    Task {
      var days: [String: Int] = [:]
      let products = (try? await StoreKit.Product.products(for: productIds)) ?? []
      for product in products {
        guard let subscription = product.subscription,
          let offer = subscription.introductoryOffer,
          offer.paymentMode == .freeTrial,
          await subscription.isEligibleForIntroOffer
        else { continue }
        let unit: Int
        switch offer.period.unit {
        case .day: unit = 1
        case .week: unit = 7
        case .month: unit = 30
        case .year: unit = 365
        @unknown default: unit = 0
        }
        days[product.id] = unit * offer.period.value * max(1, offer.periodCount)
      }
      let found = days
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

  func restorePurchases(completion: @escaping ([SKPaymentTransaction]) -> Void) {
    restoreHandler = completion
    restored = []
    SKPaymentQueue.default().restoreCompletedTransactions()
  }

  // MARK: - SKProductsRequestDelegate
  func productsRequest(_ request: SKProductsRequest, didReceive response: SKProductsResponse) {
    DispatchQueue.main.async { [weak self] in
      self?.productResponseHandler?(response.products)
      self?.productResponseHandler = nil
    }
  }

  func request(_ request: SKRequest, didFailWithError error: Error) {
    DispatchQueue.main.async { [weak self] in
      logger.error("Products request failed: \(error.localizedDescription)")
      self?.productResponseHandler?([])
      self?.productResponseHandler = nil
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
        DispatchQueue.main.async { [weak self] in
          self?.purchaseHandler?(.success(transaction))
          self?.purchaseHandler = nil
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
        DispatchQueue.main.async { [weak self] in
          self?.restored.append(transaction)
        }
      case .deferred:
        // « Ask to Buy »: a parent answers later. Nothing is bought yet, the page
        // must not wait; once agreed, « Restaurer mes achats » opens Plus.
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

  func paymentQueueRestoreCompletedTransactionsFinished(_ queue: SKPaymentQueue) {
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }
      self.restoreHandler?(self.restored)
      self.restoreHandler = nil
      self.restored = []
    }
  }

  func paymentQueue(
    _ queue: SKPaymentQueue, restoreCompletedTransactionsFailedWithError error: Error
  ) {
    DispatchQueue.main.async { [weak self] in
      logger.error("Restore purchases failed: \(error.localizedDescription)")
      self?.restoreHandler?([])
      self?.restoreHandler = nil
    }
  }
}
