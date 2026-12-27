const currencies = {
  vi: new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }),
  en: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'VND' }),
}

export function formatVnd(value: number | bigint, language: string) {
  return currencies[language === 'en' ? 'en' : 'vi'].format(value)
}

export function splitAmenities(amenities: string | null) {
  return amenities?.split(/[,;\n]/u).map((item) => item.trim()).filter(Boolean) ?? []
}
