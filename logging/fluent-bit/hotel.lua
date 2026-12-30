-- Chỉ gửi các trường đã chọn. Docker thêm dấu / trước container_name.
local allowed = {
  ["api-gateway"]=true, ["eureka-service"]=true, ["identity-service"]=true,
  ["hotel-service"]=true, ["guest-service"]=true, ["availability-service"]=true,
  ["booking-service"]=true, ["billing-service"]=true, ["notification-service"]=true,
  ["forward-probe"]=true
}
local sensitive = {"password","passwd","authorization","bearer ","cookie","secret",
  "api[_%-]?key","token","private key","checksum","cardnumber","bankaccount",
  "signature","payos.*payload","payos.*body","client[_%-]?id","set%-cookie"}

function normalize(tag, ts, record)
  local service = tag:match("^hotel%.hms%-(.+)$")
  local line = record.log
  if not allowed[service] or type(line) ~= "string" or not line:find("%S")
     or (record.container_name or ""):gsub("^/", "") ~= "hms-" .. service then
    return -1, ts, record
  end
  local sec = math.floor(ts)
  local stamp = os.date("!%Y-%m-%dT%H:%M:%S", sec)
      .. string.format(".%03dZ", math.floor((ts - sec) * 1000))
  local row = {["@timestamp"]=stamp, service=service, level="UNKNOWN",
    source=service == "forward-probe" and "probe" or "docker-forward"}
  local prefix = line:sub(1,160)
  for _,level in ipairs({"TRACE","DEBUG","INFO","WARN","ERROR","FATAL"}) do
    if prefix:find("%f[%w]" .. level .. "%f[%W]") then row.level=level; break end
  end
  local lower = line:lower()
  for _,pattern in ipairs(sensitive) do
    if lower:find(pattern) then
      row.message="[Nội dung có thể nhạy cảm đã được ẩn]"
      return 2,ts,row
    end
  end
  local _,pos = lower:find('correlation[_%-]?id["%s]*[:=]%s*"?')
  if pos then
    local id = line:sub(pos+1):match("^([%w_.:%-]+)")
    if id and #id <= 128 then row.correlation_id=id end
  end
  row.message = line:sub(1,4000):gsub("[\r\n]+$", "")
  return 2,ts,row
end
