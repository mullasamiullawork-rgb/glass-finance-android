package com.samiulla.glassfinance.autotrack.data

import com.samiulla.glassfinance.autotrack.core.Direction
import com.samiulla.glassfinance.autotrack.core.TxKind
import com.samiulla.glassfinance.autotrack.core.TxStatus
import com.samiulla.glassfinance.autotrack.core.Verification
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** A row with an unrecognised stored enum (older/newer build, damaged write) must degrade
 *  to safe defaults instead of throwing on every read and poisoning ingest/list forever. */
class DetectedTxEntityTest {
    private fun entity(direction: String, kind: String, status: String, verification: String, sources: String) =
        DetectedTxEntity(
            id = "auto_1", amountPaise = 100, direction = direction, kind = kind, status = status,
            counterparty = null, upiRef = null, txnId = null, accountHint = null, bankName = null,
            availableBalancePaise = null, appName = "Paytm", sources = sources, sourceCount = 1,
            verification = verification, categoryId = null, note = null, occurredAt = 1, updatedAt = 2,
            userEdited = false, deleted = false,
        )

    @Test fun unknownEnumsFallBackInsteadOfThrowing() {
        val t = entity("SIDEWAYS", "WHATEVER", "DONE", "TRUSTED", "UPI_APP_NOTIFICATION,BOGUS_SOURCE").toCore()
        assertEquals(Direction.UNKNOWN, t.direction)
        assertEquals(TxKind.UNKNOWN, t.kind)
        assertEquals(TxStatus.PENDING, t.status)
        assertEquals(Verification.PROVISIONAL, t.verification)
        assertEquals(1, t.sources.size)
        assertTrue(t.sources.first().name == "UPI_APP_NOTIFICATION")
    }

    @Test fun knownEnumsRoundTripUnchanged() {
        val t = entity("DEBIT", "EXPENSE", "SUCCESS", "CONFIRMED", "BANK_SMS_NOTIFICATION").toCore()
        assertEquals(Direction.DEBIT, t.direction)
        assertEquals(TxKind.EXPENSE, t.kind)
        assertEquals(TxStatus.SUCCESS, t.status)
        assertEquals(Verification.CONFIRMED, t.verification)
    }
}
