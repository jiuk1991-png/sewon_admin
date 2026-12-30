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
