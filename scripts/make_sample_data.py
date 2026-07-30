#!/usr/bin/env python3
"""
Generates public/data/gcp_county_sector.csv — the fact table the app reads.

IMPORTANT: the numbers this writes are SYNTHETIC PLACEHOLDERS with a realistic
shape, not official statistics. Only the national-share anchors for the four
largest counties are drawn from published KNBS headline figures. Replace this
file with real KNBS Gross County Product tables before publishing anything.

The point of this script is the SCHEMA. Keep the columns identical when you
swap in real data and the app needs no changes.
"""

import csv
import math
import random
from pathlib import Path

random.seed(254)

OUT = Path(__file__).resolve().parents[1] / "public" / "data" / "gcp_county_sector.csv"

# ---------------------------------------------------------------- dimensions

# region = former province, used as the grouping level of the county treemap
COUNTIES = [
    ("Nairobi City", "Nairobi"),
    ("Kiambu", "Central"), ("Kirinyaga", "Central"), ("Murang'a", "Central"),
    ("Nyandarua", "Central"), ("Nyeri", "Central"),
    ("Mombasa", "Coast"), ("Kilifi", "Coast"), ("Kwale", "Coast"),
    ("Lamu", "Coast"), ("Taita Taveta", "Coast"), ("Tana River", "Coast"),
    ("Machakos", "Eastern"), ("Meru", "Eastern"), ("Kitui", "Eastern"),
    ("Makueni", "Eastern"), ("Embu", "Eastern"), ("Tharaka-Nithi", "Eastern"),
    ("Isiolo", "Eastern"), ("Marsabit", "Eastern"),
    ("Garissa", "North Eastern"), ("Wajir", "North Eastern"), ("Mandera", "North Eastern"),
    ("Kisumu", "Nyanza"), ("Kisii", "Nyanza"), ("Homa Bay", "Nyanza"),
    ("Migori", "Nyanza"), ("Siaya", "Nyanza"), ("Nyamira", "Nyanza"),
    ("Nakuru", "Rift Valley"), ("Uasin Gishu", "Rift Valley"), ("Kajiado", "Rift Valley"),
    ("Kericho", "Rift Valley"), ("Narok", "Rift Valley"), ("Bomet", "Rift Valley"),
    ("Nandi", "Rift Valley"), ("Trans Nzoia", "Rift Valley"), ("Laikipia", "Rift Valley"),
    ("Baringo", "Rift Valley"), ("Turkana", "Rift Valley"), ("Elgeyo-Marakwet", "Rift Valley"),
    ("West Pokot", "Rift Valley"), ("Samburu", "Rift Valley"),
    ("Kakamega", "Western"), ("Bungoma", "Western"), ("Busia", "Western"),
    ("Vihiga", "Western"),
]

# sector_group is the grouping level of the sector treemap (like OEC's HS sections)
SECTORS = [
    ("Agriculture, forestry and fishing", "Primary"),
    ("Mining and quarrying", "Primary"),
    ("Manufacturing", "Secondary"),
    ("Electricity and water supply", "Secondary"),
    ("Construction", "Secondary"),
    ("Wholesale and retail trade", "Services"),
    ("Transport and storage", "Services"),
    ("Accommodation and food services", "Services"),
    ("Information and communication", "Services"),
    ("Financial and insurance activities", "Services"),
    ("Real estate", "Services"),
    ("Professional and technical services", "Services"),
    ("Public administration", "Services"),
    ("Education", "Services"),
    ("Health", "Services"),
    ("Other services", "Services"),
]

# Published KNBS headline shares of national GVA (GCP 2024 report, 2023 data).
ANCHORS = {"Nairobi City": 27.5, "Kiambu": 5.6, "Nakuru": 5.2, "Mombasa": 4.8}

# Rough economic archetype per county -> drives the sector mix.
ARCHETYPE = {
    "Nairobi City": "metro", "Mombasa": "port", "Kisumu": "port",
    "Kiambu": "periurban", "Nakuru": "periurban", "Kajiado": "periurban",
    "Machakos": "periurban", "Uasin Gishu": "periurban", "Nyeri": "periurban",
    "Turkana": "pastoral", "Marsabit": "pastoral", "Samburu": "pastoral",
    "Wajir": "pastoral", "Mandera": "pastoral", "Garissa": "pastoral",
    "Isiolo": "pastoral", "West Pokot": "pastoral", "Tana River": "pastoral",
}
DEFAULT_ARCHETYPE = "agrarian"

