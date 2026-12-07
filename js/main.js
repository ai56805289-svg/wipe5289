// CLEARMAX PRO - 메인 스크립트
// 데이터·가격·번호는 data.js에서 관리

const won = n => n.toLocaleString('ko-KR') + '원';
const UA = navigator.userAgent;
const IS_IOS = /iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_MOBILE = IS_IOS || /Android|Mobile/i.test(UA);


const byId = id => document.getElementById(id);
const rowById = {};
wiperData.forEach(r => { rowById[r.id] = r; });

document.addEventListener('DOMContentLoaded', () => {
  initNav();
  renderSummary();
  renderBrandBar();
  renderPrice();
  initFilters();
  applyUrlParams();
  applyFilters();
  initActions();
  initModal();
  initFAQ();
  initScrollAnimation();
});

// ======================== 공통
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// 판매 중인 제품의 가격 범위 (가장 싼 값만 보여주면 단종 차종 가격이 대표 가격처럼 보임)
function priceRange() {
  const prices = wiperData.filter(r => r.status === 'on' && r.group).map(r => PRICE_GROUPS[r.group].price);
  return [Math.min(...prices), Math.max(...prices)];
}
function priceRangeText() {
  const [lo, hi] = priceRange();
  return lo === hi ? won(lo) : `${lo.toLocaleString('ko-KR')}~${won(hi)}`;
}
// 택배비 포함 총액과 세트당 가격 (택배비는 주문 1건에 한 번)
const BULK_SETS = [1, 2, 3, 5];
function bulkRows(price) {
  return BULK_SETS.map(n => {
    const total = price * n + SHIPPING.fee;
    return { n, total, per: Math.round(total / n / 100) * 100, hot: n === BULK_SETS[BULK_SETS.length - 1] };
  });
}
function boxText(r) {
  return (r.box || []).map(n => String(n).padStart(2, '0')).join('·');
}
function boxBadge(r) {
  return r.box && r.box.length ? `<span class="box-badge" title="상자 번호">📦 ${boxText(r)}</span>` : '<span class="box-none">-</span>';
}
function title(r) {
  return `${r.brand} ${r.model}${r.code ? ' (' + r.code + ')' : ''}`;
}

// ======================== NAV
function initNav() {
  const hamburger = byId('hamburger');
  const nav = byId('mainNav');
  if (!hamburger || !nav) return;
  hamburger.addEventListener('click', () => nav.classList.toggle('open'));
  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
}

// ======================== 요약 수치
function renderSummary() {
  const on = wiperData.filter(r => r.status === 'on').length;
  const brands = new Set(wiperData.map(r => r.brand)).size;
  byId('statOn').textContent = on;
  byId('statTotal').textContent = wiperData.length;
  byId('statBrands').textContent = brands;
  byId('statPrice').textContent = priceRangeText();
  byId('heroTotal').textContent = wiperData.length;
  byId('heroPrice').textContent = priceRangeText();
  byId('heroShip').textContent = `🚚 택배비 ${won(SHIPPING.fee)} (여러 세트도 1번만)`;
  const [lo, hi] = priceRange();
  byId('heroUnit').textContent = lo === hi ? '1세트(운전석+조수석) · 전 차종 같은 가격' : '1세트(운전석+조수석) · 차종별 가격';
  byId('heroBulk').innerHTML = lo === hi ? bulkRows(lo).map(b => `
    <div class="hb${b.hot ? ' hot' : ''}"><b>${b.n}세트</b><span>${won(b.total)}</span><small>세트당 ${won(b.per)}</small></div>`).join('') : '';
  const tel = SMS_PHONE_NUMBER.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
  ['ctaPhone', 'footPhone'].forEach(id => { const a = byId(id); a.textContent = id === 'ctaPhone' ? `📞 전화·문자 ${tel}` : tel; a.href = `tel:${SMS_PHONE_NUMBER}`; });
  byId('faqShip').textContent = `택배비는 ${won(SHIPPING.fee)}입니다. 여러 세트를 주문해도 택배비는 한 번만 받아서, 많이 살수록 세트당 가격이 내려갑니다.`;
}

function brandsInOrder() {
  const present = new Set(wiperData.map(r => r.brand));
  return BRAND_ORDER.filter(b => present.has(b)).concat([...present].filter(b => !BRAND_ORDER.includes(b)));
}

