/* Oregon Land Check — client-side parcel screening against public Oregon GIS services.
 * All services below allow cross-origin requests, so the page needs no server. */

const SVC = {
  geohub: 'https://services8.arcgis.com/8PAo5HGmvRMlF2eU/arcgis/rest/services',
  taxlots: 'https://gis.wrd.state.or.us/server/rest/services/tax/Tax_Lots_Public_View_WGS84/MapServer',
  wells: 'https://gis.wrd.state.or.us/server/rest/services/dynamic/Well_Reports_Query_WGS84/FeatureServer/0',
  wrights: 'https://gis.wrd.state.or.us/server/rest/services/dynamic/Water_Rights_by_Type_and_Use_WGS84/FeatureServer',
  fema: 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer',
  slope: 'https://gis.dogami.oregon.gov/arcgis/rest/services/lidar/DIGITAL_TERRAIN_SLOPE_MODEL_MOSAIC/ImageServer',
  sda: 'https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest',
};
const L_ = {
  zoning: `${SVC.geohub}/Zoning/FeatureServer/0`,
  comp: `${SVC.geohub}/City_and_County_Comprehensive_Plan_Designations/FeatureServer/0`,
  ugb: `${SVC.geohub}/UGB_2022/FeatureServer/0`,
  wui: `${SVC.geohub}/Oregon_Wildland_Urban_Interface/FeatureServer/0`,
  slidoDeposits: `${SVC.geohub}/SLIDO_Release_4p5_wMetadata_gdb/FeatureServer/4`,
  slidoPoints: `${SVC.geohub}/SLIDO_Release_4p5_wMetadata_gdb/FeatureServer/1`,
  slidoSuscept: `${SVC.geohub}/SLIDO_Release_4p5_wMetadata_gdb/FeatureServer/8`,
  wetlands: [0, 1, 2].map(i => `${SVC.geohub}/Oregon_Wetlands_NWI/FeatureServer/${i}`),
  channel: `${SVC.geohub}/Oregon_Channel_Migration/FeatureServer/0`,
  gwra: `${SVC.geohub}/Groundwater_Restricted_Areas/FeatureServer/0`,
  tsunami: `${SVC.geohub}/DOGAMI_Tsunami_Evacuation_Zones_2013/FeatureServer/0`,
  address: `${SVC.geohub}/Oregon_Address_Points/FeatureServer/0`,
  femaZones: `${SVC.fema}/28`,
};
// Water-right "places of use" layers worth knowing about on rural land.
const WR_LAYERS = { 65: 'Surface water / irrigation', 105: 'Groundwater / irrigation', 59: 'Surface water / agriculture',
  99: 'Groundwater / agriculture', 77: 'Surface water / domestic', 117: 'Groundwater / domestic', 62: 'Surface water / livestock', 102: 'Groundwater / livestock' };

const LINKS = {
  zoning: 'https://www.oregon.gov/lcd/about/pages/contact-local-planning.aspx',
  efu: 'https://www.oregon.gov/lcd/FF/Pages/index.aspx',
  fema: 'https://msc.fema.gov/portal/search',
  hazvu: 'https://gis.dogami.oregon.gov/maps/hazvu/',
  slido: 'https://gis.dogami.oregon.gov/maps/slido/',
  wildfire: 'https://oregonexplorer.info/topics/wildfire-risk',
  wells: 'https://apps.wrd.state.or.us/apps/gw/well_log/',
  wris: 'https://apps.wrd.state.or.us/apps/wr/wrinfo/',
  soils: 'https://websoilsurvey.nrcs.usda.gov/app/',
  dsl: 'https://www.oregon.gov/dsl/wetlands-waters/pages/default.aspx',
  septic: 'https://www.oregon.gov/deq/Residential/Pages/Onsite-Agents.aspx',
};

/* ---------------- county tax lot + assessor sources ----------------
 * Tried in order on a map click; the first layer that returns a lot wins.
 * norm() maps each county's field names onto one record shape. */
const joinAddr = (...p) => p.map(s => String(s ?? '').trim().replace(/^Oregon$/i, 'OR')).filter(s => s && !/^,/.test(s)).join(', ');
const COUNTY_SOURCES = [
  { county: 'Deschutes', url: 'https://services1.arcgis.com/znO8Hz1SuVVohYhZ/arcgis/rest/services/Taxlots/FeatureServer/0',
    norm: a => ({ maptaxlot: a.TAXLOT, links: [['DIAL property report', a.DIAL]] }), details: deschutesDetails },
  { county: 'Crook', url: 'https://gis.crookcountyor.gov/server/rest/services/OpenData/TaxlotandTables/MapServer/0',
    norm: a => ({ maptaxlot: a.MapTaxlot, acres: a.TaxlotAcre, links: [['County records', a.REFLink]] }), details: crookDetails },
  { county: 'Hood River', url: 'https://services7.arcgis.com/xtfQPw7zwSRPkcfN/arcgis/rest/services/Tax_Lot_Parcels_Public/FeatureServer/54',
    norm: a => ({ maptaxlot: a.MAPTAXLOT, owner: a.OWNER, situs: a.SITUS === 'Data Not Available' ? '' : a.SITUS, acres: a.TAXLOT_ACRES,
      mailing: joinAddr(a.MAILING_AD, a.CITY, a.STATE, a.ZIP), propClass: a.PROPERTY_C, propDesc: a.PROP_CLASS,
      rmvLand: a.LAND_VALUE, rmvImpr: a.IMPROVE_VALUE, rmvTotal: a.TOTAL_RMV, av: a.ASSESS_VALUE,
      yearBuilt: +a.YEAR_BUILT || null, sqft: a.SQ_FT || null, links: [['Assessor map', a.ORMAPLink]] }) },
  { county: 'Wasco', url: 'https://public.co.wasco.or.us/gisserver/rest/services/Taxlots/MapServer/0',
    norm: a => ({ maptaxlot: a.MapTaxlot, owner: a.Taxpayer, acres: a.CalculatedAcres,
      mailing: joinAddr(a.MailingAddress1, a.MailingAddress2, a.MailingCity, a.MailingState, a.MailingZIP) }) },
  { county: 'Gilliam', url: 'https://services3.arcgis.com/e3KSI9Py4B7m3xu6/arcgis/rest/services/Gilliam01_TL/FeatureServer/6',
    norm: a => ({ maptaxlot: a.MapTaxlot, owner: a.OWNERSHIP, situs: a.SITUS, acres: a.TaxlotAcre,
      mailing: joinAddr(a.M_ADDRESS, a.M_CITY, a.M_STATE, a.M_ZIP), propClass: a.PROPERTY_CLASS }) },
  { county: 'Sherman', partial: 'Only lots within 1 mile of the Columbia River are published.',
    url: 'https://services6.arcgis.com/xEHq4N54Na2L3oyh/arcgis/rest/services/Columbia_River_Tax_Lots/FeatureServer/4',
    norm: a => ({ maptaxlot: a.MAPTAXLOT, owner: a.OWNER, acres: a.TaxlotAcre, mailing: joinAddr(a.M_ADDRESS, a.CITY_ST_ZI),
      situs: joinAddr(`${a.SITUSHOUSE || ''} ${a.SITUS_STRE || ''}`, a.SITUS_CITY), propClass: a.PROPERTY_C,
      rmvLand: a.RMV_LAND, rmvImpr: a.RMV_IMPR, av: a.AV_TOTAL }) },
  { county: 'Morrow', url: 'https://services6.arcgis.com/MQGnkVpUbcAxMorv/arcgis/rest/services/Taxlots_wo_Ownership/FeatureServer/18',
    norm: a => ({ maptaxlot: a.MapTaxlot, acres: a.TaxlotAcre }) },
  { county: null, url: 'https://gis.wrd.state.or.us/server/rest/services/tax/Tax_Lots_Public_View_WGS84/MapServer/2',
    norm: a => ({ county: a.county_name, maptaxlot: a.maptaxlot, acres: a.taxlot_acre,
      situs: joinAddr(a.site_address, a.site_citystatezip), mailing: joinAddr(a.owner_address, a.owner_citystatezip) }) },
];

