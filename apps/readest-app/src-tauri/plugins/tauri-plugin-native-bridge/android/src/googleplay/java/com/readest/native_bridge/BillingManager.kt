package com.readest.native_bridge

import android.app.Activity
import android.content.Context
import android.util.Log
import com.android.billingclient.api.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.ConnectionResult
import java.text.SimpleDateFormat
import java.util.*

class BillingManager(private val activity: Activity) : PurchasesUpdatedListener {
    private lateinit var billingClient: BillingClient
    private val productsCache = mutableMapOf<String, ProductDetails>()
    // « product:basePlan » ids (Lis et Lead Plus: one subscription, a monthly and
    // a yearly base plan) -> the offer to buy for that base plan.
    private val offerTokens = mutableMapOf<String, String>()
    private var purchaseCallback: ((PurchaseData?) -> Unit)? = null
    private val scope = CoroutineScope(Dispatchers.Main)
    private val isGooglePlayAvailable: Boolean by lazy {
        val availability = GoogleApiAvailability.getInstance()
        val resultCode = availability.isGooglePlayServicesAvailable(activity)
        resultCode == ConnectionResult.SUCCESS
    }
    
    companion object {
        private const val TAG = "BillingManager"
    }

    fun isBillingAvailable(): Boolean {
        return isGooglePlayAvailable
    }

    fun initialize(callback: (Boolean) -> Unit) {
        if (!isGooglePlayAvailable) {
            Log.d(TAG, "Google Play Services not available, skipping billing setup")
            callback(false)
            return
        }
        // Asked again at every offer: one connection is enough.
        if (::billingClient.isInitialized && billingClient.isReady) {
            callback(true)
            return
        }

        billingClient = BillingClient.newBuilder(activity)
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build()

        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(billingResult: BillingResult) {
                if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
                    Log.d(TAG, "Billing client setup finished successfully")
                    callback(true)
                } else {
                    Log.e(TAG, "Billing setup failed: ${billingResult.debugMessage}")
                    callback(false)
                }
            }