function renderBrandBar() {
  const bar = byId('brandBar');
  const select = byId('brandFilter');
  brandsInOrder().forEach(b => {
    const on = wiperData.filter(r => r.brand === b && r.status === 'on').length;
    const tag = document.createElement('button');
    tag.type = 'button';
    tag.className = 'brand-tag' + (on ? '' : ' brand-tag-out');
    tag.textContent = b;
    tag.addEventListener('click', () => {
      select.value = b;
      applyFilters();
      byId('compat').scrollIntoView({ behavior: 'smooth' });
    });
    bar.appendChild(tag);

    const opt = document.createElement('option');
    opt.value = b;
    opt.textContent = on ? `${b} (판매중 ${on})` : `${b} (품절)`;
    select.appendChild(opt);
  });
}

// ======================== 가격
const RETURN_NOTES = [
  `단순 변심 반품은 왕복 택배비 ${won(SHIPPING.fee * 2)} 고객 부담`,
  '장착하거나 사용한 제품은 반품 불가',
  '주문 전 커넥터 사진과 지금 쓰는 와이퍼를 꼭 비교해 주세요',
  '저희가 다른 제품을 보낸 경우는 무료 교환'
];

function renderPrice() {
  const groups = Object.values(PRICE_GROUPS);
  const single = groups.every(g => g.price === groups[0].price);
  const card = (name, desc, price) => `
    <div class="price-group fade-in">
      <div class="price-group-name">${esc(name)}</div>
      <div class="price-group-desc">${esc(desc)}</div>
      <div class="price-group-price">${won(price)}<small> / 1세트</small></div>
      <div class="price-group-two">택배비 포함 1세트 ${won(price + SHIPPING.fee)} · 2세트 ${won(price * 2 + SHIPPING.fee)} · 3세트 ${won(price * 3 + SHIPPING.fee)}</div>
    </div>`;
  const bulkCard = b => `
    <div class="price-group bulk fade-in${b.hot ? ' hot' : ''}">
      ${b.hot ? '<div class="bulk-flag">가장 저렴</div>' : ''}
      <div class="price-group-name">${b.n}세트</div>
      <div class="price-group-price">${won(b.total)}</div>
      <div class="price-group-desc">택배비 포함</div>
      <div class="price-group-two">세트당 ${won(b.per)}</div>
    </div>`;
  byId('priceGrid').classList.remove('price-grid-single');
  byId('priceGrid').innerHTML = single
    ? bulkRows(groups[0].price).map(bulkCard).join('')
    : groups.map(g => card(g.name, g.desc, g.price)).join('');
  byId('priceNotes').innerHTML = [
    `1세트 ${won(groups[0].price)} · 택배비 ${won(SHIPPING.fee)} (${SHIPPING.note})`,
    '1세트 = 운전석 + 조수석 앞 와이퍼 2개 (뒤 와이퍼 미포함)',
    ...RETURN_NOTES,
    '카센터·대량(10세트 이상)은 문자로 문의하시면 별도 단가 안내'
  ].map(t => `<li>${esc(t)}</li>`).join('');
  byId('faqReturn').textContent = RETURN_NOTES.join('. ') + '.';
}

// ======================== 호환표
let filtered = [];

function initFilters() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('brandFilter').addEventListener('change', applyFilters);
  byId('onlyOn').addEventListener('change', applyFilters);
}

// 링크 공유용: index.html?q=W212 또는 ?brand=벤츠
function applyUrlParams() {
  const p = new URLSearchParams(location.search);
  const q = p.get('q');
  const brand = p.get('brand');
  if (q) byId('searchInput').value = q;
  if (brand) byId('brandFilter').value = brand;
  if (p.get('on') === '1') byId('onlyOn').checked = true;
  if (q || brand) setTimeout(() => byId('compat').scrollIntoView(), 300);
}

function normalize(s) {
  return String(s ?? '').toLowerCase().replace(/\s+/g, '');
}