/* ---------------- county coverage (shown at the top of the page) ----------------
 * Keep in step with COUNTY_SOURCES and the README table. */
const COVERAGE_TIERS = {
  full: { label: 'Parcel lines + owner/assessor data', cls: 'green',
    text: 'Click a parcel to load its boundary and the owner/assessor record. All checks run.' },
  lines: { label: 'Parcel lines only', cls: 'info',
    text: 'Click a parcel to load its boundary. No owner or value data; get those from the county assessor. All checks run.' },
  partial: { label: 'Partial parcel lines', cls: 'amber',
    text: 'Only tax lots within 1 mile of the Columbia River load. Elsewhere, draw the boundary yourself. All checks run.' },
  none: { label: 'No parcel lines — draw the boundary', cls: 'amber',
    text: 'No public tax lot layer. Trace the parcel with Draw boundary, using the county\'s own parcel viewer as a guide. All checks run on what you draw; no owner or value data.' },
};
const COUNTY_COVERAGE = {
  Baker: 'lines', Benton: 'lines', Clackamas: 'lines', Clatsop: 'none', Columbia: 'none', Coos: 'none', Crook: 'full',
  Curry: 'lines', Deschutes: 'full', Douglas: 'none', Gilliam: 'full', Grant: 'lines', Harney: 'lines', 'Hood River': 'full',
  Jackson: 'lines', Jefferson: 'lines', Josephine: 'none', Klamath: 'lines', Lake: 'lines', Lane: 'none', Lincoln: 'lines',
  Linn: 'none', Malheur: 'none', Marion: 'none', Morrow: 'lines', Multnomah: 'none', Polk: 'none', Sherman: 'partial',
  Tillamook: 'lines', Umatilla: 'none', Union: 'none', Wallowa: 'none', Wasco: 'full', Washington: 'none', Wheeler: 'lines',
  Yamhill: 'none',
};
const COUNTY_EXTRA = {
  Crook: 'Includes taxes and county zoning.', Deschutes: 'Includes values, last sale and a DIAL link.',
  'Hood River': 'Includes values and buildings.', Wasco: 'Owner and mailing address; no values.',
  Gilliam: 'Owner, mailing address and property class; no values.',
  Morrow: 'Boundary only; no owner.',
};
const ALWAYS_LIMITS = 'In every county: zoning is the generalised statewide layer (the county decides), and slope needs lidar, which does not cover all land.';
function coverageHtml(name) {
  const t = COVERAGE_TIERS[COUNTY_COVERAGE[name]];
  if (!t) return '';
  return `<span class="covBadge ${t.cls}">${esc(t.label)}</span> ${esc(t.text)}${COUNTY_EXTRA[name] ? ` ${esc(COUNTY_EXTRA[name])}` : ''}`;
}
function setupCoverage() {
  const names = Object.keys(COUNTY_COVERAGE);
  $('countyPick').insertAdjacentHTML('beforeend', names.map(n => `<option>${esc(n)}</option>`).join(''));
  $('countyPick').onchange = () => showCountyCoverage($('countyPick').value);
  $('covList').innerHTML = Object.entries(COVERAGE_TIERS).map(([k, t]) => {
    const list = names.filter(n => COUNTY_COVERAGE[n] === k);
    return `<div><span class="covBadge ${t.cls}">${esc(t.label)}</span> <span class="covCount">${list.length}</span><p>${list.map(esc).join(', ')}</p></div>`;
  }).join('') + `<p class="hint">${esc(ALWAYS_LIMITS)} County services are third-party and can go offline without notice.</p>`;
  try { const saved = localStorage.getItem('olc:county'); if (saved && COUNTY_COVERAGE[saved]) { $('countyPick').value = saved; showCountyCoverage(saved); } } catch { /* storage blocked */ }
}
function showCountyCoverage(name) {
  $('countyStatus').innerHTML = name ? coverageHtml(name) : '';
  try { name ? localStorage.setItem('olc:county', name) : localStorage.removeItem('olc:county'); } catch { /* storage blocked */ }
}

const tableRows = async (url, where, extra = {}) =>
  (await arc(url, { where, outFields: '*', returnGeometry: false, ...extra })).features.map(f => f.attributes);
