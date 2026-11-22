const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const catalog = vm.runInNewContext(fs.readFileSync(path.join(root, 'destinations.js'), 'utf8') + '\nPHATTHALUNG_DATA');
const mapContext = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root, 'tourism-map.js'), 'utf8'), mapContext);
const manifestPath = path.join(root, 'destination-image-manifest.json');
const existing = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')).destinations : {};
const input = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : {};
const checkedOn = new Date().toISOString().slice(0, 10);
const rows = Object.entries(catalog.places).flatMap(([district, categories]) =>
  Object.entries(categories).flatMap(([category, records]) =>
    records.map(place => ({id: district + '/' + category + '/' + place.id, district, category, place}))));
assert.equal(new Set(rows.map(row => row.id)).size, rows.length, 'Duplicate destination IDs');
assert(Object.keys(input).every(id => rows.some(row => row.id === id)), 'Photo input contains unknown destinations');

const assignments = new Map();
const destinations = {};
for (const {id, district, category, place} of rows) {
  const legacy = place.image || null;
  if (legacy) {
    if (!assignments.has(legacy)) assignments.set(legacy, []);
    assignments.get(legacy).push(id);
  }
  const prior = ['verified','source-matched','search-result-unverified'].includes(existing[id]?.verificationStatus) ? existing[id] : null;
  const verified = Object.hasOwn(input, id) ? input[id] : prior;
  const mapped = mapContext.window.TourismMap.reference({districtId:district,categoryId:category,id:place.id});
  if (verified) {
    assert((verified.photographer || verified.sourceName) && verified.sourceUrl && verified.variants.length, id + ' has incomplete photo credits');
    for (const record of [verified,...(verified.gallery || [])]) {
      assert((record.photographer || record.sourceName) && record.sourceUrl && record.variants.length, id + ' has incomplete photo credits');
      assert(record.licenseUrl || record.usageRights === 'not-confirmed', id + ' has no rights status');
      assert(record.variants.some(variant => variant.path === record.localImagePath), id + ' has no matching local image');
      for (const {path: asset, width, height} of record.variants) {
        assert(width > 0 && height > 0 && fs.existsSync(path.join(root, asset)), id + ' missing photo variant ' + asset);
      }
    }
  }
  destinations[id] = {
    destinationId: id,
    nameTh: place.name, nameEn: place.nameEn || null, district, category,
    legacyCoordinates: place.coordinates || null,
    sourcedLocation: mapped ? {point:mapped.point, sourceUrl:mapped.source} : null,
    legacyImage: legacy, legacyImageUrl: legacy && /^https?:/i.test(legacy) ? legacy : null,
    legacyImageIssue: !legacy ? null : /^https?:/i.test(legacy) ? 'remote-unverified' :
      fs.existsSync(path.join(root, legacy)) ? 'license-and-source-undocumented' : 'missing-local-file',
    imageUrl: verified?.imageUrl || null,
    localImagePath: verified?.localImagePath || null,
    sourceUrl: verified?.sourceUrl || null,
    photographer: verified?.photographer || null,
    sourceName: verified?.sourceName || null,
    sourceTitle: verified?.sourceTitle || null,
    usageRights: verified?.usageRights || (verified ? 'open-license' : null),
    license: verified?.license || null,
    licenseUrl: verified?.licenseUrl || null,
    attribution: verified?.attribution || null,
    modifications: verified?.modifications || null,
    altTh: verified?.altTh || null, altEn: verified?.altEn || null,
    variants: verified?.variants || [],
    gallery: verified?.gallery || [],
    verificationStatus: verified ? verified.verificationStatus || 'verified' : legacy ? 'legacy-unverified' : 'missing',
    ...(verified?.faceReviewStatus ? {faceReviewStatus: verified.faceReviewStatus} : {}),
    lastVerifiedAt: verified?.verificationStatus === 'search-result-unverified' ? null : input[id] ? checkedOn : prior?.lastVerifiedAt || null,
    lastReviewedAt: input[id] ? checkedOn : prior?.lastReviewedAt || null,
  };
}
const records = Object.values(destinations);
const verified = records.filter(record => ['verified','source-matched','search-result-unverified'].includes(record.verificationStatus));
const missing = records.filter(record => !['verified','source-matched','search-result-unverified'].includes(record.verificationStatus));
const withheld = records.filter(record => record.faceReviewStatus === 'withheld');
const fallback = [...missing, ...withheld];
const legacy = records.filter(record => record.legacyImage);
const duplicates = [...assignments].filter(([, ids]) => ids.length > 1);
const verifiedForBrowser = Object.fromEntries(verified.map(({destinationId, legacyCoordinates, sourcedLocation, legacyImage, legacyImageUrl, legacyImageIssue, ...photo}) => [destinationId, photo]));
fs.writeFileSync(manifestPath, JSON.stringify({schemaVersion:1, destinations}, null, 2) + '\n');
fs.writeFileSync(path.join(root,'destination-image-data.js'), '// Generated by scripts/audit-destination-images.cjs\nwindow.DestinationImageData = ' + JSON.stringify(verifiedForBrowser, null, 2) + ';\n');
const csv = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
fs.writeFileSync(path.join(root,'destination-images-missing.csv'), '\uFEFF' + [
  'destinationId,district,category,nameTh,nameEn,status,legacyImage',
  ...fallback.map(record => [record.destinationId, record.district, record.category, record.nameTh, record.nameEn, record.faceReviewStatus === 'withheld' ? 'withheld-pending-face-free-photo' : record.verificationStatus, record.legacyImage].map(csv).join(',')),
].join('\r\n') + '\r\n');
const unconfirmed = records.filter(record => record.verificationStatus === 'search-result-unverified');
fs.writeFileSync(path.join(root,'destination-images-unconfirmed.csv'), '\uFEFF' + [
  'destinationId,nameTh,nameEn,sourceTitle,sourceUrl,localImagePath,status',
  ...unconfirmed.map(record => [record.destinationId,record.nameTh,record.nameEn,record.sourceTitle,record.sourceUrl,record.localImagePath,record.verificationStatus].map(csv).join(',')),
].join('\r\n') + '\r\n');
const text = [
  '# NoLaTalung destination image audit', '',
  '| Metric | Count |', '| --- | ---: |',
  '| Catalog destinations / unique IDs | ' + records.length + ' |',
  '| Districts | ' + new Set(records.map(record => record.district)).size + ' |',
  '| Catalog coordinate pairs (legacy, not validated for navigation) | ' + records.filter(record => record.legacyCoordinates).length + ' |',
  '| Separately sourced locations in the application map | ' + records.filter(record => record.sourcedLocation).length + ' |',
  '| Legacy records with an image assignment | ' + legacy.length + ' |',
  '| Legacy records with no assigned image | ' + (records.length - legacy.length) + ' |',
  '| Legacy remote image URLs | ' + legacy.filter(record => record.legacyImageUrl).length + ' |',
  '| Legacy missing local files | ' + legacy.filter(record => record.legacyImageIssue === 'missing-local-file').length + ' |',
  '| Legacy duplicate image paths | ' + duplicates.length + ' |',
  '| Legacy image assignments without source and reuse documentation | ' + legacy.filter(record => record.legacyImageIssue === 'license-and-source-undocumented').length + ' |',
  '| Destinations with attributed photographs | ' + verified.length + ' |',
  '| Open-license destination photographs | ' + verified.filter(record=>record.verificationStatus==='verified').length + ' |',
  '| Source-matched photographs with reuse rights unconfirmed | ' + verified.filter(record=>record.verificationStatus==='source-matched').length + ' |',
  '| Search-result images pending destination confirmation | ' + verified.filter(record=>record.verificationStatus==='search-result-unverified').length + ' |',
  '| Additional verified gallery photos | ' + verified.reduce((count,record)=>count+record.gallery.length,0) + ' |',
  '| Photographs withheld pending a face-free replacement | ' + withheld.length + ' |',
  '| Destinations displaying photographs | ' + (verified.length - withheld.length) + ' |',
  '| Destinations displaying a labeled fallback | ' + fallback.length + ' |',
  '', 'The catalog and existing photo files are retained. Photographs have individual source credits. Source-matched records identify the destination and original image page but do not assert permission or an open license. Credit alone is not evidence of permission. The missing-image CSV lists destinations still using a fallback.',
  '', '## Duplicate legacy assignments', '',
  ...duplicates.map(([asset, ids]) => '- **' + asset + '** · ' + ids.join(', ')),
  '', '## Photograph sources', '',
  ...verified.map(record => '- ' + record.nameTh + ' · ' + (record.photographer || record.sourceName) + (record.licenseUrl ? ' · [' + record.license + '](' + record.licenseUrl + ')' : ' · Reuse permission unconfirmed') + ' · [Source](' + record.sourceUrl + ')'),
  ...verified.flatMap(record => record.gallery.map(photo => '- ' + record.nameTh + ' / ' + photo.altTh + ' · ' + photo.photographer + ' · [' + photo.license + '](' + photo.licenseUrl + ') · [Source](' + photo.sourceUrl + ')')),
  '', 'Images have been resized and converted to WebP and may be cropped in the interface. Open-license derivatives retain their source license. Other records retain their unconfirmed rights status. OpenStreetMap tiles, routing, and weather are separate services.', '',
];
fs.writeFileSync(path.join(root,'IMAGE-COVERAGE.md'), text.join('\n'));
console.log(records.length + ' destinations, ' + (verified.length-withheld.length) + ' displaying photos, ' + fallback.length + ' fallbacks');
