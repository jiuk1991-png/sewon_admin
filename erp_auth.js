/**
 * 세원테크 ERP 사무실 워크스페이스 공용 인증 · 수정권한 가드
 * - 브라우저를 닫을 때까지 유지 (sessionStorage 전용)
 * - 전 직원 13개 사무실 화면 열람 허용 / '직원 · 권한 관리'만 최고관리자 전용
 * - 편집 가능 8개 메뉴는 직원별 수정권한(canEdit)에 따라 조회 전용 모드 자동 전환
 * - 현장 작업일보 키오스크(production_qr_kiosk.html)는 미적용
 */
(function () {
  const SESSION_KEY = 'sewon_erp_session_v1';
  const ADMIN_ONLY_MENUS = ['employees'];
  const EDITABLE_MENUS = [
    'production',
    'closing',
    'purchase_order',
    'inventory',
    'shipping',
    'quality',
    'item_master',
    'customers',
    'archive',
    'field_hr',
    'dev_history',
    'equipment_maint'
  ];

  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || !obj.token || !obj.user || !obj.user.empNo) return null;
      return obj;
    } catch (e) {
      return null;
    }
  }

  function saveSession(token, user) {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        token: String(token || ''),
        user: user || null,
        savedAt: Date.now()
      }));
    } catch (e) {}
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {}
    try {
      if (window.SEWON_CACHE) window.SEWON_CACHE.clearPrivate();
    } catch (e) {}
  }

  function getToken() {
    const s = getSession();
    return s ? s.token : '';
  }

  function getUser() {
    const s = getSession();
    return s ? s.user : null;
  }

  function isAdmin(userOverride) {
    const u = userOverride || getUser();
    if (!u) return false;
    return !!(u.isAdmin || u.role === '최고관리자' || (Array.isArray(u.allowedMenus) && u.allowedMenus.indexOf('ALL') !== -1));
  }

  function isEditableMenu(menuId) {
    return EDITABLE_MENUS.indexOf(menuId) !== -1;
  }

  function canView(menuId, userOverride) {
    const u = userOverride || getUser();
    if (!u) return false;
    if (isAdmin(u)) return true;
    if (menuId === 'employees') return canEdit('field_hr', u);
    if (ADMIN_ONLY_MENUS.indexOf(menuId) !== -1) return false;
    return true;
  }

  function canEdit(menuId, userOverride) {
    const u = userOverride || getUser();
    if (!u) return false;
    if (isAdmin(u)) return true;
    if (!menuId) return false;
    const list = Array.isArray(u.allowedMenus) ? u.allowedMenus : [];
    return list.indexOf('ALL') !== -1 || list.indexOf(menuId) !== -1;
  }

  function canAccess(menuId, userOverride) {
    return canView(menuId, userOverride);
  }

  function renderAccessDenied(menuId, user) {
    const nameStr = user ? `${user.name} (${user.empNo})` : '';
    const html = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f1f5f9;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Noto Sans KR','Malgun Gothic',sans-serif;">
        <div style="max-width:420px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;padding:28px;text-align:center;box-shadow:0 10px 30px rgba(15,23,42,0.08);">
          <div style="width:52px;height:52px;margin:0 auto 14px;border-radius:16px;background:#fef2f2;color:#dc2626;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;">🔒</div>
          <h2 style="margin:0 0 8px;font-size:18px;font-weight:900;color:#0f172a;">접근 권한이 필요한 메뉴입니다</h2>
          <p style="margin:0 0 18px;font-size:13px;line-height:1.6;color:#64748b;font-weight:600;">
            ${nameStr ? `현재 로그인 계정(<b>${nameStr}</b>)은 직원 · 현장인원 관리 권한이 부여되지 않았습니다.<br/>` : ''}
            최고관리자 또는 <b>현장인원 관리</b> 권한을 받은 계정으로 로그인해 주세요.
          </p>
          <a href="index.html#home" target="_top" style="display:inline-block;padding:10px 20px;border-radius:12px;background:#0d9488;color:#ffffff;font-size:13px;font-weight:800;text-decoration:none;">
            워크스페이스 홈으로 이동
          </a>
        </div>
      </div>
    `;
    const apply = () => {
      if (document.body) document.body.innerHTML = html;
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', apply);
    } else {
      apply();
    }
  }

  function enableReadOnlyMode(user) {
    document.documentElement.classList.add('sewon-readonly');

    const injectStyleAndBanner = () => {
      if (!document.getElementById('sewonReadOnlyStyle')) {
        const st = document.createElement('style');
        st.id = 'sewonReadOnlyStyle';
        st.textContent = `
          .sewon-readonly [data-edit-only] { display: none !important; }
          @media print { #sewonReadOnlyBar { display: none !important; } }
        `;
        document.head.appendChild(st);
      }
      if (document.body && !document.getElementById('sewonReadOnlyBar')) {
        const bar = document.createElement('div');
        bar.id = 'sewonReadOnlyBar';
        bar.setAttribute('role', 'status');
        bar.style.cssText = 'position:sticky;top:0;z-index:45;background:#fffbeb;border-bottom:1px solid #fcd34d;color:#92400e;padding:7px 14px;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;text-align:center;';
        const who = user ? `${user.name} (${user.empNo})` : '';
        bar.innerHTML = `<span style="background:#f59e0b;color:#fff;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:900;">👀 조회 전용</span><span>${who ? who + ' 계정은 ' : ''}이 화면의 열람·출력만 가능하며, 등록·수정·삭제 버튼은 숨겨집니다.</span>`;
        document.body.insertBefore(bar, document.body.firstChild);
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', injectStyleAndBanner);
    } else {
      injectStyleAndBanner();
    }
  }

  function requirePage(menuId) {
    const sess = getSession();
    if (!sess) {
      const target = 'index.html' + (menuId ? '#' + encodeURIComponent(menuId) : '');
      try {
        if (window.top && window.top !== window) {
          window.top.location.replace(target);
        } else {
          window.location.replace(target);
        }
      } catch (e) {
        window.location.replace(target);
      }
      return false;
    }
    if (!canView(menuId, sess.user)) {
      renderAccessDenied(menuId, sess.user);
      return false;
    }
    if (isEditableMenu(menuId) && !canEdit(menuId, sess.user)) {
      enableReadOnlyMode(sess.user);
    }
    return true;
  }

  async function postGas(url, payload) {
    const bodyObj = Object.assign({}, payload || {}, { token: getToken() });
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify(bodyObj)
    });
    return await res.json();
  }

  // ==================== 1단계: 공용 SWR 고속 캐시 (즉시 표시 + 백그라운드 최신화) ====================
  const SWR_PREFIX = 'sewon_swr_v1:';
  const SWR_PRIV_PREFIX = 'sewon_swr_priv_v1:';
  const DEFAULT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24시간 보관 (열자마자 즉시 표시 후 뒤에서 최신화)
  const MAX_SINGLE_BYTES = 600 * 1024;
  const swrGroupSeq = {};
  let swrPillTimer = null;

  function buildCacheKey(key, scoped) {
    const clean = String(key || '').trim();
    if (scoped) {
      const u = getUser();
      const eno = (u && u.empNo) ? String(u.empNo).trim().toUpperCase() : 'ANON';
      return `${SWR_PRIV_PREFIX}${eno}:${clean}`;
    }
    return `${SWR_PREFIX}${clean}`;
  }

  function formatAge(ts) {
    const diff = Math.max(0, Date.now() - Number(ts || 0));
    const sec = Math.floor(diff / 1000);
    if (sec < 30) return '방금';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}분 전`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}시간 전`;
    return `${Math.floor(hr / 24)}일 전`;
  }

  function evictOldestCacheEntries(countToDrop) {
    try {
      const entries = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || (k.indexOf(SWR_PREFIX) !== 0 && k.indexOf(SWR_PRIV_PREFIX) !== 0)) continue;
        let ts = 0;
        try {
          const parsed = JSON.parse(localStorage.getItem(k) || '{}');
          ts = Number(parsed.ts) || 0;
        } catch (e) {}
        entries.push({ k, ts });
      }
      entries.sort((a, b) => a.ts - b.ts);
      const dropN = Math.max(1, Math.min(entries.length, countToDrop || Math.ceil(entries.length * 0.35)));
      for (let i = 0; i < dropN; i++) {
        localStorage.removeItem(entries[i].k);
      }
    } catch (e) {}
  }

  function cacheGet(key, opts) {
    const o = opts || {};
    const maxAge = o.maxAgeMs != null ? o.maxAgeMs : DEFAULT_MAX_AGE_MS;
    try {
      const fullKey = buildCacheKey(key, !!o.scoped);
      const raw = localStorage.getItem(fullKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.ts !== 'number' || parsed.data === undefined) return null;
      const ageMs = Date.now() - parsed.ts;
      if (ageMs > maxAge) {
        localStorage.removeItem(fullKey);
        return null;
      }
      return { data: parsed.data, ts: parsed.ts, ageMs };
    } catch (e) {
      return null;
    }
  }

  function cacheSet(key, data, opts) {
    const o = opts || {};
    try {
      const fullKey = buildCacheKey(key, !!o.scoped);
      const payloadStr = JSON.stringify({ ts: Date.now(), data });
      if (payloadStr.length > MAX_SINGLE_BYTES) return false;
      try {
        localStorage.setItem(fullKey, payloadStr);
        return true;
      } catch (quotaErr) {
        evictOldestCacheEntries();
        try {
          localStorage.setItem(fullKey, payloadStr);
          return true;
        } catch (e2) {
          return false;
        }
      }
    } catch (e) {
      return false;
    }
  }

  function cacheInvalidate(prefixOrKey) {
    try {
      const target = String(prefixOrKey || '').trim();
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const isPub = k.indexOf(SWR_PREFIX) === 0;
        const isPriv = k.indexOf(SWR_PRIV_PREFIX) === 0;
        if (!isPub && !isPriv) continue;
        if (!target) {
          toRemove.push(k);
        } else if (isPub && k.slice(SWR_PREFIX.length).indexOf(target) === 0) {
          toRemove.push(k);
        } else if (isPriv) {
          const idx = k.indexOf(':', SWR_PRIV_PREFIX.length);
          const logical = idx !== -1 ? k.slice(idx + 1) : '';
          if (logical.indexOf(target) === 0) toRemove.push(k);
        }
      }
      toRemove.forEach(k => localStorage.removeItem(k));
    } catch (e) {}
  }

  function clearPrivateCache() {
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(SWR_PRIV_PREFIX) === 0) toRemove.push(k);
      }
      toRemove.forEach(k => localStorage.removeItem(k));
    } catch (e) {}
  }

  function showSwrPill(mode, text) {
    if (!document.body) return;
    if (!document.getElementById('sewonSwrPillStyle')) {
      const st = document.createElement('style');
      st.id = 'sewonSwrPillStyle';
      st.textContent = `
        @keyframes sewonSwrPulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }
        @media print { #sewonSwrPill { display: none !important; } }
      `;
      document.head.appendChild(st);
    }
    let pill = document.getElementById('sewonSwrPill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'sewonSwrPill';
      pill.className = 'no-print';
      pill.style.cssText = 'position:fixed;bottom:14px;left:14px;z-index:55;display:none;align-items:center;gap:7px;padding:6px 12px;border-radius:999px;font-size:11px;font-weight:800;box-shadow:0 6px 18px rgba(15,23,42,0.16);pointer-events:none;transition:opacity 0.2s ease;font-family:-apple-system,BlinkMacSystemFont,"Noto Sans KR","Malgun Gothic",sans-serif;';
      document.body.appendChild(pill);
    }
    clearTimeout(swrPillTimer);
    if (mode === 'hide') {
      pill.style.display = 'none';
      return;
    }
    if (mode === 'syncing') {
      pill.style.background = 'rgba(15, 23, 42, 0.9)';
      pill.style.color = '#f8fafc';
      pill.style.border = '1px solid rgba(94, 234, 212, 0.45)';
      pill.innerHTML = `<span style="width:7px;height:7px;border-radius:999px;background:#2dd4bf;display:inline-block;animation:sewonSwrPulse 1s infinite;"></span><span>${text}</span>`;
      pill.style.display = 'inline-flex';
    } else if (mode === 'done') {
      pill.style.background = '#0f766e';
      pill.style.color = '#ffffff';
      pill.style.border = '1px solid #5eead4';
      pill.innerHTML = `<span>✓</span><span>${text || '최신 데이터 반영 완료'}</span>`;
      pill.style.display = 'inline-flex';
      swrPillTimer = setTimeout(() => {
        if (pill) pill.style.display = 'none';
      }, 1400);
    }
  }

  /**
   * SWR(Stale-While-Revalidate) 공용 로더:
   * 1) 로컬 캐시가 있으면 0.1초 안에 onData(cached, { fromCache: true }) 즉시 호출
   * 2) 동시에 백그라운드에서 fetcher() 실행 -> 성공 시 캐시 갱신 후 onData(fresh, { fromCache: false }) 호출
   * 3) group 옵션으로 빠른 연속 전환 시 이전 늦은 응답 자동 무시
   */
  async function swr(key, fetcher, onData, opts) {
    const o = opts || {};
    const group = o.group || key;
    const seq = (swrGroupSeq[group] || 0) + 1;
    swrGroupSeq[group] = seq;

    const cached = o.skipCache ? null : cacheGet(key, o);
    const hasCache = !!(cached && (!o.validate || o.validate(cached.data)));

    if (typeof o.onStart === 'function') {
      try { o.onStart(hasCache, hasCache ? cached.ts : 0); } catch (e) {}
    }

    if (hasCache) {
      try {
        onData(cached.data, { fromCache: true, savedAt: cached.ts, ageLabel: formatAge(cached.ts) });
      } catch (e) {}
      if (o.showPill !== false) {
        showSwrPill('syncing', `⚡ 즉시 표시 (${formatAge(cached.ts)}) · 최신 동기화 중...`);
      }
    }

    try {
      const fresh = await fetcher();
      if (swrGroupSeq[group] !== seq) return { stale: true, data: fresh };
      const valid = o.validate ? !!o.validate(fresh) : !!(fresh && fresh.ok !== false);
      if (valid) {
        cacheSet(key, fresh, o);
        onData(fresh, { fromCache: false, savedAt: Date.now(), hadCache: hasCache });
        if (hasCache && o.showPill !== false) {
          showSwrPill('done', '최신 시트 데이터 반영 완료');
        }
      } else {
        if (hasCache && o.showPill !== false) showSwrPill('hide');
        if (typeof o.onInvalid === 'function') {
          o.onInvalid(fresh, hasCache);
        } else if (!hasCache) {
          onData(fresh, { fromCache: false, invalid: true });
        }
      }
      return { stale: false, data: fresh, valid };
    } catch (err) {
      if (swrGroupSeq[group] !== seq) return { stale: true, error: err };
      if (hasCache && o.showPill !== false) showSwrPill('hide');
      if (typeof o.onError === 'function') {
        o.onError(err, hasCache);
      }
      return { stale: false, error: err, hadCache: hasCache };
    }
  }

  window.SEWON_CACHE = {
    get: cacheGet,
    set: cacheSet,
    invalidate: cacheInvalidate,
    clearPrivate: clearPrivateCache,
    formatAge,
    showPill: showSwrPill,
    swr
  };

  window.SEWON_AUTH = {
    SESSION_KEY,
    ADMIN_ONLY_MENUS,
    EDITABLE_MENUS,
    getSession,
    saveSession,
    clearSession,
    getToken,
    getUser,
    isAdmin,
    isEditableMenu,
    canView,
    canEdit,
    canAccess,
    requirePage,
    postGas
  };
})();