const sq = s => String(s).replace(/'/g, "''");

async function deschutesDetails(r) {
  const T = 'https://services1.arcgis.com/znO8Hz1SuVVohYhZ/arcgis/rest/services/Taxlots/FeatureServer';
  const k = sq(r.maptaxlot);
  const [mail, addr, vals, sales, impr] = await Promise.all([
    tableRows(`${T}/4`, `MAP_TAXLOT='${k}'`), tableRows(`${T}/1`, `TaxLot='${k}'`), tableRows(`${T}/7`, `Taxlot='${k}'`),
    tableRows(`${T}/8`, `Taxlot='${k}'`), tableRows(`${T}/3`, `Taxlot='${k}'`)].map(p => p.catch(() => [])));
  const m = mail[0] || {}, a = addr[0] || {}, v = vals[0] || {}, s = sales[0] || {}, i = impr[0] || {};
  Object.assign(r, {
    owner: m.OWNER, mailing: joinAddr(m.M_ADDRESS, m.M_CITYSTZIP), situs: joinAddr(a.Address, a.City, a.Zip),
    acres: i.Land_Size_Acres || r.acres, propClass: i.Property_Class,
    rmvLand: v.RMV_Land, rmvImpr: v.RMV_Impr, rmvTotal: v.RMV_Total, av: v.AV_Total,
    lastSale: s.Total_Sales_Price_1 ? { price: s.Total_Sales_Price_1, date: s.Sales_Date_1, note: s.Reject_Description_1 } : null,
    yearBuilt: +i.Year_Built_1 || null, sqft: i.Total_Sqft_1 || null, building: i.Stat_Class_Desc_1,
  });
}

async function crookDetails(r) {
  const T = 'https://gis.crookcountyor.gov/server/rest/services/OpenData/TaxlotandTables/MapServer';
  const k = `MAPTAXLOT='${sq(r.maptaxlot)}'`;
  const [gen, vals, sales, taxes, impr, addr, zones] = await Promise.all(
    [2, 10, 6, 9, 3, 7, 11].map(i => tableRows(`${T}/${i}`, k).catch(() => [])));
  const newest = (rows, f) => [...rows].sort((a, b) => String(b[f]).localeCompare(String(a[f])))[0] || {};
  const g = gen[0] || {}, v = newest(vals, 'TAX_YEAR'), t = newest(taxes, 'TAX_YEAR'), i = newest(impr, 'YEAR_BUILT');
  const s = [...sales].sort((a, b) => (b.SALES_DATE || 0) - (a.SALES_DATE || 0))[0];
  Object.assign(r, {
    owner: g.OWNER, mailing: joinAddr(g.M_ADDRESS, g.M_CITY, g.M_STATE, g.M_ZIP), situs: addr.map(x => x.FULL_ADDRESS).filter(Boolean).join('; '),
    acres: g.LAND_SIZE_ACRES || r.acres, propClass: g.PROPERTY_CLASS, propDesc: g.CLASS_DESCRIPTION,
    rmvLand: v.RMV_LAND, rmvImpr: v.RMV_IMPR, rmvTotal: v.RMV_TOTAL, av: v.AV_TOTAL, valueYear: v.TAX_YEAR,
    tax: t.TAXES_PAID != null ? { amount: t.ORIGINAL_TAX, year: t.TAX_YEAR } : null,
    lastSale: s && s.SALES_PRICE ? { price: s.SALES_PRICE, date: s.SALES_DATE } : null,
    yearBuilt: +i.YEAR_BUILT || null, sqft: i.TOTAL_SQFT || null, building: i.STAT_CLASS_DESC,
    countyZone: zones.map(z => `${z.ZONE} ${z.ZONE_DESC}${z.PROPORTION < 0.99 ? ` (${Math.round(z.PROPORTION * 100)}%)` : ''}`).join('; '),
  });
}

/* ---------------- map ---------------- */
const map = L.map('map', { zoomControl: true }).setView([44.0, -120.6], 7);
const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' });
const imagery = L.esri.tiledMapLayer({ url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer', maxZoom: 19, attribution: 'Esri, Maxar' });
imagery.addTo(map);

const overlays = {
  'Tax lots': L.layerGroup([
    L.esri.dynamicMapLayer({ url: SVC.taxlots, layers: [2], opacity: 0.8, minZoom: 13 }),
    L.esri.dynamicMapLayer({ url: 'https://gis.crookcountyor.gov/server/rest/services/OpenData/TaxlotandTables/MapServer', layers: [0], opacity: 0.8, minZoom: 13 }),
    L.esri.dynamicMapLayer({ url: 'https://public.co.wasco.or.us/gisserver/rest/services/Taxlots/MapServer', layers: [0], opacity: 0.8, minZoom: 13 }),
    ...COUNTY_SOURCES.filter(s => /FeatureServer/.test(s.url)).map(s => L.esri.featureLayer({ url: s.url, minZoom: 15, fields: ['OBJECTID'],
      style: () => ({ color: '#f5c518', weight: 1, fill: false }) })),
  ]),
  'FEMA flood zones': L.esri.dynamicMapLayer({ url: SVC.fema, layers: [28], opacity: 0.5 }),
  'Zoning (statewide)': L.esri.featureLayer({ url: L_.zoning, minZoom: 14, simplifyFactor: 0.5,
    style: f => ({ color: zoneColor(f.properties.orZCode), weight: 1, fillOpacity: 0.25 }),
    onEachFeature: (f, l) => l.bindTooltip(`${f.properties.orZCode || ''} ${f.properties.orZDesc || ''}<br>${f.properties.localZCode || ''} ${f.properties.localZDesc || ''}`) }),
  'Wetlands (NWI/LWI)': L.esri.featureLayer({ url: L_.wetlands[1], minZoom: 14, style: () => ({ color: '#1f78b4', weight: 1, fillOpacity: 0.35 }) }),
  'Landslide deposits (SLIDO)': L.esri.featureLayer({ url: L_.slidoDeposits, minZoom: 13, style: () => ({ color: '#a6461b', weight: 1, fillOpacity: 0.3 }) }),
  'Urban growth boundaries': L.esri.featureLayer({ url: L_.ugb, style: () => ({ color: '#7b3294', weight: 2, fill: false }) }),
  'Lidar slope': L.esri.imageMapLayer({ url: SVC.slope, opacity: 0.5 }),
};
overlays['Tax lots'].addTo(map);
L.control.layers({ 'Imagery': imagery, 'Streets': street }, overlays, { collapsed: true }).addTo(map);

function zoneColor(code = '') {
  if (/^(EFU|FF|MFL)/.test(code)) return '#d9a400';
  if (/^(PF80|SF80|FOR|RNG)/.test(code)) return '#2f7d32';
  if (/^(RR|VLDR|LDR|MLDR|MDR|MHDR|HDR|VHDR|Res)/.test(code)) return '#e0533d';
  if (/^(C|MUR|RC|UC)/.test(code)) return '#c2185b';
  if (/^(I|RI|MA)/.test(code)) return '#6a1b9a';
  return '#607d8b';
}

let parcelLayer = null;
let drawPts = [], drawLine = null, drawing = false;
const $ = id => document.getElementById(id);

/* ---------------- ArcGIS helpers ---------------- */
async function arc(url, params, op = 'query') {
  const body = new URLSearchParams({ f: 'json', ...params });
  const res = await fetch(`${url}/${op}`, { method: 'POST', body });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  if (j.error) throw new Error(j.error.message || 'service error');
  return j;
}
function esriPolygon(feature) {
  const geom = turf.getGeom(feature);
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  // Esri wants outer rings clockwise, holes counter-clockwise.
  const rings = [];
  polys.forEach(p => p.forEach((ring, i) => {
    const cw = turf.booleanClockwise(ring);
    rings.push((i === 0) === cw ? ring : [...ring].reverse());
  }));
  return JSON.stringify({ rings, spatialReference: { wkid: 4326 } });
}
function esriToGeoJSON(g, props = {}) {
  if (!g || !g.rings) return null;
  const polys = [];
  for (const ring of g.rings) {
    if (ring.length < 4) continue;
    if (turf.booleanClockwise(ring) || !polys.length) polys.push([ring]);
    else polys[polys.length - 1].push(ring);
  }
  if (!polys.length) return null;
  return polys.length === 1 ? turf.polygon(polys[0], props) : turf.multiPolygon(polys, props);
}
const polyQuery = (url, parcel, extra = {}) => arc(url, {
  geometry: esriPolygon(parcel), geometryType: 'esriGeometryPolygon', inSR: 4326, outSR: 4326,
  spatialRel: 'esriSpatialRelIntersects', outFields: '*', returnGeometry: true, geometryPrecision: 6, ...extra,
});
function overlapAcres(parcel, esriFeatures) {
  let m2 = 0;
  for (const f of esriFeatures) {
    const g = esriToGeoJSON(f.geometry);
    if (!g) continue;
    try { const x = turf.intersect(parcel, g); if (x) m2 += turf.area(x); } catch (e) { /* bad geometry: skip */ }
  }
  return m2 / 4046.86;
}
const pct = (a, total) => total > 0 ? Math.min(100, (a / total) * 100) : 0;
const fmt = (n, d = 1) => Number(n).toLocaleString(undefined, { maximumFractionDigits: d });
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch { out[k] = null; } }
  }));
  return out;
}

/* ---------------- checks ----------------
 * Each check returns { level: red|amber|green|info, summary, detail } */
