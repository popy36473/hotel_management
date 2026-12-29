import { expect, test } from 'vitest'
import { vietQR } from '../src/utils/vietqr'

test('VietQR preserves leading zeros and encodes VND, memo and CRC', () => {
  expect(vietQR('970436','00123456789',300000n,'Hoan coc FCBA1256')).toBe(
    '00020101021238550010A000000727012500069704360111001234567890208QRIBFTTA530370454063000005802VN62210817Hoan coc FCBA125663046E0C')
  expect(vietQR('970436','00123456789',0n,'Invalid')).toBeNull()
  expect(vietQR('970436','00123456789',10000000000000n,'Too large')).toBeNull()
})