function applyFilters() {
  const keyword = normalize(byId('searchInput').value);
  const brand = byId('brandFilter').value;
  const onlyOn = byId('onlyOn').checked;

  filtered = wiperData.filter(r => {
    if (brand && r.brand !== brand) return false;
    if (onlyOn && r.status !== 'on') return false;
    if (!keyword) return true;
    // 칸별로 비교 (여러 칸을 이어 붙이면 'jetta 6세대'가 'a6'에 걸리는 문제 방지)
    const boxKeys = (r.box || []).flatMap(n => [`${n}번`, `${String(n).padStart(2, '0')}번`]);
    const fields = [r.brand, r.model, r.code, r.years, r.adapter, r.driver, r.passenger, ...boxKeys, ...String(r.kw).split(/\s+/)];
    return fields.some(f => normalize(f).includes(keyword));
  });
  // 브랜드 안에서는 판매중을 먼저 (브랜드 순서는 유지)
  const brandIdx = {};
  brandsInOrder().forEach((b, i) => { brandIdx[b] = i; });
  filtered = filtered.map((r, i) => ({ r, i })).sort((x, y) =>
    (brandIdx[x.r.brand] - brandIdx[y.r.brand]) || ((x.r.status === 'on' ? 0 : 1) - (y.r.status === 'on' ? 0 : 1)) || (x.i - y.i)
  ).map(x => x.r);

  const on = filtered.filter(r => r.status === 'on').length;
  byId('resultCount').textContent = `${filtered.length}개 차종 · 판매중 ${on} · 품절 ${filtered.length - on}`;
  renderTable();
  renderCards();
}

function priceOf(r) {
  return r.status === 'on' && r.group ? PRICE_GROUPS[r.group].price : null;
}

function statusCell(r) {
  if (r.status !== 'on') return '<span class="status status-out">품절</span>';
  const photo = r.img ? `<button type="button" class="btn-photo" data-photo="${r.id}">📷 사진</button>` : '';
  return `<div class="order-btns">${photo}<button type="button" class="btn-sms" data-order="${r.id}">📱 문자 주문</button></div>`;
}

function modelCell(r) {
  const same = r.same ? `<div class="row-note">${r.same}번과 같은 제품</div>` : '';
  return `<div class="model-name">${esc(r.model)}</div>${r.code ? `<div class="model-code">${esc(r.code)}</div>` : ''}${same}`;
}

function renderTable() {
  const tbody = byId('wiperTableBody');
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="no-result">검색 결과가 없습니다. 차종과 연식을 문자로 남겨 주시면 확인해 드립니다.</td></tr>';
    return;
  }
  tbody.innerHTML = filtered.map(r => {
    return `<tr class="${r.status === 'on' ? '' : 'row-out'}">
      <td>${boxBadge(r)}</td>
      <td><span class="brand-badge">${esc(r.brand)}</span></td>
      <td>${modelCell(r)}</td>
      <td class="years-text">${esc(r.years || '-')}</td>
      <td><span class="adapter-badge">${esc(r.adapter)}</span></td>
      <td class="size-text">${esc(r.driver)} / ${esc(r.passenger)}</td>
      <td>${statusCell(r)}</td>
    </tr>`;
  }).join('');
}

function renderCards() {
  const box = byId('mobileCards');
  if (!filtered.length) {
    box.innerHTML = '<p class="no-result">검색 결과가 없습니다. 차종과 연식을 문자로 남겨 주시면 확인해 드립니다.</p>';
    return;
  }
  box.innerHTML = filtered.map(r => {
    const price = priceOf(r);
    return `<div class="mobile-card ${r.status === 'on' ? '' : 'row-out'}">
      <div class="mobile-card-header">
        ${r.box && r.box.length ? boxBadge(r) : ''}
        <span class="brand-badge">${esc(r.brand)}</span>
        <span class="mobile-card-model">${esc(r.model)}${r.code ? ` <small>${esc(r.code)}</small>` : ''}</span>
        ${r.status === 'on' ? `<span class="mobile-price">${won(price)}</span>` : '<span class="status status-out">품절</span>'}
      </div>
      <div class="mobile-card-specs">
        <span>📅 ${esc(r.years || '-')}</span>
        <span>🔌 <span class="adapter-badge">${esc(r.adapter)}</span></span>
        <span>📏 운전석 ${esc(r.driver)} · 조수석 ${esc(r.passenger)}</span>
      </div>
      ${r.same ? `<div class="row-note">${r.same}번과 같은 제품으로 발송</div>` : ''}
      ${r.status === 'on' ? statusCell(r) : ''}
    </div>`;
  }).join('');
}

// ======================== 버튼 (이벤트 위임)
function initActions() {
  document.addEventListener('click', e => {
    const order = e.target.closest('[data-order]');
    if (order) { sendSMS(rowById[order.dataset.order]); return; }
    const photo = e.target.closest('[data-photo]');
    if (photo) { openModal(rowById[photo.dataset.photo]); return; }
    const general = e.target.closest('[data-sms="general"]');
    if (general) { sendSMS(null); }
  });
}