const CHECKS = [
  { id: 'zoning', title: 'Zoning', run: checkZoning },
  { id: 'ugb', title: 'Urban growth boundary', run: checkUGB },
  { id: 'flood', title: 'FEMA flood zone', run: checkFlood },
  { id: 'wetlands', title: 'Mapped wetlands', run: checkWetlands },
  { id: 'landslide', title: 'Landslide history', run: checkLandslide },
  { id: 'slope', title: 'Slope (lidar)', run: checkSlope },
  { id: 'soils', title: 'Soils: septic & farmland', run: checkSoils },
  { id: 'wells', title: 'Nearby wells (1 mile)', run: checkWells },
  { id: 'gwra', title: 'Groundwater restrictions', run: checkGWRA },
  { id: 'wrights', title: 'Water rights on the land', run: checkWaterRights },
  { id: 'wildfire', title: 'Wildfire exposure', run: checkWildfire },
  { id: 'channel', title: 'River channel migration', run: checkChannel },
  { id: 'tsunami', title: 'Tsunami zone', run: checkTsunami },
];

async function checkZoning(p, ctx) {
  const r = await polyQuery(L_.zoning, p);
  if (!r.features.length) return { level: 'amber', summary: 'No statewide zoning polygon here.', detail: `Call the ${link(LINKS.zoning, 'county or city planning office')} to confirm zoning.` };
  const by = {};
  for (const f of r.features) {
    const a = f.attributes, key = a.orZCode || a.localZCode || '?';
    by[key] = by[key] || { code: a.orZCode, desc: a.orZDesc, local: `${a.localZCode || ''} ${a.localZDesc || ''}`.trim(), owner: a.ownerName, acres: 0 };
    by[key].acres += overlapAcres(p, [f]);
  }
  const zones = Object.values(by).sort((a, b) => b.acres - a.acres);
  const main = zones[0]; ctx.zone = main.code || '';
  const list = zones.map(z => `<b>${esc(z.code || '?')}</b> ${esc(z.desc || '')}${z.local ? ` (local: ${esc(z.local)})` : ''} — ${fmt(pct(z.acres, ctx.acres), 0)}%`).join('<br>');
  const c = main.code || '';
  const resource = /^(EFU|FF|PF80|SF80|FOR|RNG)/.test(c);
  const minLot = (c.match(/(\d+)$/) || [])[1];
  let level = 'info', summary = `${esc(main.desc || c)}.`;
  if (ctx.intent === 'home') {
    if (resource) {
      level = 'red';
      summary = `Resource zone (${esc(c)}). A new house is not allowed outright: it usually needs a farm-income, lot-of-record or forest template test, and approval is not guaranteed.`;
      if (minLot && ctx.acres < +minLot) summary += ` The parcel (${fmt(ctx.acres)} ac) is under the ${minLot}-acre minimum, so it can't be split and needs an existing-lot pathway.`;
    } else if (/^MFL/.test(c)) { level = 'amber'; summary = 'Marginal farm land zone: homes are possible but conditional.'; }
    else if (/^(RR|VLDR|LDR|MLDR|MDR|MHDR|HDR|VHDR|Res|MUR)/.test(c)) { level = 'green'; summary = `Residential zone (${esc(c)}). A dwelling is generally allowed, subject to lot size and septic and water feasibility.`; }
    else if (/^(OSC|POS|PF|NP|IRM|BD|CE)/.test(c)) { level = 'red'; summary = `${esc(main.desc)}. Residential use is unlikely.`; }
    else { level = 'amber'; summary = `${esc(main.desc || c)}. Check whether a dwelling is allowed.`; }
  } else if (ctx.intent === 'farm') {
    level = /^(EFU|FF|MFL|RR)/.test(c) ? 'green' : resource ? 'info' : 'amber';
    summary = /^(EFU|FF)/.test(c) ? `Farm zone (${esc(c)}). Farm use is protected and gets special property tax assessment.` : `${esc(main.desc || c)}.`;
  } else {
    level = resource ? 'amber' : 'info';
    summary = resource ? `Resource zone (${esc(c)}). Upzoning or division is hard under Goals 3/4, so plan on farm or forest value, not development value.` : `${esc(main.desc || c)}.`;
  }
  return { level, summary, detail: `${list}<br>The statewide layer is generalised; get the official zoning and code from ${link(LINKS.zoning, 'local planning')}. ${resource ? link(LINKS.efu, 'DLCD farm & forest rules') : ''}` };
}

async function checkUGB(p, ctx) {
  const r = await polyQuery(L_.ugb, p, { returnGeometry: false });
  ctx.inUGB = r.features.length > 0;
  return ctx.inUGB
    ? { level: 'info', summary: `Inside the ${esc(r.features[0].attributes.instName || '')} urban growth boundary.`, detail: 'City services may be available. Ask whether annexation is required before you can build, and what system development charges apply.' }
    : { level: 'info', summary: 'Outside any urban growth boundary (rural land).', detail: 'Expect a well, a septic system and possibly a private road. Rural zoning rarely changes.' };
}

async function checkFlood(p, ctx) {
  const r = await polyQuery(L_.femaZones, p, { outFields: 'FLD_ZONE,ZONE_SUBTY,SFHA_TF', maxAllowableOffset: 0.00002 });
  if (!r.features.length) return { level: 'info', summary: 'No FEMA flood mapping returned for this area.', detail: `Check the ${link(LINKS.fema, 'FEMA Map Service Center')}.` };
  const sfha = r.features.filter(f => f.attributes.SFHA_TF === 'T');
  const fw = r.features.filter(f => /FLOODWAY/i.test(f.attributes.ZONE_SUBTY || ''));
  const sAc = overlapAcres(p, sfha), fwAc = overlapAcres(p, fw);
  const zones = [...new Set(r.features.map(f => f.attributes.FLD_ZONE))].join(', ');
  const sP = pct(sAc, ctx.acres), fP = pct(fwAc, ctx.acres);
  let level = 'green', summary = `Outside the 1% annual-chance floodplain (zones: ${esc(zones)}).`;
  if (fP > 0.5) { level = 'red'; summary = `${fmt(fP, 0)}% is in a regulatory floodway, where building is effectively prohibited.`; }
  else if (sP > 25) { level = 'red'; summary = `${fmt(sP, 0)}% is in the Special Flood Hazard Area (zones ${esc(zones)}).`; }
  else if (sP > 0.5) { level = 'amber'; summary = `${fmt(sP, 0)}% is in the Special Flood Hazard Area. Keep any building site out of it.`; }
  else if (/\bD\b/.test(zones)) { level = 'amber'; summary = 'Zone D: flood hazard has not been studied here.'; }
  return { level, summary, detail: `If a lender is involved, flood insurance is mandatory for structures in the SFHA. ${link(LINKS.fema, 'FEMA FIRM panels')}` };
}

async function checkWetlands(p, ctx) {
  const rs = await Promise.all(L_.wetlands.map(u => polyQuery(u, p, { outFields: 'ATTRIBUTE,WETLAND_TYPE,SOURCE_TYPE' }).catch(() => ({ features: [] }))));
  const feats = rs.flatMap(r => r.features);
  if (!feats.length) return { level: 'green', summary: 'No mapped wetlands on the parcel.', detail: `Wetland maps miss small and seasonal wetlands. Look for ponding, sedges or rushes on a winter visit. ${link(LINKS.dsl, 'DSL wetlands')}` };
  const ac = overlapAcres(p, feats), P = pct(ac, ctx.acres);
  const types = [...new Set(feats.map(f => f.attributes.WETLAND_TYPE).filter(Boolean))].slice(0, 4).join(', ');
  return { level: P > 25 ? 'red' : 'amber', summary: `About ${fmt(P, 0)}% (${fmt(ac, 2)} ac) is mapped as wetland${types ? ` (${esc(types)})` : ''}.`,
    detail: `Filling or grading a wetland needs a DSL removal-fill permit (and often a federal Section 404 permit). A wetland delineation will define the buildable area. ${link(LINKS.dsl, 'DSL wetlands')}` };
}

