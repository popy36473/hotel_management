"""End-to-end test on a fresh dev.py instance. Uses the gateway exclusively."""
from http import HTTPStatus
import base64
import os, json, datetime, uuid, time, secrets
from concurrent.futures import ThreadPoolExecutor
from urllib import request, error

opener = request.build_opener(request.ProxyHandler({}))
def api(path, method="GET", body=None, token="", key="", expect=(200, 201, 202, 204)):
    headers = {"Content-Type":"application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if key:
        headers["Idempotency-Key"] = key
    req = request.Request("http://127.0.0.1:8080/api/" + path,
                          None if body is None else json.dumps(body).encode(),
                          headers, method=method)
    try:
        resp = opener.open(req, timeout=20)
    except error.HTTPError as exc:
        resp = exc
    data = resp.read()
    payload = json.loads(data)
    assert payload["status"] == HTTPStatus(resp.status).name, (path,resp.status)
    assert payload["success"] == (resp.status < 400)
    assert "message" in payload and "data" in payload and "errors" in payload
    if resp.status not in expect:
        raise RuntimeError((path, resp.status))
    if resp.status >= 400:
        return resp.status
    return payload["data"]

def until(fn, timeout=60):
    start = time.time()
    while True:
        val = fn()
        if val:
            return val
        if time.time()-start > timeout:
            raise TimeoutError(fn)
        time.sleep(1)

creds = dict(email=uuid.uuid4().hex+"@hotel.test", password=secrets.token_hex(10))
api("auth/register","POST",dict(creds,email="wrong"),expect=(400,))
api("auth/register","POST",dict(creds,password="123"),expect=(400,))
uid = api("auth/register", "POST", creds, expect=(201,))["id"]
assert type(uid) is int and uid > 0
api("auth/register","POST",creds,expect=(409,))
login = api("auth/login","POST",creds)
assert login["id"] == uid and login["type"] == "Bearer" and login["roles"] == ["CUSTOMER"]
claims = json.loads(base64.urlsafe_b64decode(login["accessToken"].split(".")[1]+"=="))
assert claims["sub"] == str(uid)
refresh = {"refreshToken":login["refreshToken"]}
token = api("auth/refresh","POST",refresh)["accessToken"]
api("auth/refresh","POST",refresh, expect=(401,))
me = api("auth/me",token=token)
assert me["id"] == uid and set(me) == {"id","email","role"}
other = dict(email=uuid.uuid4().hex+"@hotel.test", password=secrets.token_hex(10))
assert api("auth/register","POST",other)["id"] != uid
other_token = api("auth/login","POST",other)["accessToken"]
api("rooms",token="invalid",expect=(401,))
rooms=api("rooms")["content"]
room_id=next(r["id"] for r in rooms if r["roomNumber"]=="101")
assert isinstance(room_id,int)
api("missing-route",token=token,expect=(404,))
api(f"rooms/{room_id}","DELETE",token=token,expect=(403,))
until(lambda: api("guests/me",token=token,expect=(200,404))!=404)
assert api("guests/me",token=token)["id"] == uid
api("guests/me","PUT",dict(fullName="Demo",phone="0000000000"),token)
print("OK JWT, refresh rotation, guest event, access control")
def date(days):
    return str(datetime.date.today()+datetime.timedelta(days=days))
def available():
    return api(f"availability/search?arrival={date(0)}&departure={date(2)}",token=token)
filtered=api("rooms?maxPrice=400000",token=token)["content"]
assert [r["roomNumber"] for r in filtered]==["102"]
assert len(api("rooms?maxPrice=500000",token=token)["content"])==2
api("rooms?maxPrice=-1",token=token,expect=(400,))
print("OK room price limit, exact boundary and negative input")
def stay(room=room_id,days=2):
    return dict(roomId=room,arrival=date(0),departure=date(days))
def create(key):
    return api("bookings","POST",{"stay":stay()},token,key,expect=(202,409))
def state(booking):
    return api("bookings/"+booking,token=token)["state"]
def invoice(booking):
    return api("invoices/booking/"+booking,token=token,expect=(200,404))
assert any(r["id"]==room_id for r in available())
keys = [uuid.uuid4().hex for _ in range(2)]
with ThreadPoolExecutor(2) as pool:
    results = list(pool.map(create, keys))
assert results.count(409)==1,results
i = 1-results.index(409)
bid = results[i]["id"]
assert results[i]["customer"] == uid
assert create(keys[i])["id"]==bid
history = api("bookings",token=token)
assert [b["id"] for b in history if b["state"]=="PENDING"] == [bid]
assert all(b["customer"]==uid for b in history)
assert not api("bookings",token=other_token)
print("OK GET bookings 200 PENDING, other customer empty")
until(lambda: isinstance(invoice(bid),dict))
assert state(bid)=="PENDING"
assert invoice(bid)["customer"] == uid
assert invoice(bid)["state"]=="AWAITING_DEPOSIT"
deposit=api("payments/bookings/"+bid,token=token)
assert deposit["bookingId"]==bid and deposit["status"]=="WAITING"
assert 0 < deposit["amount"] <= invoice(bid)["total"]
assert not deposit.get("checkoutUrl")
api("payments/bookings/"+bid,token=other_token,expect=(403,))
api("bookings/"+bid,token=other_token,expect=(403,))
api("invoices/booking/"+bid,token=other_token,expect=(403,))
assert not any(r["id"]==room_id for r in available())
print("OK overlapping requests, idempotent retry and deposit awaiting payment")
api("bookings/"+bid,"PUT",stay(days=3),token,expect=(409,))
api("bookings/"+bid+"/cancel","POST",token=token)
until(lambda: invoice(bid)["state"]=="VOID")
assert api("payments/bookings/"+bid,token=token)["status"]=="CANCELLED"
assert any(r["id"]==room_id for r in available())
until(lambda: any(n["booking_id"]==bid and n["kind"]=="booking.cancelled" for n in api("notifications",token=token)))
print("OK cancellation, release and notification without initiating payment")
if os.getenv("HOTEL_ADMIN_PASSWORD"):
    admin=api("auth/login","POST",dict(email="admin@gmail.com",password=os.environ["HOTEL_ADMIN_PASSWORD"]))["accessToken"]
    api("users", expect=(401,))
    api("users", token=token, expect=(403,))
    receptionist = dict(email=uuid.uuid4().hex+"@hotel.test", password=secrets.token_hex(10))
    api("users/receptionists", "POST", receptionist, admin, expect=(201,))
    staff_token = api("auth/login", "POST", receptionist)["accessToken"]
    api("users", token=staff_token, expect=(403,))
    users = api("users?role=CUSTOMER&email="+creds["email"].split("@")[0].upper(),
                token=admin, expect=(200,))
    assert users["content"] == [me] and users["totalElements"] == 1
    api("users?size=101", token=admin, expect=(400,))
    print("OK GET /api/users through Gateway: 401, 403, 200, 400 and combined filters")
    b=create(uuid.uuid4().hex)["id"]
    until(lambda: isinstance(invoice(b),dict))
    api("bookings/"+b+"/check-in","POST",token=admin,expect=(409,))
    api("invoices/booking/"+b+"/items","POST",dict(label="Laundry",amount=50000),admin,expect=(409,))
    api("bookings/"+b+"/check-out","POST",token=admin,expect=(409,))
    api("bookings/"+b+"/cancel","POST",token=token)
    print("OK no check-in, charges or settlement on an unpaid booking")
