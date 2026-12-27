package vn.hotel.billing.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public record InvoiceResponse(
    @JsonProperty("booking_id") String bookingId,
    Long customer,
    @JsonProperty("room_total") long roomTotal,
    long extras,
    String state,
    int rev,
    long total,
    List<ChargeResponse> items,
    @JsonProperty("deposit_status") String depositStatus,
    @JsonProperty("deposit_paid") long depositPaid,
    @JsonProperty("balance_due") Long balanceDue,
    long overpayment, long netPaid, long refunded, boolean frozen, boolean reviewing, boolean pendingPayment) {}