async function checkLandslide(p, ctx) {
  const buf = turf.buffer(p, 0.3, { units: 'kilometers' });
  const [dep, pts, sus] = await Promise.all([
    polyQuery(L_.slidoDeposits, p, { outFields: 'TYPE_MOVE,MOVE_CLASS,CONFIDENCE,AGE' }),
    polyQuery(L_.slidoPoints, buf, { returnGeometry: false, outFields: 'SLIDE_NAME,TYPE_MOVE,DAMAGES' }),
    polyQuery(L_.slidoSuscept, p, { outFields: 'Suscept' }).catch(() => ({ features: [] })),
  ]);
  const dAc = overlapAcres(p, dep.features), dP = pct(dAc, ctx.acres);
  const high = sus.features.filter(f => /high/i.test(f.attributes.Suscept || ''));
  const hP = pct(overlapAcres(p, high), ctx.acres);
  const parts = [];
  if (dep.features.length) parts.push(`${fmt(dP, 0)}% of the parcel sits on mapped landslide deposits (${esc([...new Set(dep.features.map(f => f.attributes.MOVE_CLASS || f.attributes.TYPE_MOVE))].join(', '))}).`);
  if (pts.features.length) parts.push(`${pts.features.length} historic landslide point(s) within 300 m.`);
  if (high.length) parts.push(`${fmt(hP, 0)}% is rated high deep-landslide susceptibility.`);
  if (!parts.length) return { level: 'green', summary: 'No mapped landslides on or near the parcel.', detail: `Detailed lidar mapping only covers part of the state. ${link(LINKS.slido, 'SLIDO viewer')}` };
  const level = dP > 10 || hP > 25 ? 'red' : 'amber';
  return { level, summary: parts.join(' '), detail: `Budget for a geotechnical engineer before buying; lenders and insurers will ask. ${link(LINKS.slido, 'SLIDO')} · ${link(LINKS.hazvu, 'HazVu')}` };
}

