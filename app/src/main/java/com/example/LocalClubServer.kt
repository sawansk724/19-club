package com.example

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

class LocalClubServer(private val context: Context) {
    private val dbFile = File(context.filesDir, "db.json")
    private val dbLock = Any()
    private val executor = Executors.newCachedThreadPool()
    private val random = SecureRandom()

    @Volatile
    private var running = false
    private var serverSocket: ServerSocket? = null

    var port: Int = 0
        private set

    fun start(): Int {
        if (running) return port
        ensureDb()
        val socket = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        serverSocket = socket
        port = socket.localPort
        running = true
        executor.execute {
            while (running) {
                try {
                    val client = socket.accept()
                    executor.execute { handleClient(client) }
                } catch (_: Exception) {
                    if (!running) break
                }
            }
        }
        return port
    }

    fun stop() {
        running = false
        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }
        executor.shutdownNow()
    }

    private fun nowIso(): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date())
    }

    private fun defaultDb(): JSONObject {
        return JSONObject().apply {
            put("users", JSONArray())
            put("transactions", JSONArray())
            put("bets", JSONArray())
            put(
                "rounds",
                JSONArray().apply {
                    put(JSONObject().put("id", "R-1001").put("game", "aviator").put("mode", "classic").put("crashPoint", 2.34))
                    put(JSONObject().put("id", "R-1002").put("game", "aviator").put("mode", "classic").put("crashPoint", 11.40))
                }
            )
            put(
                "giftCodes",
                JSONObject()
                    .put("19CLUB500", 50.0)
                    .put("WELCOME19", 28.0)
                    .put("AVIATOR19", 100.0)
            )
        }
    }

    private fun ensureDb(): JSONObject {
        synchronized(dbLock) {
            return try {
                if (!dbFile.exists()) {
                    val def = defaultDb()
                    dbFile.writeText(def.toString(2))
                    def
                } else {
                    val txt = dbFile.readText().trim()
                    if (txt.isEmpty()) {
                        val def = defaultDb()
                        dbFile.writeText(def.toString(2))
                        def
                    } else {
                        JSONObject(txt)
                    }
                }
            } catch (_: Exception) {
                val def = defaultDb()
                dbFile.writeText(def.toString(2))
                def
            }
        }
    }

    private fun writeDb(db: JSONObject) {
        synchronized(dbLock) {
            val tmp = File(context.filesDir, "db.json.tmp")
            tmp.writeText(db.toString(2))
            tmp.renameTo(dbFile)
        }
    }

    private fun roundMoney(value: Double): Double {
        return (value * 100.0).roundToLong() / 100.0
    }

    private fun hashPassword(password: String, existingSalt: String? = null): String {
        val salt = existingSalt ?: ByteArray(16).also { random.nextBytes(it) }.joinToString("") { "%02x".format(it) }
        val digest = MessageDigest.getInstance("SHA-256")
            .digest("$salt:$password".toByteArray(StandardCharsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
        return "$salt:$digest"
    }

    private fun verifyPassword(password: String, stored: String): Boolean {
        val parts = stored.split(":")
        if (parts.size != 2) return false
        return hashPassword(password, parts[0]) == stored
    }

    private fun randomHex(bytesCount: Int): String {
        val b = ByteArray(bytesCount)
        random.nextBytes(b)
        return b.joinToString("") { "%02x".format(it) }
    }

    private fun generateMemberName(): String {
        val chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        val sb = StringBuilder("MEMBER")
        repeat(8) { sb.append(chars[random.nextInt(chars.length)]) }
        return sb.toString()
    }

    private fun sanitizeUser(user: JSONObject, db: JSONObject): JSONObject {
        val uid = user.getString("id")
        val allTx = db.optJSONArray("transactions") ?: JSONArray()
        val userTxList = mutableListOf<JSONObject>()
        for (i in 0 until allTx.length()) {
            val t = allTx.getJSONObject(i)
            if (t.optString("userId") == uid) userTxList.add(t)
        }
        userTxList.sortByDescending { it.optString("createdAt") }

        val allBets = db.optJSONArray("bets") ?: JSONArray()
        val userBetList = mutableListOf<JSONObject>()
        for (i in 0 until allBets.length()) {
            val b = allBets.getJSONObject(i)
            if (b.optString("userId") == uid) userBetList.add(b)
        }
        userBetList.sortByDescending { it.optString("createdAt") }

        return JSONObject().apply {
            put("id", uid)
            put("uid", user.optString("uid"))
            put("username", user.optString("username"))
            put("phone", user.optString("phone"))
            put("email", user.optString("email"))
            put("inviteCode", user.optString("inviteCode"))
            put("myInviteCode", user.optString("myInviteCode"))
            put("vipLevel", user.optInt("vipLevel", 1))
            put("vipExp", user.optInt("vipExp", 14586))
            put("vipClaimedLevelUp", user.optBoolean("vipClaimedLevelUp", false))
            put("vipClaimedMonthly", user.optBoolean("vipClaimedMonthly", false))
            put("arWalletActivated", user.optBoolean("arWalletActivated", false))
            put("avatarId", user.optInt("avatarId", 1))
            put("balance", roundMoney(user.optDouble("balance", 0.0)))
            put("bankAccount", user.optString("bankAccount", "427350****022"))
            put("upiId", user.optString("upiId", "club19pay@ybl"))
            put("usdtAddress", user.optString("usdtAddress", "T9ClubTRC20Wallet8891"))
            put("claimedGiftCodes", user.optJSONArray("claimedGiftCodes") ?: JSONArray())
            put("lastWheelSpinAt", user.opt("lastWheelSpinAt") ?: JSONObject.NULL)
            put("lastLogin", user.optString("lastLogin"))
            put("createdAt", user.optString("createdAt"))
            put("transactions", JSONArray(userTxList.take(100)))
            put("bets", JSONArray(userBetList.take(100)))
        }
    }

    private fun handleClient(socket: Socket) {
        socket.use { s ->
            val input = BufferedInputStream(s.getInputStream())
            val out = s.getOutputStream()

            val headerBytes = ByteArrayOutputStream()
            var prev4 = 0
            while (true) {
                val b = input.read()
                if (b == -1) break
                headerBytes.write(b)
                prev4 = (prev4 shl 8) or (b and 0xFF)
                if (prev4 == 0x0D0A0D0A) break
                if (headerBytes.size() > 32768) return
            }

            val headerText = headerBytes.toString("ISO_8859_1")
            val lines = headerText.split("\r\n")
            if (lines.isEmpty()) return
            val reqParts = lines[0].split(" ")
            if (reqParts.size < 2) return

            val method = reqParts[0].uppercase(Locale.US)
            val rawPath = reqParts[1].substringBefore("?")
            var contentLength = 0
            for (line in lines.drop(1)) {
                if (line.startsWith("Content-Length:", ignoreCase = true)) {
                    contentLength = line.substringAfter(":").trim().toIntOrNull() ?: 0
                }
            }

            val bodyStr = if (contentLength > 0) {
                val buf = ByteArray(contentLength)
                var readTotal = 0
                while (readTotal < contentLength) {
                    val r = input.read(buf, readTotal, contentLength - readTotal)
                    if (r == -1) break
                    readTotal += r
                }
                String(buf, 0, readTotal, StandardCharsets.UTF_8)
            } else {
                ""
            }

            if (rawPath.startsWith("/api/")) {
                val (status, json) = handleApi(method, rawPath, bodyStr)
                val payload = json.toString().toByteArray(StandardCharsets.UTF_8)
                writeHttpResponse(out, status, "application/json; charset=utf-8", payload)
            } else {
                serveAsset(out, rawPath)
            }
        }
    }

    private fun writeHttpResponse(out: java.io.OutputStream, status: Int, contentType: String, body: ByteArray) {
        val statusText = when (status) {
            200 -> "OK"
            201 -> "Created"
            400 -> "Bad Request"
            401 -> "Unauthorized"
            404 -> "Not Found"
            409 -> "Conflict"
            429 -> "Too Many Requests"
            else -> "Internal Server Error"
        }
        val headers = (
            "HTTP/1.1 $status $statusText\r\n" +
                "Content-Type: $contentType\r\n" +
                "Content-Length: ${body.size}\r\n" +
                "Cache-Control: no-store\r\n" +
                "Connection: close\r\n\r\n"
            ).toByteArray(StandardCharsets.US_ASCII)
        out.write(headers)
        out.write(body)
        out.flush()
    }

    private fun serveAsset(out: java.io.OutputStream, rawPath: String) {
        val cleanPath = if (rawPath == "/" || rawPath.isBlank()) "index.html" else rawPath.trimStart('/')
        if (cleanPath.contains("..")) {
            writeHttpResponse(out, 404, "text/plain", "Not Found".toByteArray())
            return
        }
        val mime = when {
            cleanPath.endsWith(".html") -> "text/html; charset=utf-8"
            cleanPath.endsWith(".css") -> "text/css; charset=utf-8"
            cleanPath.endsWith(".js") -> "application/javascript; charset=utf-8"
            cleanPath.endsWith(".json") -> "application/json; charset=utf-8"
            else -> "application/octet-stream"
        }
        try {
            val bytes = context.assets.open(cleanPath).use { it.readBytes() }
            writeHttpResponse(out, 200, mime, bytes)
        } catch (_: Exception) {
            try {
                val fallback = context.assets.open("index.html").use { it.readBytes() }
                writeHttpResponse(out, 200, "text/html; charset=utf-8", fallback)
            } catch (_: Exception) {
                writeHttpResponse(out, 404, "text/plain", "Not Found".toByteArray())
            }
        }
    }

    private fun findUserIndex(users: JSONArray, userId: String): Int {
        for (i in 0 until users.length()) {
            val u = users.getJSONObject(i)
            if (u.optString("id") == userId || u.optString("uid") == userId) return i
        }
        return -1
    }

    private fun handleApi(method: String, path: String, bodyStr: String): Pair<Int, JSONObject> {
        val body = try {
            if (bodyStr.isBlank()) JSONObject() else JSONObject(bodyStr)
        } catch (_: Exception) {
            JSONObject()
        }

        synchronized(dbLock) {
            val db = ensureDb()
            val users = db.optJSONArray("users") ?: JSONArray().also { db.put("users", it) }
            val transactions = db.optJSONArray("transactions") ?: JSONArray().also { db.put("transactions", it) }
            val bets = db.optJSONArray("bets") ?: JSONArray().also { db.put("bets", it) }

            return when {
                method == "GET" && path == "/api/health" -> {
                    200 to JSONObject().put("status", "ok").put("brand", "19° CLUB")
                }

                method == "POST" && path == "/api/register" -> {
                    val phone = body.optString("phone", "").trim().replace("\\s+".toRegex(), "")
                    val email = body.optString("email", "").trim().lowercase(Locale.US)
                    val password = body.optString("password", "")
                    val inviteCode = body.optString("inviteCode", "").trim()

                    if (phone.isEmpty() && email.isEmpty()) {
                        return 400 to JSONObject().put("error", "Please enter a valid phone number or email.")
                    }
                    if (phone.isNotEmpty() && !phone.matches(Regex("^\\d{7,15}$"))) {
                        return 400 to JSONObject().put("error", "Phone number must be 7-15 digits.")
                    }
                    if (password.length < 6) {
                        return 400 to JSONObject().put("error", "Password must be at least 6 characters.")
                    }
                    for (i in 0 until users.length()) {
                        val u = users.getJSONObject(i)
                        if ((phone.isNotEmpty() && u.optString("phone") == phone) ||
                            (email.isNotEmpty() && u.optString("email") == email)
                        ) {
                            return 409 to JSONObject().put("error", "An account with this phone number or email already exists.")
                        }
                    }

                    val now = nowIso()
                    val userId = "usr_${randomHex(6)}"
                    val uid = (5000000 + random.nextInt(4999999)).toString()
                    val newUser = JSONObject().apply {
                        put("id", userId)
                        put("uid", uid)
                        put("username", generateMemberName())
                        put("phone", phone)
                        put("email", email)
                        put("passwordHash", hashPassword(password))
                        put("inviteCode", inviteCode)
                        put("myInviteCode", "19C$uid")
                        put("vipLevel", 1)
                        put("vipExp", 14586)
                        put("vipClaimedLevelUp", false)
                        put("vipClaimedMonthly", false)
                        put("arWalletActivated", false)
                        put("avatarId", 1)
                        put("balance", 100.0)
                        put("bankAccount", "427350****022")
                        put("upiId", "club19pay@ybl")
                        put("usdtAddress", "T9ClubTRC20Wallet8891")
                        put("claimedGiftCodes", JSONArray())
                        put("lastWheelSpinAt", JSONObject.NULL)
                        put("lastLogin", now)
                        put("createdAt", now)
                    }
                    users.put(newUser)
                    transactions.put(
                        JSONObject().apply {
                            put("id", "tx_${randomHex(5)}")
                            put("userId", userId)
                            put("type", "bonus")
                            put("channel", "19° CLUB Welcome Gift")
                            put("amount", 100.0)
                            put("status", "Completed")
                            put("utr", "WELCOME19")
                            put("createdAt", now)
                        }
                    )
                    writeDb(db)
                    201 to JSONObject().put("message", "Registration Successful").put("user", sanitizeUser(newUser, db))
                }

                method == "POST" && path == "/api/login" -> {
                    val phone = body.optString("phone", "").trim().replace("\\s+".toRegex(), "")
                    val email = body.optString("email", "").trim().lowercase(Locale.US)
                    val password = body.optString("password", "")
                    if (password.isEmpty()) {
                        return 400 to JSONObject().put("error", "Password is required.")
                    }
                    var matched: JSONObject? = null
                    for (i in 0 until users.length()) {
                        val u = users.getJSONObject(i)
                        if ((phone.isNotEmpty() && u.optString("phone") == phone) ||
                            (email.isNotEmpty() && u.optString("email") == email)
                        ) {
                            matched = u
                            break
                        }
                    }
                    if (matched == null || !verifyPassword(password, matched.optString("passwordHash"))) {
                        return 401 to JSONObject().put("error", "Invalid credentials. Please check your phone/email and password.")
                    }
                    matched.put("lastLogin", nowIso())
                    writeDb(db)
                    200 to JSONObject().put("message", "Login Successful").put("user", sanitizeUser(matched, db))
                }

                method == "GET" && path.startsWith("/api/user/") -> {
                    val id = path.removePrefix("/api/user/")
                    val idx = findUserIndex(users, id)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    200 to JSONObject().put("user", sanitizeUser(users.getJSONObject(idx), db))
                }

                method == "POST" && path == "/api/deposit" -> {
                    val userId = body.optString("userId", "")
                    val amount = roundMoney(body.optDouble("amount", 0.0))
                    val channel = body.optString("channel", "UPI-QR")
                    val utr = body.optString("utr", "").ifBlank { "UTR${100000000000L + random.nextInt(899999999)}" }
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    if (amount < 100.0 || amount > 500000.0) {
                        return 400 to JSONObject().put("error", "Deposit amount must be between ₹100 and ₹500,000.")
                    }
                    val user = users.getJSONObject(idx)
                    user.put("balance", roundMoney(user.optDouble("balance", 0.0) + amount))
                    val tx = JSONObject().apply {
                        put("id", "tx_${randomHex(5)}")
                        put("userId", userId)
                        put("type", "deposit")
                        put("channel", channel)
                        put("amount", amount)
                        put("status", "Success")
                        put("utr", utr)
                        put("createdAt", nowIso())
                    }
                    transactions.put(tx)
                    writeDb(db)
                    200 to JSONObject().put("message", "Deposit credited!").put("transaction", tx).put("user", sanitizeUser(user, db))
                }

                method == "POST" && path == "/api/withdraw" -> {
                    val userId = body.optString("userId", "")
                    val amount = roundMoney(body.optDouble("amount", 0.0))
                    val methodLabel = body.optString("method", "BANK CARD")
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    if (amount < 110.0 || amount > 50000.0) {
                        return 400 to JSONObject().put("error", "Withdrawal amount must be between ₹110 and ₹50,000.")
                    }
                    val user = users.getJSONObject(idx)
                    val curBal = user.optDouble("balance", 0.0)
                    if (curBal < amount) {
                        return 400 to JSONObject().put("error", "Insufficient wallet balance for withdrawal.")
                    }
                    user.put("balance", roundMoney(curBal - amount))
                    val tx = JSONObject().apply {
                        put("id", "tx_${randomHex(5)}")
                        put("userId", userId)
                        put("type", "withdraw")
                        put("channel", methodLabel)
                        put("amount", amount)
                        put("status", "Processing")
                        put("createdAt", nowIso())
                    }
                    transactions.put(tx)
                    writeDb(db)
                    200 to JSONObject().put("message", "Withdrawal request submitted!").put("transaction", tx).put("user", sanitizeUser(user, db))
                }

                method == "POST" && path == "/api/game/crash-point" -> {
                    val mode = if (body.optString("mode") == "turbo") "turbo" else "classic"
                    val r = random.nextDouble()
                    val crash = if (mode == "turbo") {
                        when {
                            r < 0.06 -> 1.0
                            r < 0.35 -> 1.05 + random.nextDouble() * 0.85
                            r < 0.72 -> 1.9 + random.nextDouble() * 3.1
                            r < 0.93 -> 5.0 + random.nextDouble() * 10.0
                            else -> 15.0 + random.nextDouble() * 30.0
                        }
                    } else {
                        if (r < 0.05) 1.0 else min(max(0.97 / (1.0 - r), 1.01), 120.0)
                    }
                    val cp = roundMoney(crash)
                    val roundId = "R-${System.currentTimeMillis().toString().takeLast(6)}-${10 + random.nextInt(89)}"
                    200 to JSONObject().put("roundId", roundId).put("mode", mode).put("crashPoint", cp)
                }

                method == "POST" && path == "/api/game/bet" -> {
                    val userId = body.optString("userId", "")
                    val betAmount = roundMoney(body.optDouble("amount", 0.0))
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    if (betAmount < 1.0 || betAmount > 100000.0) {
                        return 400 to JSONObject().put("error", "Bet amount must be between ₹1 and ₹100,000.")
                    }
                    val user = users.getJSONObject(idx)
                    val curBal = user.optDouble("balance", 0.0)
                    if (curBal < betAmount) {
                        return 400 to JSONObject().put("error", "Insufficient balance. Please deposit first.")
                    }
                    user.put("balance", roundMoney(curBal - betAmount))
                    val bet = JSONObject().apply {
                        put("id", "bet_${randomHex(5)}")
                        put("userId", userId)
                        put("username", user.optString("username"))
                        put("game", body.optString("game", "aviator"))
                        put("mode", body.optString("mode", "classic"))
                        put("betAmount", betAmount)
                        put("multiplier", 0.0)
                        put("winAmount", 0.0)
                        put("status", "active")
                        put("createdAt", nowIso())
                    }
                    bets.put(bet)
                    writeDb(db)
                    200 to JSONObject().put("message", "Bet placed").put("bet", bet).put("user", sanitizeUser(user, db))
                }

                method == "POST" && path == "/api/game/cancel-bet" -> {
                    val userId = body.optString("userId", "")
                    val betId = body.optString("betId", "")
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    val user = users.getJSONObject(idx)
                    for (i in 0 until bets.length()) {
                        val b = bets.getJSONObject(i)
                        if (b.optString("id") == betId && b.optString("userId") == userId && b.optString("status") == "active") {
                            b.put("status", "cancelled")
                            user.put("balance", roundMoney(user.optDouble("balance", 0.0) + b.optDouble("betAmount", 0.0)))
                            writeDb(db)
                            return 200 to JSONObject().put("message", "Bet cancelled").put("user", sanitizeUser(user, db))
                        }
                    }
                    404 to JSONObject().put("error", "Bet not found.")
                }

                method == "POST" && path == "/api/game/win" -> {
                    val userId = body.optString("userId", "")
                    val betId = body.optString("betId", "")
                    val mult = roundMoney(body.optDouble("multiplier", 1.0))
                    val winAmount = roundMoney(body.optDouble("winAmount", 0.0))
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    val user = users.getJSONObject(idx)
                    for (i in 0 until bets.length()) {
                        val b = bets.getJSONObject(i)
                        if (b.optString("id") == betId && b.optString("userId") == userId) {
                            b.put("status", "won")
                            b.put("multiplier", mult)
                            b.put("winAmount", winAmount)
                            break
                        }
                    }
                    user.put("balance", roundMoney(user.optDouble("balance", 0.0) + winAmount))
                    writeDb(db)
                    200 to JSONObject().put("message", "Won ₹$winAmount").put("user", sanitizeUser(user, db))
                }

                method == "POST" && path == "/api/game/loss" -> {
                    val userId = body.optString("userId", "")
                    val betId = body.optString("betId", "")
                    val mult = roundMoney(body.optDouble("multiplier", 0.0))
                    for (i in 0 until bets.length()) {
                        val b = bets.getJSONObject(i)
                        if (b.optString("id") == betId && b.optString("userId") == userId && b.optString("status") == "active") {
                            b.put("status", "lost")
                            b.put("multiplier", mult)
                            b.put("winAmount", 0.0)
                            writeDb(db)
                            break
                        }
                    }
                    200 to JSONObject().put("ok", true)
                }

                method == "POST" && path == "/api/bonus/wheel" -> {
                    val userId = body.optString("userId", "")
                    val prize = roundMoney(body.optDouble("prize", 28.0))
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    val user = users.getJSONObject(idx)
                    user.put("balance", roundMoney(user.optDouble("balance", 0.0) + prize))
                    user.put("lastWheelSpinAt", nowIso())
                    transactions.put(
                        JSONObject().apply {
                            put("id", "tx_${randomHex(5)}")
                            put("userId", userId)
                            put("type", "bonus")
                            put("channel", "Wheel of Fortune")
                            put("amount", prize)
                            put("status", "Completed")
                            put("createdAt", nowIso())
                        }
                    )
                    writeDb(db)
                    200 to JSONObject().put("message", "Wheel won ₹$prize!").put("prize", prize).put("user", sanitizeUser(user, db))
                }

                method == "POST" && path == "/api/bonus/gift-code" -> {
                    val userId = body.optString("userId", "")
                    val code = body.optString("code", "").trim().uppercase(Locale.US)
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    val giftCodes = db.optJSONObject("giftCodes") ?: JSONObject()
                    if (!giftCodes.has(code)) {
                        return 404 to JSONObject().put("error", "Invalid or expired gift code. Try 19CLUB500 or WELCOME19.")
                    }
                    val user = users.getJSONObject(idx)
                    val claimed = user.optJSONArray("claimedGiftCodes") ?: JSONArray().also { user.put("claimedGiftCodes", it) }
                    for (i in 0 until claimed.length()) {
                        if (claimed.optString(i) == code) {
                            return 409 to JSONObject().put("error", "You have already claimed this gift code.")
                        }
                    }
                    val reward = giftCodes.getDouble(code)
                    claimed.put(code)
                    user.put("balance", roundMoney(user.optDouble("balance", 0.0) + reward))
                    transactions.put(
                        JSONObject().apply {
                            put("id", "tx_${randomHex(5)}")
                            put("userId", userId)
                            put("type", "bonus")
                            put("channel", "Gift Code ($code)")
                            put("amount", reward)
                            put("status", "Completed")
                            put("createdAt", nowIso())
                        }
                    )
                    writeDb(db)
                    200 to JSONObject().put("message", "Gift code redeemed! +₹$reward").put("reward", reward).put("user", sanitizeUser(user, db))
                }

                method == "POST" && path == "/api/user/payment-info" -> {
                    val userId = body.optString("userId", "")
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    val user = users.getJSONObject(idx)
                    if (body.has("bankAccount")) user.put("bankAccount", body.optString("bankAccount"))
                    if (body.has("upiId")) user.put("upiId", body.optString("upiId"))
                    if (body.has("usdtAddress")) user.put("usdtAddress", body.optString("usdtAddress"))
                    writeDb(db)
                    200 to JSONObject().put("message", "Payment method updated").put("user", sanitizeUser(user, db))
                }

                method == "POST" && path == "/api/user/ar-wallet" -> {
                    val userId = body.optString("userId", "")
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    val user = users.getJSONObject(idx)
                    user.put("arWalletActivated", true)
                    writeDb(db)
                    200 to JSONObject().put("message", "AR Wallet activated!").put("user", sanitizeUser(user, db))
                }

                method == "POST" && path == "/api/user/profile" -> {
                    val userId = body.optString("userId", "")
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    val user = users.getJSONObject(idx)
                    val username = body.optString("username", "").trim()
                    if (username.length >= 3) user.put("username", username.take(24))
                    if (body.has("email")) user.put("email", body.optString("email", "").trim().lowercase(Locale.US))
                    if (body.has("avatarId")) user.put("avatarId", body.optInt("avatarId", 1).coerceIn(1, 6))
                    val newPass = body.optString("newPassword", "")
                    if (newPass.isNotEmpty()) {
                        if (newPass.length < 6) return 400 to JSONObject().put("error", "Password must be at least 6 characters.")
                        user.put("passwordHash", hashPassword(newPass))
                    }
                    writeDb(db)
                    200 to JSONObject().put("message", "Profile updated successfully").put("user", sanitizeUser(user, db))
                }

                method == "POST" && path == "/api/vip/claim" -> {
                    val userId = body.optString("userId", "")
                    val rewardType = body.optString("rewardType", "")
                    val idx = findUserIndex(users, userId)
                    if (idx == -1) return 404 to JSONObject().put("error", "User not found.")
                    val user = users.getJSONObject(idx)
                    val level = user.optInt("vipLevel", 1)
                    val (amount, label) = when (rewardType) {
                        "level_up" -> {
                            if (user.optBoolean("vipClaimedLevelUp", false)) {
                                return 409 to JSONObject().put("error", "Level up reward already received.")
                            }
                            user.put("vipClaimedLevelUp", true)
                            (level * 60.0) to "VIP$level Level Up Reward"
                        }
                        "monthly" -> {
                            if (user.optBoolean("vipClaimedMonthly", false)) {
                                return 409 to JSONObject().put("error", "Monthly reward already received.")
                            }
                            user.put("vipClaimedMonthly", true)
                            (level * 3.0) to "VIP$level Monthly Reward"
                        }
                        else -> return 400 to JSONObject().put("error", "Invalid VIP reward type.")
                    }
                    user.put("balance", roundMoney(user.optDouble("balance", 0.0) + amount))
                    transactions.put(
                        JSONObject().apply {
                            put("id", "tx_${randomHex(5)}")
                            put("userId", userId)
                            put("type", "bonus")
                            put("channel", label)
                            put("amount", amount)
                            put("status", "Completed")
                            put("createdAt", nowIso())
                        }
                    )
                    writeDb(db)
                    200 to JSONObject().put("message", "$label +₹${amount.toInt()} credited!").put("user", sanitizeUser(user, db))
                }

                else -> 404 to JSONObject().put("error", "API route not found.")
            }
        }
    }
}
