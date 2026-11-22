(() => {
  const photos = window.DestinationImageData;
  const word = (th, en) => document.documentElement.lang === 'en' ? en : th;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[character]);
  const key = (district, category, id) => [district, category, id].join('/');
  const photo = id => photos[id]?.faceReviewStatus === 'withheld' ? undefined : photos[id];
  const illustration = '<svg viewBox="0 0 112 54" aria-hidden="true"><path d="M2 43l20-18 11 8L55 11l34 29 11-9 10 10M2 49c14-5 25-5 38 0s24 5 37 0 23-5 33 0"/><circle cx="82" cy="12" r="7"/></svg>';

  function markup(id, title, category, options = {}) {
    const record = options.record || photo(id);
    const fallback = '<span class="destination-fallback">' + illustration +
      '<span class="destination-fallback-name">' + escape(title) + '</span><small>' +
      escape(category) + '</small><small>' + (photos[id]?.faceReviewStatus === 'withheld' ? word('กำลังคัดภาพสถานที่ที่ไม่มีใบหน้าคน','Selecting a destination photograph without faces') : word('ยังไม่มีภาพถ่ายที่ยืนยันได้','No verified photograph')) + '</small></span>';
    if (!record) return '<span class="destination-media">' + fallback + '</span>';
    const variants = record.variants;
    const image = variants.find(variant => variant.path === record.localImagePath);
    const srcset = variants.map(variant => variant.path + ' ' + variant.width + 'w').join(', ');
    const sizes = options.sizes || '(max-width: 600px) 92vw, (max-width: 1000px) 46vw, 380px';
    const alt = options.decorative ? '' : word(record.altTh, record.altEn);
    const pending = record.verificationStatus === 'search-result-unverified';
    const status = pending ? '<span class="destination-photo-status">' + word('ภาพจากผลค้นหา · รอยืนยันสถานที่','Search image · location unconfirmed') + '</span>' : '';
    return '<span class="destination-media has-photo" data-photo-id="' + escape(id) + '" data-photo-verification="' + escape(record.verificationStatus || 'verified') + '">' + fallback +
      '<img src="' + escape(image.path) + '" srcset="' + escape(srcset) + '" sizes="' + escape(sizes) +
      '" alt="' + escape(alt) + '" width="' + image.width + '" height="' + image.height +
      '" loading="' + (options.priority ? 'eager' : 'lazy') + '" decoding="async"' + (options.priority ? ' fetchpriority="high"' : '') + '>' + status + '</span>';
  }

  function create(id, title, category, options) {
    const template = document.createElement('template');
    template.innerHTML = markup(id, title, category, options);
    return template.content.firstElementChild;
  }

  function photoState(event) {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    const media = image.closest('.destination-media.has-photo');
    if (!media) return;
    if (event.type === 'error') {
      media.classList.remove('has-photo', 'photo-ready');
      image.remove();
    } else {
      media.classList.add('photo-ready');
    }
  }
  document.addEventListener('load', photoState, true);
  document.addEventListener('error', photoState, true);

  function gallery(id) {
    const images = photo(id)?.gallery || [];
    if (!images.length) return '';
    return '<section class="place-photo-gallery" aria-labelledby="place-photo-gallery-title"><h2 id="place-photo-gallery-title">' +
      word('ภาพเพิ่มเติมของสถานที่','More photographs of this place') + '</h2><div class="place-photo-gallery__images">' +
      images.map(record => '<figure>' + markup(id, '', '', {record,sizes:'(max-width: 768px) 92vw, 960px'}) +
        '<figcaption><p>' + escape(word(record.altTh,record.altEn)) + '</p><p>' + escape(record.attribution) +
        ' · <a href="' + escape(record.sourceUrl) + '">' + word('ต้นฉบับ','Original photograph') + '</a> · <a href="' +
        escape(record.licenseUrl) + '">' + escape(record.license) + '</a></p><small>' +
        word('ย่อขนาดและแปลงเป็น WebP ภาพอาจถูกครอปตามขนาดจอ',record.modifications) + '</small></figcaption></figure>').join('') + '</div></section>';
  }

  function credits() {
    return '<ul class="photo-credit-list">' + Object.entries(photos).filter(([, record]) => record.faceReviewStatus !== 'withheld').map(([id, record]) =>
      '<li>' + markup(id, word(record.nameTh, record.nameEn || record.nameTh), word('ภาพถ่ายสถานที่','Destination photograph'), {decorative:true}) +
      '<div><h2>' + escape(word(record.nameTh, record.nameEn || record.nameTh)) + '</h2><p>' + escape(record.attribution) +
      '</p>' + (record.verificationStatus === 'search-result-unverified' ? '<p class="photo-identity-note">' + word('ภาพจากผลค้นหา ยังไม่ยืนยันว่าเป็นสถานที่เดียวกับรายการนี้','Search result image; not confirmed to depict this destination') + '</p>' : '') + '<p><a href="' + escape(record.sourceUrl) + '">' + word('ต้นฉบับ','Original photograph') +
      '</a>' + (record.licenseUrl ? ' · <a href="' + escape(record.licenseUrl) + '">' + escape(record.license) + '</a>' :
      ' · ' + word('ยังไม่ยืนยันสิทธิ์ใช้ซ้ำ','Reuse permission unconfirmed')) +
      '</p><small>' + word('ย่อขนาดและแปลงเป็น WebP ภาพอาจถูกครอปตามขนาดจอ',record.modifications) + '</small>' +
      (record.gallery || []).map(extra=>'<p>' + escape(word(extra.altTh,extra.altEn)) + ' · ' + escape(extra.photographer) +
        ' · <a href="' + escape(extra.sourceUrl) + '">' + word('ต้นฉบับ','Original photograph') + '</a> · <a href="' + escape(extra.licenseUrl) + '">' + escape(extra.license) + '</a></p>').join('') + '</div></li>').join('') + '</ul>';
  }

  function attribution(id) {
    const record = photo(id);
    if (!record) return '';
    return '<p class="place-photo-credit">' + word('ภาพ: ','Photo: ') +
      '<a href="' + escape(record.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' +
      escape(record.photographer || record.sourceName) + '</a> · <a href="#photos">' +
      word('เครดิตและสิทธิ์ภาพ','Credits and usage rights') + '</a>' +
      (record.verificationStatus === 'search-result-unverified' ? '<span class="photo-identity-note">' + word('ภาพจากผลค้นหา · รอยืนยันสถานที่','Search image · location unconfirmed') + '</span>' : '') + '</p>';
  }

  window.DestinationMedia = {key, photo, markup, create, credits, gallery, attribution};
})();
