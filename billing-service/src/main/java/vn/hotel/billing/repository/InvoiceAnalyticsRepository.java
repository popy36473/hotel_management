package vn.hotel.billing.repository;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.billing.dto.response.InvoiceAnalytics;
import vn.hotel.billing.dto.response.InvoiceAnalytics.*;
import vn.hotel.shared.AnalyticsRange;

@Repository
@RequiredArgsConstructor
public class InvoiceAnalyticsRepository {
  private final JdbcTemplate db;

  // One row per booking. Extras already include all charges. Never join charges to payments.
  private static final String DUE = """
      greatest(cast(i.room_total as numeric(30,0)) + i.extras - i.final_paid + i.refunded -
        case when d.status='PAID' then d.amount else 0 end, 0)
      """;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ, timeout = 5)
  public InvoiceAnalytics summary(AnalyticsRange range) {
    var since = db.queryForObject("select business_day from invoice_reporting_start", LocalDate.class);
    var revenue = db.query("""
        select i.checked_out_on, sum(cast(i.room_total as numeric(30,0))),
          sum(cast(i.extras as numeric(30,0))),
          case when count(case when i.state='BALANCE_DUE' and
            (d.status is null or d.status not in ('PAID','WAITING','PENDING')) then 1 end)>0
            then null else sum(case when i.state='BALANCE_DUE' then %s else 0 end) end
        from invoices i left join booking_deposits d on d.booking_id=i.booking_id
        where i.checked_out_on between ? and ?
          and i.state in ('BALANCE_DUE','SETTLED','REFUND_PENDING')
        group by i.checked_out_on order by i.checked_out_on
        """.formatted(DUE), (rs, index) -> new Revenue(rs.getObject(1, LocalDate.class),
            rs.getString(2), rs.getString(3), rs.getString(4)), range.previousFrom(), range.to());

    // Only the successful PAID webhook path sets credited_at. A later cancellation can
    // change PAID to REVIEW, but it cannot erase the receipt or prove a refund.
    // A late or unmatched transaction sent directly to REVIEW never has credited_at.
    var collections = db.query("""
        select cast(credited_at at time zone 'Asia/Ho_Chi_Minh' as date),
          sum(cast(amount as numeric(30,0))) from invoice_receipts
        where credited_at>=? and credited_at<?
        group by cast(credited_at at time zone 'Asia/Ho_Chi_Minh' as date) order by 1
        """, (rs, index) -> new Collection(rs.getObject(1, LocalDate.class), rs.getString(2)),
        range.start(), range.end());

    var latest = db.query("""
        select booking_id, credited_at, amount, status, purpose, method from invoice_receipts
        where credited_at>=? and credited_at<?
        order by credited_at desc, booking_id limit 5
        """, (rs, index) -> new Receipt(rs.getString(1), rs.getObject(2, OffsetDateTime.class),
            rs.getString(3), "REVIEW".equals(rs.getString(4)),rs.getString(5),rs.getString(6)),
        range.from().atStartOfDay(AnalyticsRange.ZONE).toOffsetDateTime(), range.end());

    // Live receivables include open stays, unlike the KPI for completed stays in the period.
    var outstanding = db.query("""
        select i.booking_id, i.state, %s as balance
        from invoices i join booking_deposits d on d.booking_id=i.booking_id
        where ((i.state in ('BALANCE_DUE','DEPOSIT_PAID') and d.status='PAID')
          or (i.state='AWAITING_DEPOSIT' and d.status in ('WAITING','PENDING') and d.expires_at>?))
          and %s > 0
        order by case when i.state='BALANCE_DUE' then 0 else 1 end, balance desc, i.booking_id
        limit 5
        """.formatted(DUE, DUE), (rs, index) -> new OpenInvoice(rs.getString(1), rs.getString(2),
            rs.getString(3)), Instant.now().getEpochSecond());

    var history = db.queryForObject("""
        select count(case when i.checked_out_on is null and (i.state in ('SETTLED','BALANCE_DUE')
            or (i.state='REFUND_PENDING' and d.status='PAID')) then 1 end),
          count(case when d.status='PAID' and d.credited_at is null then 1 end),
          coalesce(sum(case when d.status='PAID' and d.credited_at is null
            then cast(d.amount as numeric(30,0)) else 0 end), 0),
          count(case when i.reviewing or d.webhook_pending or d.status='REVIEW' or i.state='REFUND_PENDING'
            or (i.state='DEPOSIT_PAID' and d.status='PAID' and
                d.amount+i.final_paid-i.refunded>i.room_total+i.extras) then 1 end)
        from invoices i left join booking_deposits d on i.booking_id=d.booking_id
        """, (rs, index) -> new History(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getLong(4)));

    var debt = db.queryForObject("""
        select coalesce(sum(%s),0) from invoices i join booking_deposits d on d.booking_id=i.booking_id
        where i.state in ('DEPOSIT_PAID','BALANCE_DUE') and d.status='PAID'
        """.formatted(DUE), String.class);
    var breakdown = db.queryForObject("""
        select coalesce(sum(case when purpose='DEPOSIT' then amount else 0 end),0),
          coalesce(sum(case when purpose='FINAL_PAYMENT' then amount else 0 end),0),
          coalesce(sum(case when method='CASH' then amount else 0 end),0),
          coalesce(sum(case when method='PAYOS' then amount else 0 end),0)
        from invoice_receipts where credited_at>=? and credited_at<?
        """, (rs,n) -> new Breakdown(rs.getString(1),rs.getString(2),rs.getString(3),rs.getString(4),debt),
        range.from().atStartOfDay(AnalyticsRange.ZONE).toOffsetDateTime(), range.end());

    // Deduct only refunds of previously credited receipts. An unallocated late
    // transfer never contributed to collections and must not reduce them either.
    var refunds = db.queryForObject("""
        select coalesce(sum(case when allocated then amount else 0 end),0),
               coalesce(sum(case when allocated then 0 else amount end),0)
        from invoice_resolutions where decision='REFUND' and recorded_at>=? and recorded_at<?
        """, (rs, n) -> new Refunds(rs.getString(1), rs.getString(2),
            new java.math.BigInteger(breakdown.deposits()).add(new java.math.BigInteger(breakdown.finals()))
                .subtract(rs.getBigDecimal(1).toBigIntegerExact()).toString()),
        range.from().atStartOfDay(AnalyticsRange.ZONE).toOffsetDateTime(), range.end());
    return new InvoiceAnalytics(range.from(), range.to(), since, revenue, collections, latest, outstanding,
        history, breakdown, refunds);
  }
}
