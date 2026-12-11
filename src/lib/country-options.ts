const COUNTRY_CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );
COUNTRY_CODES.push("GB");
const displayCountryName = new Intl.DisplayNames(["en"], { type: "region" });

/** ISO 3166-1 alpha-2 registry membership (uppercase codes). */
export const ISO_COUNTRY_CODES: ReadonlySet<string> = new Set(COUNTRY_CODES);

export const COUNTRIES = COUNTRY_CODES.map((code) => displayCountryName.of(code) ?? code).sort(
  (a, b) => a.localeCompare(b),
);

const COUNTRY_ALIASES: Record<string, string> = {
  UAE: "United Arab Emirates",
  "U.A.E.": "United Arab Emirates",
  UK: "United Kingdom",
  "GREAT BRITAIN": "United Kingdom",
  USA: "United States",
  US: "United States",
};

export function normalizeCountry(value: string): string | null {
  const normalized = value.trim();
  if (!normalized) return "";
  const candidate = COUNTRY_ALIASES[normalized.toUpperCase()] ?? normalized;
  return (
    COUNTRIES.find((country) => country.toLocaleLowerCase() === candidate.toLocaleLowerCase()) ??
    null
  );
}

export function formatCreatorLocation(city: string, country: string): string {
  const cleanCity = city.trim();
  const cleanCountry = country.trim();
  if (cleanCity && cleanCountry) return `${cleanCity}, ${cleanCountry}`;
  return cleanCity || cleanCountry;
}

export function parseLegacyLocation(value: string): { city: string; country: string } {
  const trimmed = value.trim();
  const comma = trimmed.lastIndexOf(",");
  if (comma < 0) return { city: trimmed, country: "" };
  const city = trimmed.slice(0, comma).trim();
  const country = normalizeCountry(trimmed.slice(comma + 1));
  return country ? { city, country } : { city: trimmed, country: "" };
}
