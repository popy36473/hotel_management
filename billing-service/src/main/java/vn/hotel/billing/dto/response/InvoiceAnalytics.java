package vn.hotel.billing.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/** Monetary totals are whole VND encoded as decimal strings, including sums exceeding JS precision. */
public record InvoiceAnalytics(
    LocalDate from, LocalDate to, LocalDate trackingSince,
    List<Revenue> revenue, List<Collection> collections,
    List<Receipt> latest, List<OpenInvoice> outstanding, History history, Breakdown breakdown,
    Refunds refunds) {
  public record Refunds(String allocated, String unallocated, String net) {}
  public record Breakdown(String deposits, String finals, String cash, String payos, String outstanding) {}
  public record Revenue(LocalDate date, String rooms, String services, String due) {}
  public record Collection(LocalDate date, String amount) {}
  public record Receipt(String bookingId, OffsetDateTime creditedAt, String amount, boolean underReview, String purpose, String method) {}
  public record OpenInvoice(String bookingId, String state, String due) {}
  public record History(long undatedCheckouts, long undatedPayments, String undatedPaid,
                        long awaitingReview) {}
}
