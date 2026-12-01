import pandas as pd
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"

# Approximate geographic regions based on longitude
def assign_region(longitude):
    if longitude < -117.10:
        return "Coastal"
    elif longitude < -116.55:
        return "Inland"
    else:
        return "Desert"

# Load our existing LOCA2 data
monthly = pd.read_csv(DATA / "loca2_monthly.csv")

# Assign each climate-model grid cell to a region
monthly["region"] = monthly["longitude"].apply(assign_region)

# Check how many grid cells belong to each region
cells = monthly[["latitude", "longitude", "region"]].drop_duplicates()

print(cells["region"].value_counts())


# Average summer temperatures by region and year
# Each month contributes equally to the June–September average.
annual = (
    monthly.groupby(["region", "year"])[
        ["MAX_F_SSP245", "MAX_F_SSP370"]
    ]
    .mean()
    .reset_index()
    .sort_values(["region", "year"])
)

# Smooth year-to-year variability using a trailing 10-year average.
for scenario in ["MAX_F_SSP245", "MAX_F_SSP370"]:
    annual[scenario] = (
        annual.groupby("region")[scenario]
        .transform(
            lambda values: values.rolling(
                window=10,
                min_periods=10
            ).mean()
        )
    )

# Keep 2026–2100 for the animated chart.
regional = annual[
    annual["year"].between(2026, 2100)
].copy()

# Save the chart dataset.
output = DATA / "regional_loca2_summer.csv"
regional.to_csv(output, index=False)

print(f"\nSaved {output}")
print(regional[regional["year"].isin([2026, 2100])])