# Sector weights per archetype (unnormalised).
MIX = {
    "metro":     {"Agriculture, forestry and fishing": 1, "Manufacturing": 14, "Construction": 10,
                  "Wholesale and retail trade": 16, "Transport and storage": 11,
                  "Information and communication": 9, "Financial and insurance activities": 12,
                  "Real estate": 11, "Professional and technical services": 7,
                  "Public administration": 6, "Education": 5, "Health": 4,
                  "Accommodation and food services": 4, "Electricity and water supply": 3,
                  "Mining and quarrying": 0.2, "Other services": 3},
    "port":      {"Agriculture, forestry and fishing": 5, "Manufacturing": 12, "Construction": 8,
                  "Wholesale and retail trade": 15, "Transport and storage": 20,
                  "Information and communication": 4, "Financial and insurance activities": 6,
                  "Real estate": 8, "Professional and technical services": 3,
                  "Public administration": 6, "Education": 5, "Health": 4,
                  "Accommodation and food services": 7, "Electricity and water supply": 3,
                  "Mining and quarrying": 0.4, "Other services": 3},
    "periurban": {"Agriculture, forestry and fishing": 18, "Manufacturing": 10, "Construction": 9,
                  "Wholesale and retail trade": 13, "Transport and storage": 7,
                  "Information and communication": 3, "Financial and insurance activities": 5,
                  "Real estate": 9, "Professional and technical services": 3,
                  "Public administration": 7, "Education": 7, "Health": 5,
                  "Accommodation and food services": 4, "Electricity and water supply": 2,
                  "Mining and quarrying": 1, "Other services": 3},
    "agrarian":  {"Agriculture, forestry and fishing": 34, "Manufacturing": 5, "Construction": 6,
                  "Wholesale and retail trade": 11, "Transport and storage": 5,
                  "Information and communication": 2, "Financial and insurance activities": 3,
                  "Real estate": 6, "Professional and technical services": 2,
                  "Public administration": 8, "Education": 9, "Health": 5,
                  "Accommodation and food services": 2, "Electricity and water supply": 2,
                  "Mining and quarrying": 2, "Other services": 3},
    "pastoral":  {"Agriculture, forestry and fishing": 30, "Manufacturing": 2, "Construction": 7,
                  "Wholesale and retail trade": 10, "Transport and storage": 5,
                  "Information and communication": 1, "Financial and insurance activities": 2,
                  "Real estate": 3, "Professional and technical services": 1,
                  "Public administration": 14, "Education": 11, "Health": 7,
                  "Accommodation and food services": 2, "Electricity and water supply": 1,
                  "Mining and quarrying": 3, "Other services": 3},
}

# ------------------------------------------------------------------- shares

def county_shares():
    """Return {county: share of national GVA, percent} summing to 100."""
    shares = dict(ANCHORS)
    rest = [c for c, _ in COUNTIES if c not in ANCHORS]
    remaining = 100 - sum(ANCHORS.values())
    # Zipf-ish decay so a few mid-size counties dominate the tail.
    raw = {}
    for i, c in enumerate(rest):
        raw[c] = (1 / (i + 2.2) ** 0.85) * random.uniform(0.75, 1.3)
    total = sum(raw.values())
    for c, v in raw.items():
        shares[c] = remaining * v / total
    return shares


NATIONAL_GVA_2023_KSH_M = 13_500_000  # ~KSh 13.5 trillion, placeholder scale
YEARS = [2019, 2020, 2021, 2022, 2023]
SECTOR_GROUP = dict(SECTORS)


def main():
    shares = county_shares()
    rows = []
    for year in YEARS:
        # crude national path with a 2020 dip
        idx = {2019: 0.79, 2020: 0.81, 2021: 0.88, 2022: 0.94, 2023: 1.00}[year]
        national = NATIONAL_GVA_2023_KSH_M * idx
        for county, region in COUNTIES:
            arch = ARCHETYPE.get(county, DEFAULT_ARCHETYPE)
            mix = MIX[arch]
            total_mix = sum(mix.values())
            county_total = national * shares[county] / 100
            for sector, group in SECTORS:
                w = mix[sector] / total_mix
                # gentle per-sector drift over time + county-level noise
                drift = 1 + 0.02 * (year - 2021) * (1 if group == "Services" else -0.5)
                noise = random.uniform(0.9, 1.1)
                value = county_total * w * drift * noise
                rows.append({
                    "year": year,
                    "region": region,
                    "county": county,
                    "sector_group": group,
                    "sector": sector,
                    "value": round(value, 1),  # KSh million
                })

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["year", "region", "county", "sector_group", "sector", "value"])
        w.writeheader()
        w.writerows(rows)

    print(f"wrote {len(rows):,} rows -> {OUT}")
    for y in YEARS:
        tot = sum(r["value"] for r in rows if r["year"] == y)
        print(f"  {y}: KSh {tot/1e6:.2f}T")


if __name__ == "__main__":
    main()
