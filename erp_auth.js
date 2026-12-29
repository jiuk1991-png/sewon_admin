/**
 * 세원테크 ERP 사무실 워크스페이스 공용 인증 세션 가드
 * - 브라우저를 닫을 때까지 유지 (sessionStorage 전용)
 * - 현장 작업일보 키오스크(production_qr_kiosk.html)는 미적용
 */
(function () {
  const SESSION_KEY = 'sewon_erp_session_v1';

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

  function canAccess(menuId, userOverride) {
    const u = userOverride || getUser();
    if (!u) return false;
    if (isAdmin(u)) return true;
    if (!menuId || menuId === 'home') return true;
    const list = Array.isArray(u.allowedMenus) ? u.allowedMenus : [];
    return list.indexOf('ALL') !== -1 || list.indexOf(menuId) !== -1;
  }

  function renderAccessDenied(menuId, user) {
    const nameStr = user ? `${user.name} (${user.empNo})` : '';
    const html = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f1f5f9;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Noto Sans KR','Malgun Gothic',sans-serif;">
        <div style="max-width:420px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;padding:28px;text-align:center;box-shadow:0 10px 30px rgba(15,23,42,0.08);">
          <div style="width:52px;height:52px;margin:0 auto 14px;border-radius:16px;background:#fef2f2;color:#dc2626;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;">🔒</div>
          <h2 style="margin:0 0 8px;font-size:18px;font-weight:900;color:#0f172a;">접근 권한이 없는 메뉴입니다</h2>
          <p style="margin:0 0 18px;font-size:13px;line-height:1.6;color:#64748b;font-weight:600;">
            ${nameStr ? `현재 로그인 계정(<b>${nameStr}</b>)에는 이 화면(${menuId})의 열람 권한이 부여되어 있지 않습니다.<br/>` : ''}
            필요한 경우 최고관리자에게 권한 추가를 요청해 주세요.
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
    if (!canAccess(menuId, sess.user)) {
      renderAccessDenied(menuId, sess.user);
      return false;
    }
    return true;
  }

  window.SEWON_AUTH = {
    SESSION_KEY,
    getSession,
    saveSession,
    clearSession,
    getToken,
    getUser,
    isAdmin,
    canAccess,
    requirePage
  };
})();
