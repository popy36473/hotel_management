package vn.hotel.billing.payment;

import static vn.hotel.shared.Guard.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.billing.repository.InvoiceRepository;

@Service
@Transactional
public class RefundAccounts {
  private final JdbcTemplate db;
  private final InvoiceRepository invoices;
  private final ObjectMapper json;
  private final SecretKeySpec key;
  private final SecureRandom random = new SecureRandom();

  public RefundAccounts(JdbcTemplate db, InvoiceRepository invoices, ObjectMapper json,
      @Value("${hotel.refund-key}") String encoded) {
    this.db = db;
    this.invoices = invoices;
    this.json = json;
    byte[] raw = Base64.getDecoder().decode(encoded);
    if (raw.length != 32) throw new IllegalStateException("Invalid refund key");
    key = new SecretKeySpec(raw, "AES");
  }

  // Keep in sync with the supported bank directory in frontend/services/booking/refunds.
  private static final Set<String> BANKS = Set.of(
      "970436", "970418", "970415", "970405", "970422", "970407", "970416", "970432",
      "970423", "970403", "970437", "970441", "970443", "970431", "970426", "970448",
      "970454", "970429", "546034", "546035", "963388", "970400", "970409", "970412",
      "970414", "970419", "970424", "970425", "970427", "970428", "970430", "970433",
      "970438", "970440", "970446", "970449", "970452", "668888", "970434", "970444",
      "422589", "970457", "970462", "970463");

  public record Account(
      @NotNull @Pattern(regexp = "[0-9]{6}") String bank,
      @NotNull @Pattern(regexp = "[0-9]{4,19}") String number,
      @NotBlank @Size(min = 2, max = 80) @Pattern(regexp = "[\\p{L}\\p{M} .'-]+") String holder) {
    @Override public String toString() { return "[private]"; }
  }
  public record Update(@NotNull @Valid Account account,
      @NotNull @Size(max = 36) String revision, @AssertTrue boolean confirmed) {}
  public record Notice(String bookingId, long amount, String status, String revision, String suffix) {}
  public record Recipient(Account account, String revision, long amount) {}

  private static final String OPEN = """
      from invoices i join reconciliation_cases c on i.booking_id=c.booking_id
      left join refund_accounts a on a.booking_id=i.booking_id
      where c.category='DEPOSIT' and c.amount>0 and trim(c.payment_reference)<>''
        and trim(c.link_id)<>'' and i.pending_code is null and i.final_paid=0
      """;

  @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public List<Notice> mine(Jwt user) {
    require("CUSTOMER".equals(user.getClaimAsString("role")));
    long customer = userId(user);
    var notices = db.query("select i.booking_id,c.amount,a.encrypted,a.handler,a.revision "
        + OPEN + " and i.customer=? order by c.observed desc", (rs,n) -> {
      String id = rs.getString(1);
      String encrypted = rs.getString(3);
      if (encrypted == null) return new Notice(id,rs.getLong(2),"missing","",null);
      String number = decrypt(id,customer,encrypted).number();
      return new Notice(id,rs.getLong(2),rs.getObject(4) == null ? "ready" : "processing",
          rs.getString(5),number.substring(number.length()-Math.min(4,number.length()-2)));
    },customer);
    notices.addAll(db.query("""
        select r.booking_id,r.amount from invoice_resolutions r join invoices i on i.booking_id=r.booking_id
        where i.customer=? and r.category='DEPOSIT' and r.decision='REFUND' and r.recorded_at>=?
        order by r.recorded_at desc
        """, (rs,n) -> new Notice(rs.getString(1),rs.getLong(2),"done","",null),
        customer,OffsetDateTime.now().minusDays(7)));
    return notices;
  }

  private long amount(String id) {
    var amounts = db.queryForList("select c.amount " + OPEN + " and i.booking_id=?",Long.class,id);
    check(amounts.size()==1);
    return amounts.getFirst();
  }

  public void save(Jwt user, String id, Update request) {
    require("CUSTOMER".equals(user.getClaimAsString("role")));
    long customer = userId(user);
    var bill = invoices.findLockedByBookingId(id).orElseThrow();
    require(bill.getCustomer().equals(customer));
    amount(id);
    check(request.confirmed() && BANKS.contains(request.account().bank())
        && request.account().holder().codePoints().anyMatch(Character::isLetter));
    String encrypted = encrypt(id,customer,request.account());
    String revision = UUID.randomUUID().toString();
    if (request.revision().isEmpty()) {
      check(db.queryForObject("select count(*) from refund_accounts where booking_id=?",Integer.class,id)==0);
      db.update("insert into refund_accounts(booking_id,encrypted,revision) values(?,?,?)",id,encrypted,revision);
    } else {
      check(db.update("""
          update refund_accounts set encrypted=?,revision=?,submitted_at=current_timestamp
          where booking_id=? and handler is null and revision=?
          """,encrypted,revision,id,request.revision())==1);
    }
  }

  public Recipient claim(Jwt user, String id) {
    requireAdmin(user);
    var bill = invoices.findLockedByBookingId(id).orElseThrow();
    long amount = amount(id);
    long staff = userId(user);
    check(db.update("""
        update refund_accounts set handler=?,claimed_at=coalesce(claimed_at,current_timestamp)
        where booking_id=? and (handler is null or handler=?)
        """,staff,id,staff)==1);
    return db.queryForObject("select encrypted,revision from refund_accounts where booking_id=?",
        (rs,n) -> new Recipient(decrypt(id,bill.getCustomer(),rs.getString(1)),rs.getString(2),amount),id);
  }

  public void release(Jwt user, String id, String revision) {
    requireAdmin(user);
    invoices.findLockedByBookingId(id).orElseThrow();
    check(db.update("""
        update refund_accounts set handler=null,claimed_at=null,revision=?
        where booking_id=? and handler=? and revision=?
        """,UUID.randomUUID().toString(),id,userId(user),revision)==1);
  }

  private Cipher cipher(int mode, String id, long customer, byte[] iv) throws Exception {
    var cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(mode,key,new GCMParameterSpec(128,iv));
    cipher.updateAAD((id+":"+customer).getBytes(StandardCharsets.UTF_8));
    return cipher;
  }

  private String encrypt(String id,long customer,Account account) {
    try {
      byte[] iv = new byte[12];
      random.nextBytes(iv);
      byte[] data = cipher(Cipher.ENCRYPT_MODE,id,customer,iv).doFinal(json.writeValueAsBytes(account));
      var encoder = Base64.getEncoder();
      return encoder.encodeToString(iv)+"."+encoder.encodeToString(data);
    } catch (Exception e) {
      throw new IllegalStateException("Cannot protect refund details");
    }
  }

  private Account decrypt(String id,long customer,String encrypted) {
    try {
      var parts = encrypted.split("\\.");
      var decoder = Base64.getDecoder();
      byte[] data = cipher(Cipher.DECRYPT_MODE,id,customer,decoder.decode(parts[0])).doFinal(decoder.decode(parts[1]));
      return json.readValue(data,Account.class);
    } catch (Exception e) {
      throw new IllegalStateException("Cannot read refund details");
    }
  }
}