            override fun onBillingServiceDisconnected() {
                Log.w(TAG, "Billing service disconnected")
                // Try to reconnect
                initialize { }
            }
        })
    }

    fun fetchProducts(productIds: List<String>, callback: (List<ProductData>) -> Unit) {
        if (!::billingClient.isInitialized || !billingClient.isReady) {
            Log.e(TAG, "Billing client not ready")
            callback(emptyList())
            return
        }

        scope.launch {
            val products = mutableListOf<ProductData>()
            
            // Check for subscription products
            val subsIds = productIds.filter {
                it.contains(":") || it.contains("monthly") || it.contains("yearly") || it.contains("subscription")
            }
            
            if (subsIds.isNotEmpty()) {
                fetchProductsOfType(subsIds, BillingClient.ProductType.SUBS) { found ->
                    withRenewal(found) { subProducts ->
                        products.addAll(subProducts)

                        // Then fetch in-app products
                        val inAppIds = productIds - subsIds.toSet()
                        if (inAppIds.isNotEmpty()) {
                            fetchProductsOfType(inAppIds, BillingClient.ProductType.INAPP) { inAppProducts ->
                                products.addAll(inAppProducts)
                                callback(products)
                            }
                        } else {
                            callback(products)
                        }
                    }
                }
            } else {
                // Only in-app products
                fetchProductsOfType(productIds, BillingClient.ProductType.INAPP) { inAppProducts ->
                    products.addAll(inAppProducts)
                    callback(products)
                }
            }
        }
    }

    private fun fetchProductsOfType(
        productIds: List<String>, 
        productType: String, 
        callback: (List<ProductData>) -> Unit
    ) {
        val productList = productIds.map { it.substringBefore(':') }.distinct().map { productId ->
            QueryProductDetailsParams.Product.newBuilder()
                .setProductId(productId)
                .setProductType(productType)
                .build()
        }

        val params = QueryProductDetailsParams.newBuilder()
            .setProductList(productList)
            .build()

        billingClient.queryProductDetailsAsync(params) { billingResult, queryResult ->
            // Billing Library 8 returns a result object, not the list itself.
            val productDetailsList = queryResult.productDetailsList
            if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
                val products = productDetailsList.flatMap { productDetails ->
                    // Cache for purchase later
                    productsCache[productDetails.productId] = productDetails
                    val withBasePlan = productIds.filter {
                        it.contains(':') && it.substringBefore(':') == productDetails.productId
                    }
                    if (productType == BillingClient.ProductType.SUBS && withBasePlan.isNotEmpty()) {
                        return@flatMap withBasePlan.mapNotNull { requested ->
                            val basePlan = requested.substringAfter(':')
                            val offers = productDetails.subscriptionOfferDetails.orEmpty()
                                .filter { it.basePlanId == basePlan }
                            // Google Play only returns the offers this reader may take:
                            // the free trial comes first, else the plain base plan.
                            val trial = offers.firstOrNull { freeDays(it) > 0 }
                            val offer = trial ?: offers.firstOrNull { it.offerId == null }
                                ?: offers.firstOrNull()
                            val phase = offer?.pricingPhases?.pricingPhaseList?.lastOrNull()
                            if (offer == null || phase == null) return@mapNotNull null
                            offerTokens[requested] = offer.offerToken
                            ProductData(
                                id = requested,
                                title = productDetails.title,
                                description = productDetails.description,
                                price = phase.formattedPrice,
                                priceCurrencyCode = phase.priceCurrencyCode,
                                priceAmountMicros = phase.priceAmountMicros,
                                productType = "subscription",
                                trialDays = trial?.let { freeDays(it) } ?: 0
                            )
                        }
                    }

                    listOfNotNull(when (productType) {
                        BillingClient.ProductType.SUBS -> {
                            val offer = productDetails.subscriptionOfferDetails?.firstOrNull()
                            val pricingPhase = offer?.pricingPhases?.pricingPhaseList?.firstOrNull()
                            
                            pricingPhase?.let {
                                ProductData(
                                    id = productDetails.productId,
                                    title = productDetails.title,
                                    description = productDetails.description,
                                    price = it.formattedPrice,
                                    priceCurrencyCode = it.priceCurrencyCode,
                                    priceAmountMicros = it.priceAmountMicros,
                                    productType = "subscription"
                                )
                            }
                        }
                        BillingClient.ProductType.INAPP -> {
                            val oneTimeOffer = productDetails.oneTimePurchaseOfferDetails
                            
                            oneTimeOffer?.let {
                                ProductData(
                                    id = productDetails.productId,
                                    title = productDetails.title,
                                    description = productDetails.description,
                                    price = it.formattedPrice,
                                    priceCurrencyCode = it.priceCurrencyCode,
                                    priceAmountMicros = it.priceAmountMicros,
                                    productType = "consumable"
                                )
                            }
                        }
                        else -> null
                    })
                }
                callback(products)
            } else {
                Log.e(TAG, "Failed to fetch products: ${billingResult.debugMessage}")
                callback(emptyList())
            }
        }
    }

    // Says, for the subscriptions this reader has, whether they go on or were stopped.
    private fun withRenewal(products: List<ProductData>, callback: (List<ProductData>) -> Unit) {
        val params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.SUBS)
            .build()
        billingClient.queryPurchasesAsync(params) { billingResult, purchases ->
            val held =
                if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) purchases
                else emptyList()
            callback(products.map { product ->
                val own = held.filter {
                    it.purchaseState == Purchase.PurchaseState.PURCHASED &&
                        product.id.substringBefore(':') in it.products
                }
                if (own.isEmpty()) product
                else product.copy(renews = own.any { it.isAutoRenewing })
            })
        }
    }

    // The free days an offer starts with (its period is written « P1W », « P7D »), else 0.
    private fun freeDays(offer: ProductDetails.SubscriptionOfferDetails): Int {
        val first = offer.pricingPhases.pricingPhaseList.firstOrNull() ?: return 0
        if (first.priceAmountMicros != 0L) return 0
        val period = Regex("P(?:(\\d+)Y)?(?:(\\d+)M)?(?:(\\d+)W)?(?:(\\d+)D)?")
            .matchEntire(first.billingPeriod) ?: return 0
        val (years, months, weeks, days) = period.destructured
        fun n(value: String) = value.toIntOrNull() ?: 0
        return (n(years) * 365 + n(months) * 30 + n(weeks) * 7 + n(days)) *
            maxOf(1, first.billingCycleCount)
    }

    fun purchaseProduct(productId: String, callback: (PurchaseData?) -> Unit) {
        val productDetails = productsCache[productId.substringBefore(':')]
        if (productDetails == null) {
            Log.e(TAG, "Product not found in cache: $productId")
            callback(null)
            return
        }

        purchaseCallback = callback

        val productDetailsParamsList = listOf(
            BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(productDetails)
                .apply {
                    // For subscriptions, the base plan asked for, else the first offer
                    (offerTokens[productId] ?: productDetails.subscriptionOfferDetails?.firstOrNull()?.offerToken)
                        ?.let { setOfferToken(it) }
                }
                .build()
        )

        val billingFlowParams = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(productDetailsParamsList)
            .build()

        val billingResult = billingClient.launchBillingFlow(activity, billingFlowParams)
        
        if (billingResult.responseCode != BillingClient.BillingResponseCode.OK) {
            Log.e(TAG, "Failed to launch billing flow: ${billingResult.debugMessage}")
            callback(null)
            purchaseCallback = null
        }
    }

    /** Null when Google Play could not be asked, which is not « none ». */
    fun restorePurchases(callback: (List<PurchaseData>?) -> Unit) {
        if (!::billingClient.isInitialized || !billingClient.isReady) {
            Log.e(TAG, "Billing client not ready")
            callback(null)
            return
        }

        scope.launch {
            val allPurchases = mutableListOf<PurchaseData>()
            
            // Query in-app purchases
            val inappParams = QueryPurchasesParams.newBuilder()
                .setProductType(BillingClient.ProductType.INAPP)
                .build()
                
            billingClient.queryPurchasesAsync(inappParams) { billingResult, purchases ->
                if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
                    allPurchases.addAll(paid(purchases))
                }
                
                // Query subscription purchases
                val subsParams = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build()
                    
                billingClient.queryPurchasesAsync(subsParams) { subsResult, purchases ->
                    if (subsResult.responseCode == BillingClient.BillingResponseCode.OK) {
                        allPurchases.addAll(paid(purchases))
                        callback(allPurchases)
                    } else {
                        Log.e(TAG, "Failed to query subscriptions: ${subsResult.debugMessage}")
                        callback(null)
                    }
                }
            }
        }
    }

    override fun onPurchasesUpdated(billingResult: BillingResult, purchases: List<Purchase>?) {
        when (billingResult.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                purchases?.forEach { purchase ->
                    handlePurchase(purchase)
                }
            }
            BillingClient.BillingResponseCode.USER_CANCELED -> {
                Log.d(TAG, "Purchase cancelled by user")
                purchaseCallback?.invoke(null)
                purchaseCallback = null
            }
            else -> {
                Log.e(TAG, "Purchase failed: ${billingResult.debugMessage}")
                purchaseCallback?.invoke(null)
                purchaseCallback = null
            }
        }
    }

    // Google Play gives the money back, and ends the subscription, three days after a
    // purchase that the app never acknowledged.
    private fun acknowledge(purchase: Purchase) {
        if (purchase.isAcknowledged) return
        val acknowledgePurchaseParams = AcknowledgePurchaseParams.newBuilder()
            .setPurchaseToken(purchase.purchaseToken)
            .build()

        billingClient.acknowledgePurchase(acknowledgePurchaseParams) { billingResult ->
            if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
                Log.d(TAG, "Purchase acknowledged")
            } else {
                Log.e(TAG, "Failed to acknowledge: ${billingResult.debugMessage}")
            }
        }
    }

    // « purchased »: paid, and the app never knew (closed meanwhile, as when the
    // bank's own app has to agree). « restored »: the others.
    private fun paid(purchases: List<Purchase>): List<PurchaseData> =
        purchases.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }.map { purchase ->
            acknowledge(purchase)
            convertToPurchaseData(purchase, if (purchase.isAcknowledged) "restored" else "purchased")
        }

    private fun handlePurchase(purchase: Purchase) {
        val paid = purchase.purchaseState == Purchase.PurchaseState.PURCHASED
        val waiting = purchaseCallback
        purchaseCallback = null
        if (waiting == null) {
            // Taken in Google Play itself, or paid later (cash, bank): no window waits
            // for it. Not acknowledged here, so that the page, told at once, finds it
            // « purchased » (restorePurchases), now or at the next opening.
            if (paid) NativeBridgePlugin.getInstance()?.tellPage("lel-achat-recu")
            return
        }
        if (paid) {
            acknowledge(purchase)
            waiting(convertToPurchaseData(purchase, "purchased"))
        } else {
            // Nothing is bought yet: the page must not wait.
            waiting(convertToPurchaseData(purchase, "pending"))
        }
    }

    private fun convertToPurchaseData(purchase: Purchase, state: String): PurchaseData {
        val dateFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
        dateFormat.timeZone = TimeZone.getTimeZone("UTC")
        
        return PurchaseData(
            platform = "android",
            productId = purchase.products.firstOrNull() ?: "",
            orderId = purchase.orderId ?: purchase.purchaseToken,
            purchaseToken = purchase.purchaseToken,
            purchaseDate = dateFormat.format(Date(purchase.purchaseTime)),
            purchaseState = state,
        )
    }
}