// ======================== 문자 주문
function buildMessage(r) {
  if (!r) {
    return `안녕하세요. CLEARMAX PRO 와이퍼 문의드립니다.\n\n차종: \n연식: \n수량: 1세트\n\n확인 부탁드립니다.`;
  }
  const g = PRICE_GROUPS[r.group];
  const same = r.same ? `\n발송 제품: ${r.same}번` : '';
  const box = boxText(r) ? `상자 번호: ${boxText(r)}\n` : '';
  return `안녕하세요. CLEARMAX PRO 와이퍼 주문 문의드립니다.\n\n` + box +
    `차종: ${title(r)}\n연식: ${r.years || '-'}\n커넥터: ${r.adapter}\n` +
    `길이: 운전석 ${r.driver} / 조수석 ${r.passenger}${same}\n` +
    `수량: 1세트\n가격: ${won(g.price)} + 배송비 ${won(SHIPPING.fee)} = ${won(g.price + SHIPPING.fee)}\n(2세트 이상도 배송비는 1건만)\n\n` +
    `※ 단순 변심 반품은 왕복 택배비 고객 부담, 장착·사용한 제품은 반품 불가에 동의합니다.\n\n` +
    `받는 분 / 주소: \n\n주문 확인 부탁드립니다.`;
}

function sendSMS(r) {
  const msg = buildMessage(r);
  if (!IS_MOBILE) {
    if (navigator.clipboard) navigator.clipboard.writeText(msg).catch(() => {});
    showToast('PC에서는 문자 앱이 열리지 않을 수 있어요. 휴대폰으로 접속해 주문해 주세요. (주문 내용은 복사됐습니다)');
  }
  const sep = IS_IOS ? '&' : '?';
  window.location.href = `sms:${SMS_PHONE_NUMBER}${sep}body=${encodeURIComponent(msg)}`;
}

let toastTimer;
function showToast(text) {
  const t = byId('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 4500);
}

// ======================== 사진 모달
let modalRow = null;

function initModal() {
  const modal = byId('photoModal');
  byId('modalClose').addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
  byId('modalOrder').addEventListener('click', () => { if (modalRow) sendSMS(modalRow); });
}

function openModal(r) {
  modalRow = r;
  const pad = String(r.img).padStart(2, '0');
  const count = IMAGE_COUNT[r.img] || 1;
  byId('modalBrand').textContent = r.brand;
  byId('modalTitle').textContent = `${r.model}${r.code ? ' (' + r.code + ')' : ''}`;
  byId('modalInfo').innerHTML = `
    <span class="box-badge">📦 상자 ${boxText(r)}</span>
    <span>📅 ${esc(r.years || '-')}</span>
    <span>🔌 ${esc(r.adapter)}</span>
    <span>📏 운전석 ${esc(r.driver)} · 조수석 ${esc(r.passenger)}</span>
    <span>💰 ${won(PRICE_GROUPS[r.group].price)} / 1세트</span>`;
  const photos = [`<figure><img src="images/w${pad}a.jpg" alt="박스 라벨 사진" loading="lazy"><figcaption>박스 라벨</figcaption></figure>`];
  if (count > 1) photos.push(`<figure><img src="images/w${pad}b.jpg" alt="커넥터 사진" loading="lazy"><figcaption>커넥터 (지금 와이퍼와 비교)</figcaption></figure>`);
  byId('modalPhotos').innerHTML = photos.join('');
  byId('modalNote').textContent = r.note || '';
  byId('modalNote').style.display = r.note ? 'block' : 'none';
  byId('photoModal').classList.add('open');
  byId('photoModal').setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  byId('photoModal').classList.remove('open');
  byId('photoModal').setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  modalRow = null;
}

// ======================== FAQ
function initFAQ() {
  document.querySelectorAll('.faq-q').forEach(q => {
    q.addEventListener('click', function () {
      const item = this.closest('.faq-item');
      const isOpen = item.classList.contains('open');
      document.querySelectorAll('.faq-item.open').forEach(i => i.classList.remove('open'));
      if (!isOpen) item.classList.add('open');
    });
  });
}

// ======================== SCROLL ANIMATION
function initScrollAnimation() {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => { if (entry.isIntersecting) entry.target.classList.add('visible'); });
  }, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' });
  document.querySelectorAll('.fade-in').forEach(el => observer.observe(el));
}
