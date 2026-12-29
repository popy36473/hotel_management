// NAPAS 247 account transfer. Only ASCII fields so lengths equal UTF-8 byte counts.
function field(tag: string, value: string) {
  return tag + String(value.length).padStart(2,'0') + value
}

export function vietQR(bin: string, number: string, amount: bigint, memo: string) {
  if (!/^\d{6}$/u.test(bin) || !/^\d{4,19}$/u.test(number) || amount <= 0n ||
      amount.toString().length > 13 || !/^[A-Za-z0-9 ]{1,25}$/u.test(memo)) return null
  const recipient = field('00',bin) + field('01',number)
  const merchant = field('00','A000000727') + field('01',recipient) + field('02','QRIBFTTA')
  const payload = '000201010212' + field('38',merchant) + '5303704' + field('54',String(amount))
    + '5802VN' + field('62',field('08',memo)) + '6304'
  let crc = 0xffff
  for (const char of payload) {
    crc ^= char.charCodeAt(0) << 8
    for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff
  }
  return payload + crc.toString(16).toUpperCase().padStart(4,'0')
}