async function checkSlope(p, ctx) {
  const bbox = turf.bbox(p);
  const side = Math.max(Math.sqrt(ctx.acres * 4046.86 / 30) / 1000, 0.005);
  let pts = turf.pointGrid(bbox, side, { units: 'kilometers', mask: p }).features;
  if (pts.length < 5) pts = [turf.pointOnFeature(p), ...pts];
  pts = pts.slice(0, 40);
  const vals = (await pool(pts, 6, async pt => {
    const [x, y] = pt.geometry.coordinates;
    const r = await arc(SVC.slope, { geometry: JSON.stringify({ x, y, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryPoint', returnGeometry: false, returnCatalogItems: false }, 'identify');
    const v = parseFloat(r.value); return Number.isFinite(v) ? v : null;
  })).filter(v => v !== null);
  if (!vals.length) return { level: 'info', summary: 'No lidar slope data here.', detail: 'Lidar coverage is not statewide.' };
  const toPct = d => Math.tan(d * Math.PI / 180) * 100;
  const pcts = vals.map(toPct);
  const steep = pcts.filter(v => v > 25).length / pcts.length * 100;
  const gentle = pcts.filter(v => v <= 15).length / pcts.length * 100;
  const med = median(pcts);
  let level = 'green';
  if (steep > 60) level = 'red'; else if (steep > 25 || gentle < 20) level = 'amber';
  return { level, summary: `Median slope ${fmt(med, 0)}%. ${fmt(gentle, 0)}% of the land is 15% or flatter; ${fmt(steep, 0)}% is steeper than 25%.`,
    detail: `Based on ${vals.length} lidar sample points. Slopes over 15–20% increase driveway, foundation and septic costs; many counties need a geotech report over 25%.` };
}

async function checkSoils(p, ctx) {
  const wkt = turf.getGeom(turf.simplify(p, { tolerance: 0.00005 }));
  const ring = (wkt.type === 'Polygon' ? wkt.coordinates : wkt.coordinates[0])[0];
  const wktStr = `POLYGON((${ring.map(c => `${c[0].toFixed(6)} ${c[1].toFixed(6)}`).join(',')}))`;
  const sql = `SELECT mu.mukey, mu.muname, mu.farmlndcl, ma.engstafdcd, ma.engdwbdcd, ma.drclassdcd, ma.wtdepannmin, ma.brockdepmin
    FROM mapunit mu JOIN muaggatt ma ON ma.mukey = mu.mukey
    WHERE mu.mukey IN (SELECT * FROM SDA_Get_Mukey_from_intersection_with_WktWgs84('${wktStr}'))`;
  const res = await fetch(SVC.sda, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: sql, format: 'JSON+COLUMNNAME' }) });
  const j = await res.json();
  const rows = (j.Table || []).slice(1);
  if (!rows.length) return { level: 'info', summary: 'No NRCS soil survey data returned.', detail: link(LINKS.soils, 'Web Soil Survey') };
  const septic = rows.map(r => r[3]).filter(Boolean);
  const vl = septic.filter(s => /very limited/i.test(s)).length;
  const prime = rows.filter(r => /prime|statewide importance/i.test(r[2] || '')).length;
  const shallowWT = rows.filter(r => r[6] !== null && +r[6] < 100).length;
  const table = rows.map(r => `<b>${esc(r[1])}</b><br>Septic: ${esc(r[3] || 'n/a')} · Dwellings w/ basement: ${esc(r[4] || 'n/a')} · ${esc(r[5] || '')}${r[6] !== null ? ` · water table ${esc(r[6])} cm` : ''}${r[7] !== null ? ` · bedrock ${esc(r[7])} cm` : ''} · ${esc(r[2] || '')}`).join('<br>');
  const parts = [`${rows.length} soil map unit(s).`];
  let level = 'green';
  if (vl === rows.length) { level = 'amber'; parts.push('Every unit is rated "very limited" for a standard septic drainfield; expect a pressure or sand-filter system, or a failed site evaluation.'); }
  else if (vl) { level = 'amber'; parts.push(`${vl} of ${rows.length} units are "very limited" for septic. Site the drainfield on the better soil.`); }
  else parts.push('No unit is rated "very limited" for septic.');
  if (shallowWT) parts.push('Seasonal high water table within 1 m in part of the parcel.');
  if (prime) parts.push(ctx.intent === 'farm' ? 'Includes prime or statewide-important farmland.' : 'Includes prime or statewide-important farmland, which makes non-farm approvals harder in farm zones.');
  return { level, summary: parts.join(' '), detail: `${table}<br>Only a DEQ or county septic site evaluation (test pits) settles septic feasibility. ${link(LINKS.soils, 'Web Soil Survey')} · ${link(LINKS.septic, 'DEQ onsite program')}` };
}

async function checkWells(p, ctx) {
  const c = turf.centroid(p).geometry.coordinates;
  const r = await arc(SVC.wells, { geometry: `${c[0]},${c[1]}`, geometryType: 'esriGeometryPoint', inSR: 4326, distance: 1609, units: 'esriSRUnit_Meter',
    spatialRel: 'esriSpatialRelIntersects', where: "type_of_log = 'Water Well'", outFields: 'completed_depth,post_static_water_level,depth_first_water,complete_date,work_new', returnGeometry: false });
  const w = r.features.map(f => f.attributes);
  const depths = w.map(a => a.completed_depth).filter(v => v > 0);
  const swl = w.map(a => a.post_static_water_level).filter(v => v > 0);
  const recent = w.filter(a => a.complete_date && a.complete_date > Date.now() - 15 * 365.25 * 864e5);
  const recentDepths = recent.map(a => a.completed_depth).filter(v => v > 0);
  if (!w.length) return { level: ctx.inUGB ? 'info' : 'amber', summary: 'No water well logs within 1 mile.', detail: `${ctx.inUGB ? 'Probably served by city water. Confirm.' : 'There\'s little local evidence that groundwater is available. Talk to a local well driller before buying.'} ${link(LINKS.wells, 'OWRD well log search')}` };
  const md = median(depths), mr = median(recentDepths);
  const deepening = mr && md && recentDepths.length >= 5 && mr > md * 1.3;
  const level = md > 500 || deepening ? 'amber' : 'green';
  return { level, summary: `${w.length} well logs within 1 mile. Median depth ${fmt(md, 0)} ft; median static water level ${swl.length ? fmt(median(swl), 0) + ' ft' : 'n/a'}.${recentDepths.length ? ` Wells drilled in the last 15 years: median ${fmt(mr, 0)} ft (${recentDepths.length}).` : ''}`,
    detail: `${deepening ? 'Newer wells are noticeably deeper, which can mean a declining water table. ' : ''}Drilling cost scales with depth. Logs show depth, not yield or water quality: ask for the existing well's log and get a flow and quality test (arsenic, nitrate, bacteria). ${link(LINKS.wells, 'OWRD well logs')}` };
}

async function checkGWRA(p, ctx) {
  const r = await polyQuery(L_.gwra, p, { returnGeometry: false });
  if (!r.features.length) return { level: 'green', summary: 'Not in a designated groundwater restricted area.', detail: 'Household (exempt) wells are generally allowed here; irrigation needs a permit.' };
  const a = r.features[0].attributes;
  const sentence = t => { t = String(t || '').trim(); return t && !/[.!?]$/.test(t) ? t + '.' : t; };
  return { level: ctx.intent === 'farm' ? 'red' : 'amber', summary: `In the ${esc(a.gwra_area_name)} groundwater restricted area (${esc(a.gwra_status || '')}).`,
    detail: `Allowable uses: ${esc(sentence(a.allowable_uses) || 'see order.')} ${esc(sentence(a.other_limitations))} New irrigation or commercial wells are restricted or prohibited; household (exempt) wells are still allowed. ${a.exhibit_link ? link(a.exhibit_link, 'Order / map') : ''}` };
}

async function checkWaterRights(p) {
  const ids = Object.keys(WR_LAYERS);
  const res = await pool(ids, 4, id => polyQuery(`${SVC.wrights}/${id}`, p, { returnGeometry: false, outFields: 'pou_display_short,wris_link,use_code_description,priority_date,wr_type,cert_nbr,wris_acres' }));
  const hits = [];
  res.forEach((r, i) => (r?.features || []).forEach(f => hits.push({ layer: WR_LAYERS[ids[i]], ...f.attributes })));
  if (!hits.length) return { level: 'info', summary: 'No mapped irrigation, agricultural, domestic or livestock water right on the parcel.', detail: `Without a water right, irrigation is limited to the exempt-well allowance (½ acre of lawn/garden). ${link(LINKS.wris, 'OWRD water rights search')}` };
  const seen = new Set();
  const list = hits.filter(h => { const k = h.pou_display_short + h.layer; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8)
    .map(h => `${esc(h.layer)}: ${h.wris_link ? link(h.wris_link, esc(h.pou_display_short || 'record')) : esc(h.pou_display_short)}${h.priority_date ? ` · priority ${new Date(h.priority_date).getFullYear()}` : ''}${h.cert_nbr ? ` · cert ${esc(h.cert_nbr)}` : ''}`).join('<br>');
  return { level: 'green', summary: `${seen.size} water right place(s) of use mapped on the parcel.`,
    detail: `${list}<br>Check the right is appurtenant to this land, in good standing, and has been used: rights unused for 5 straight years can be forfeited. Older priority dates get water first in shortages.` };
}

async function checkWildfire(p) {
  const r = await polyQuery(L_.wui, p, { returnGeometry: false });
  return r.features.length
    ? { level: 'amber', summary: 'In the wildland-urban interface.', detail: `Expect defensible-space requirements and higher or harder-to-get homeowner's insurance. Get an insurance quote before closing. ${link(LINKS.wildfire, 'Oregon Wildfire Risk Explorer')}` }
    : { level: 'info', summary: 'Not mapped as wildland-urban interface.', detail: `That isn't the same as low fire risk: much of rural Oregon still burns. ${link(LINKS.wildfire, 'Oregon Wildfire Risk Explorer')}` };
}

async function checkChannel(p, ctx) {
  const r = await polyQuery(L_.channel, p, { outFields: '*' });
  if (!r.features.length) return { level: 'green', summary: 'Not in a mapped channel migration zone.', detail: 'Mapping covers selected rivers only.' };
  const P = pct(overlapAcres(p, r.features), ctx.acres);
  return { level: P > 10 ? 'red' : 'amber', summary: `${fmt(P, 0)}% is in a mapped river channel migration zone.`, detail: 'The river can move and erode this ground. Keep structures well away from it.' };
}

async function checkTsunami(p) {
  const r = await polyQuery(L_.tsunami, p, { returnGeometry: false });
  return r.features.length
    ? { level: 'amber', summary: 'In a tsunami evacuation zone.', detail: `Critical facilities are restricted; check the evacuation route. ${link(LINKS.hazvu, 'HazVu')}` }
    : { level: 'green', summary: 'Not in a tsunami evacuation zone.', detail: '' };
}

/* ---------------- manual checklist ---------------- */
const CHECKLIST = [
  ['Preliminary title report', 'Shows vesting, liens, easements, CC&Rs and access rights. Read every exception.'],
  ['Legal access', 'Recorded easement or public road frontage, not just a driveway you can see. Is there a road maintenance agreement?'],
  ['Survey / boundary', 'Fences are not property lines. Get a survey if corners are unclear or you plan to build near a line.'],
  ['County planning: confirm the use', 'Ask for a Land Use Compatibility Statement or pre-application meeting for what you intend to build.'],
  ['Lawful lot of record', 'Confirm the parcel was created legally; illegally divided lots can\'t get permits.'],
  ['Septic site evaluation', 'Test pits by DEQ or the county. Make the purchase contingent on approval.'],
  ['Well: log, flow and quality test', 'Get the existing well\'s log, a 4-hour flow test, and tests for arsenic, nitrate and bacteria.'],
  ['Utilities', 'Get quotes for bringing power to the site; check internet options at the actual location.'],
  ['Property taxes & special assessment', 'Farm or forest deferral can trigger back taxes if the use changes. Ask the assessor.'],
  ['Environmental history', 'Old orchards, fuel tanks, dumps or industrial use → consider a Phase I environmental site assessment.'],
  ['Insurance quote', 'Fire and flood coverage for this exact address before you remove contingencies.'],
  ['Comparable sales', 'Price per acre for similar zoning, water and access. Raw land comps vary widely.'],
];
function renderChecklist(key) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('olc:' + key) || '{}'); } catch { /* storage unavailable */ }
  $('checklist').innerHTML = CHECKLIST.map(([t, d], i) =>
    `<li><input type="checkbox" id="ck${i}" ${saved[i] ? 'checked' : ''}><label for="ck${i}"><span>${t}<small>${d}</small></span></label></li>`).join('');
  $('checklist').onchange = e => {
    const i = e.target.id.slice(2); saved[i] = e.target.checked;
    try { localStorage.setItem('olc:' + key, JSON.stringify(saved)); } catch { /* ignore */ }
  };
}

