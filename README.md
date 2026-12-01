# Oregon Land Check

A single-page map app that screens an Oregon parcel against public GIS data and flags due-diligence problems before you spend money on title, survey or septic work.

It runs entirely in the browser. It has no server and no API keys, and every service it calls allows cross-origin requests.

## Use it

Live at **https://roodor-tech.github.io/Oregon-Land-Info-App/**. GitHub Pages serves the `main` branch, so every push to `main` redeploys it.

To run it locally:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## How it works

1. Search an address (Oregon Address Points) or paste `lat, lon`.
2. Click the parcel. Where a county publishes tax lots (table below), the real boundary loads, along with the assessor record where available. Everywhere else, draw the boundary yourself: click **Draw boundary**, click each corner, then **Finish shape**.
3. Pick an intended use (build a home, farm/ranch, or investment hold). Zoning and groundwater ratings change with it.
4. The app intersects the parcel with each layer. For polygon layers it computes the share of the parcel affected, then rates each check: red flag, caution, OK or info.
5. A manual checklist covers what GIS can't answer: title, legal access, survey, septic evaluation, well test, taxes and so on. Ticks are saved in that browser only.

## County tax lot and assessor coverage

| County | Boundary | Owner | Values | Last sale | Taxes | Other | Source |
|---|---|---|---|---|---|---|---|
| Deschutes | ✓ | ✓ | RMV, AV | ✓ | – | buildings, DIAL link | County (`services1.arcgis.com/znO8Hz1SuVVohYhZ`) |
| Crook | ✓ | ✓ | RMV, AV | ✓ | ✓ | county zoning, buildings | County (`gis.crookcountyor.gov`) |
| Hood River | ✓ | ✓ | RMV, AV | – | – | buildings | County (`services7.arcgis.com/xtfQPw7zwSRPkcfN`) |
| Wasco | ✓ | ✓ | – | – | – | | County (`public.co.wasco.or.us`) |
| Gilliam | ✓ | ✓ | – | – | – | property class | County (`services3.arcgis.com/e3KSI9Py4B7m3xu6`) |
| Sherman | partial | ✓ | RMV, AV | – | – | lots within 1 mi of the Columbia only | Columbia River tax lot compilation |
| Morrow | ✓ | – | – | – | – | | County planning (`services6.arcgis.com/MQGnkVpUbcAxMorv`) |
| Baker, Benton, Clackamas, Curry, Grant, Harney, Jackson, Jefferson, Klamath, Lake, Lincoln, Tillamook, Wheeler | ✓ | – | – | – | – | mailing address | OWRD public tax lot view |

The same coverage is shown at the top of the app: a county picker says what works in that county, and an address search sets it automatically. The data lives in `COUNTY_COVERAGE` in `app.js`; update it when a county source is added or removed.

Property class codes starting with 5 (farm) or 6 (forest) trigger a "special assessment" caution, because disqualification can bring back taxes. Rest of Sherman County: no public parcel layer found, so draw the boundary.

## Checks and sources

| Check | Source | Service |
|---|---|---|
| Zoning (statewide harmonised codes, e.g. `EFU80`, `RR5`) | DLCD via GEOHub | `services8.arcgis.com/8PAo5HGmvRMlF2eU/.../Zoning/FeatureServer/0` |
| Urban growth boundary | DLCD via GEOHub | `.../UGB_2022/FeatureServer/0` |
| Flood zone, floodway | FEMA NFHL | `hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28` |
| Wetlands (LWI, NWI, MOW) | DSL via GEOHub | `.../Oregon_Wetlands_NWI/FeatureServer/0-2` |
| Landslide deposits, historic slides, deep-slide susceptibility | DOGAMI SLIDO 4.5 | `.../SLIDO_Release_4p5_wMetadata_gdb/FeatureServer/1,4,8` |
| Slope (sampled grid) | DOGAMI lidar | `gis.dogami.oregon.gov/.../DIGITAL_TERRAIN_SLOPE_MODEL_MOSAIC/ImageServer` |
| Septic rating, farmland class, water table, bedrock | NRCS Soil Data Access | `sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest` |
| Well depths within 1 mile | OWRD well logs | `gis.wrd.state.or.us/.../Well_Reports_Query_WGS84/FeatureServer/0` |
| Groundwater restricted areas | OWRD via GEOHub | `.../Groundwater_Restricted_Areas/FeatureServer/0` |
| Water rights (places of use) | OWRD | `gis.wrd.state.or.us/.../Water_Rights_by_Type_and_Use_WGS84/FeatureServer` |
| Wildland-urban interface | GEOHub | `.../Oregon_Wildland_Urban_Interface/FeatureServer/0` |
| Channel migration zones | DOGAMI via GEOHub | `.../Oregon_Channel_Migration/FeatureServer/0` |
| Tsunami evacuation zones | DOGAMI via GEOHub | `.../DOGAMI_Tsunami_Evacuation_Zones_2013/FeatureServer/0` |
| Tax lots (parcel outline) | OWRD public view | `gis.wrd.state.or.us/.../Tax_Lots_Public_View_WGS84/MapServer/2` |

## Known limits

- **There is no public statewide parcel layer.** Coverage is the table above; ODF's statewide tax lot service needs a token. For other counties, draw the boundary using the county's own parcel viewer.
- **Assessor data exists only where the county publishes it** (table above). Other counties would need their own connector or a paid parcel API (Regrid, ATTOM and similar).
- **County services are third-party and change without notice.** If one goes down or renames fields, that county falls back to the next source or to drawing.
- **Statewide zoning is generalised.** The county's zoning map and code decide what's allowed.
- **Slope is sampled.** The app takes about 30 lidar points, not the full raster. Lidar coverage isn't complete.
- **Soils are listed by map unit, not area-weighted.**
- **No road access check yet.** ODOT's road layer sits on a different server. Legal access comes from the title report anyway.
- **Wildfire uses the WUI boundary only.** For the hazard rating, see the Oregon Wildfire Risk Explorer.

## Ideas for next steps

- County assessor connectors for the counties you care about (owner, value, last sale, tax deferral status).
- Area-weighted soils using SDA's map unit polygons.
- Distance to nearest public road and power line.
- Saved parcel list with side-by-side comparison and a weighted score.
- Comparable land sales, if you have a data source.
