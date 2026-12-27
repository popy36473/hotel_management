package vn.hotel.billing.dto.response;

import vn.hotel.billing.entity.Deposit.Status;

public record DepositResponse(
    String bookingId, long orderCode, long amount, Integer percent, long expiresAt,
    Status status, boolean paymentConfigured, String checkoutUrl, boolean webhookPending) {}