/* ---------------- analysis ---------------- */
const LABEL = { red: 'Red flag', amber: 'Caution', green: 'OK', info: 'Info', pending: 'Checking…', error: 'Unavailable' };
function card(c, r) {
  return `<div class="check ${r.level}" id="chk-${c.id}"><h4><span>${c.title}</span><span class="badge">${LABEL[r.level]}</span></h4>${r.summary ? `<p>${r.summary}</p>` : ''}${r.detail ? `<p class="detail">${r.detail}</p>` : ''}</div>`;
}

const money = n => n == null || n === '' ? null : '$' + Math.round(Number(n)).toLocaleString();
const asDate = d => { if (!d) return ''; const x = typeof d === 'number' ? new Date(d) : new Date(String(d)); return isNaN(x) ? esc(d) : x.toLocaleDateString(undefined, { year: 'numeric', month: 'short' }); };

function recordCard(r, mappedAcres) {
  const ac = r.acres || mappedAcres;
  const rmv = r.rmvTotal ?? (r.rmvLand != null || r.rmvImpr != null ? Number(r.rmvLand || 0) + Number(r.rmvImpr || 0) : null);
  const special = /^[56]/.test(String(r.propClass || '').trim());
  const rows = [
    ['Owner', esc(r.owner)], ['Mailing address', esc(r.mailing)], ['Site address', esc(r.situs)],
    ['Property class', r.propClass ? `${esc(r.propClass)}${r.propDesc ? ' — ' + esc(r.propDesc) : ''}` : ''],
    ['County zoning', esc(r.countyZone)],
    ['Real market value', rmv ? `${money(rmv)} (land ${money(r.rmvLand) || '—'}, improvements ${money(r.rmvImpr) || '—'})${r.valueYear ? ` · ${esc(r.valueYear)}` : ''}` : ''],
    ['Land RMV per acre', r.rmvLand && ac ? money(r.rmvLand / ac) : ''],
    ['Assessed value (taxed)', rmv ? money(r.av) : ''],
    ['Last tax bill', r.tax ? `${money(r.tax.amount)} (${esc(r.tax.year)})` : ''],
    ['Last recorded sale', r.lastSale ? `${money(r.lastSale.price)} · ${asDate(r.lastSale.date)}${ac ? ` · ${money(r.lastSale.price / ac)}/ac` : ''}${r.lastSale.note ? ` · ${esc(r.lastSale.note)}` : ''}` : ''],
    ['Main building', r.yearBuilt || r.sqft || r.building ? [esc(r.building), r.yearBuilt ? `built ${r.yearBuilt}` : '', r.sqft ? `${fmt(r.sqft, 0)} sq ft` : ''].filter(Boolean).join(' · ') : ''],
  ].filter(([, v]) => v && String(v).trim());
  const links = (r.links || []).filter(([, u]) => u).map(([t, u]) => link(esc(u.replace(/\s/g, '%20')), t)).join(' · ');
  return `<div class="check info"><h4><span>Assessor record</span><span class="badge">${esc(r.county)} County</span></h4>
    ${rows.length ? `<dl class="rec">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : '<p class="detail">This county\'s public layer has the boundary only. Get owner and value from the county assessor.</p>'}
    ${r.partial ? `<p class="detail">${esc(r.partial)}</p>` : ''}
    <p class="detail">Real market value is the assessor's estimate, not an appraisal; land RMV often lags the market.${special ? ' On farm or forest class land the county figure may be the special-assessment value, far below what the land would sell for.' : ''} ${links}</p></div>`;
}

// Oregon property class codes: 5xx farm, 6xx forest. These usually mean special (deferred) assessment.
function taxStatus(r) {
  const pc = String(r.propClass || '').trim();
  if (!pc) return null;
  if (/^5/.test(pc)) return { level: 'amber', summary: `Property class ${esc(pc)} (farm). Likely on farm-use special assessment.`,
    detail: 'If the land is disqualified (no farm use, or a non-farm dwelling is approved), up to 5–10 years of deferred taxes can come due. Ask the assessor for the potential additional tax liability and who pays it at closing.' };
  if (/^6/.test(pc)) return { level: 'amber', summary: `Property class ${esc(pc)} (forest). Likely on forestland special assessment.`,
    detail: 'Removing it from forest assessment can trigger back taxes. Ask the assessor for the potential additional tax liability, and confirm any stocking or harvest obligations.' };
  if (/^9/.test(pc)) return { level: 'info', summary: `Property class ${esc(pc)} (exempt or public).`, detail: 'Publicly owned or exempt. Check whether it is actually for sale and what tax it will carry once it\'s private.' };
  return { level: 'green', summary: `Property class ${esc(pc)}. No farm or forest special assessment indicated.`, detail: '' };
}

async function analyze(parcel, meta) {
  const acres = turf.area(parcel) / 4046.86;
  const ctx = { acres, intent: $('intent').value };
  $('empty').hidden = true; $('report').hidden = false;
  $('parcelTitle').textContent = meta.title || 'Drawn boundary';
  $('parcelMeta').innerHTML = [`${fmt(acres, 2)} acres (mapped)`, meta.sub].filter(Boolean).join(' · ');
  $('verdict').className = 'verdict'; $('verdict').textContent = 'Running checks…';
  $('checks').innerHTML = CHECKS.map(c => card(c, { level: 'pending' })).join('');
  $('record').innerHTML = meta.record ? recordCard(meta.record, acres) : '';
  renderChecklist(meta.key || 'drawn');

  // UGB first: other checks use it.
  const order = ['ugb', ...CHECKS.map(c => c.id).filter(i => i !== 'ugb')];
  const results = {};
  const runOne = async id => {
    const c = CHECKS.find(x => x.id === id);
    let r;
    try { r = await c.run(parcel, ctx); } catch (e) { r = { level: 'error', summary: 'Service did not respond.', detail: esc(e.message) }; }
    results[id] = r;
    document.getElementById('chk-' + id).outerHTML = card(c, r);
  };
  await runOne(order[0]);
  await pool(order.slice(1), 5, runOne);

  if (meta.record) {
    const t = taxStatus(meta.record);
    if (t) { results.tax = t; $('checks').insertAdjacentHTML('beforeend', card({ id: 'tax', title: 'Property tax status' }, t)); }
  }
  const vals = Object.values(results);
  const reds = vals.filter(r => r.level === 'red').length, ambers = vals.filter(r => r.level === 'amber').length;
  const v = $('verdict');
  if (reds) { v.className = 'verdict red'; v.textContent = `${reds} red flag${reds > 1 ? 's' : ''} and ${ambers} caution${ambers === 1 ? '' : 's'}. Resolve the red flags before spending money on this parcel.`; }
  else if (ambers) { v.className = 'verdict amber'; v.textContent = `No red flags. ${ambers} caution${ambers > 1 ? 's' : ''} to price in or check before making an offer.`; }
  else { v.className = 'verdict green'; v.textContent = 'No red flags in public data. Move on to the checklist below.'; }
  // keep red/amber cards on top
  const box = $('checks'), rank = { red: 0, amber: 1, error: 2, info: 3, green: 4 };
  [...box.children].sort((a, b) => rank[a.classList[1]] - rank[b.classList[1]]).forEach(n => box.appendChild(n));
}

