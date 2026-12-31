const CODES =
  "AE AL AT AU AZ BA BD BE BG BH BN BR CA CH CN CY CZ DE DK DZ EE EG ES ET FI FR GB GR HK HR HU ID IE IN IQ IS IT JO JP KE KR KW LB LK LT LU LV LY MA MK MT MV MY NG NL NO NZ OM PH PK PL PS PT QA RO RS RW SA SE SG SI SK SN SO TH TN TR TZ UG US XK YE ZA".split(" ")
const names = new Intl.DisplayNames(["en-GB"], { type: "region" })
export const COUNTRIES = CODES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name))
export const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code
export const isCountry = (code: unknown): code is string => typeof code === "string" && CODES.includes(code)