let lastParcel = null;
function showParcel(geojson, meta) {
  lastParcel = { geojson, meta };
  if (parcelLayer) map.removeLayer(parcelLayer);
  parcelLayer = L.geoJSON(geojson, { style: { color: '#ffeb3b', weight: 3, fillOpacity: 0.08 } }).addTo(map);
  map.fitBounds(parcelLayer.getBounds(), { maxZoom: 17, padding: [30, 30] });
  analyze(geojson, meta);
}

/* ---------------- interactions ---------------- */
map.on('click', async e => {
  if (drawing) { addVertex(e.latlng); return; }
  const { lat, lng } = e.latlng;
  $('hint').textContent = 'Looking up tax lot…';
  const hits = await Promise.all(COUNTY_SOURCES.map(async src => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
    try {
      const body = new URLSearchParams({ f: 'json', geometry: `${lng},${lat}`, geometryType: 'esriGeometryPoint', inSR: 4326, outSR: 4326,
        spatialRel: 'esriSpatialRelIntersects', outFields: '*', returnGeometry: true });
      const j = await (await fetch(`${src.url}/query`, { method: 'POST', body, signal: ctl.signal })).json();
      return j.features && j.features.length ? { src, f: j.features[0] } : null;
    } catch { return null; } finally { clearTimeout(t); }
  }));
  const hit = hits.find(Boolean);
  if (!hit) {
    $('hint').innerHTML = 'No public tax lot here. Use <b>Draw boundary</b> and trace the parcel from the county map.';
    return;
  }
  const rec = { county: hit.src.county, partial: hit.src.partial, ...hit.src.norm(hit.f.attributes) };
  const g = esriToGeoJSON(hit.f.geometry);
  if (!g) { $('hint').textContent = 'Tax lot found but its shape could not be read. Draw the boundary instead.'; return; }
  if (hit.src.details) { $('hint').textContent = 'Loading assessor record…'; try { await hit.src.details(rec); } catch { /* keep partial record */ } }
  $('hint').textContent = 'Tax lot loaded. Click another parcel or draw a boundary.';
  showParcel(g, { title: rec.situs ? rec.situs.split(';')[0] : `Map tax lot ${rec.maptaxlot}`,
    sub: `${esc(rec.county)} County · map tax lot ${esc(rec.maptaxlot)}${rec.acres ? ` · assessor ${fmt(rec.acres, 2)} ac` : ''}`,
    key: `${rec.county}:${rec.maptaxlot}`, record: rec });
});

function addVertex(ll) {
  drawPts.push(ll);
  if (drawLine) map.removeLayer(drawLine);
  drawLine = L.polygon(drawPts, { color: '#ffeb3b', dashArray: '4 4', weight: 2, fillOpacity: 0.05 }).addTo(map);
  $('finishBtn').disabled = drawPts.length < 3;
}
$('drawBtn').onclick = () => {
  drawing = true; drawPts = []; if (drawLine) map.removeLayer(drawLine); drawLine = null;
  $('finishBtn').hidden = false; $('finishBtn').disabled = true; $('drawBtn').hidden = true;
  $('hint').textContent = 'Click each corner of the parcel, then press Finish shape.';
  map.getContainer().style.cursor = 'crosshair';
};
$('finishBtn').onclick = () => {
  if (drawPts.length < 3) return;
  const ring = drawPts.map(p => [p.lng, p.lat]); ring.push(ring[0]);
  drawing = false; $('finishBtn').hidden = true; $('drawBtn').hidden = false; map.getContainer().style.cursor = '';
  if (drawLine) map.removeLayer(drawLine); drawLine = null;
  const c = drawPts[0];
  showParcel(turf.polygon([ring]), { title: 'Drawn boundary', sub: `near ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`, key: `draw:${c.lat.toFixed(4)},${c.lng.toFixed(4)}` });
  $('hint').textContent = 'Boundary drawn. Click a parcel or draw again.';
};
$('clearBtn').onclick = () => {
  drawing = false; drawPts = []; if (drawLine) map.removeLayer(drawLine); drawLine = null;
  if (parcelLayer) map.removeLayer(parcelLayer); parcelLayer = null;
  $('finishBtn').hidden = true; $('drawBtn').hidden = false; map.getContainer().style.cursor = '';
  $('report').hidden = true; $('empty').hidden = false;
};
$('intent').onchange = () => { if (parcelLayer && lastParcel) analyze(lastParcel.geojson, lastParcel.meta); };
$('printBtn').onclick = () => window.print();

const ABBR = { ST: 'STREET', RD: 'ROAD', AVE: 'AVENUE', AV: 'AVENUE', DR: 'DRIVE', LN: 'LANE', CT: 'COURT', PL: 'PLACE', BLVD: 'BOULEVARD', HWY: 'HIGHWAY', WAY: 'WAY',
  CIR: 'CIRCLE', TER: 'TERRACE', PKWY: 'PARKWAY', LP: 'LOOP', N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST', NE: 'NORTHEAST', NW: 'NORTHWEST', SE: 'SOUTHEAST', SW: 'SOUTHWEST' };
$('searchForm').onsubmit = async e => {
  e.preventDefault();
  const q = $('searchBox').value.trim();
  const ll = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (ll) { map.setView([+ll[1], +ll[2]], 17); return; }
  const street = q.split(',')[0].toUpperCase().replace(/[.']/g, '').split(/\s+/).map(w => ABBR[w] || w).join(' ');
  $('hint').textContent = 'Searching…';
  try {
    const r = await arc(L_.address, { where: `UPPER(ADDRESS_FULL) LIKE '${street.replace(/'/g, "''")}%'`, outFields: 'ADDRESS_FULL,Inc_Muni,Uninc_Comm,County', outSR: 4326, returnGeometry: true, resultRecordCount: 10 });
    if (!r.features.length) { $('hint').textContent = 'Address not found. Try the full street name, or paste lat, lon.'; return; }
    const f = r.features[0];
    map.setView([f.geometry.y, f.geometry.x], 18);
    L.popup().setLatLng([f.geometry.y, f.geometry.x]).setContent(`${esc(f.attributes.ADDRESS_FULL)}<br>${esc(f.attributes.Inc_Muni || f.attributes.Uninc_Comm || '')} ${esc(f.attributes.County || '')}${r.features.length > 1 ? `<br><small>${r.features.length} matches; showing first</small>` : ''}`).openOn(map);
    const cn = String(f.attributes.County || '').replace(/ County$/i, '');
    if (COUNTY_COVERAGE[cn]) { $('countyPick').value = cn; showCountyCoverage(cn); }
    const tier = COUNTY_COVERAGE[cn];
    $('hint').innerHTML = tier === 'none' ? `${esc(cn)} County has no public tax lots. Use <b>Draw boundary</b> to trace the parcel.`
      : tier === 'partial' ? `Click the parcel. If no tax lot loads (${esc(cn)} County publishes only lots near the Columbia), use <b>Draw boundary</b>.`
      : 'Now click the parcel.';
  } catch { $('hint').textContent = 'Address service unavailable.'; }
};

setupCoverage();
