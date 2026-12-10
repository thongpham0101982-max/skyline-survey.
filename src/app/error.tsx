'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCcw, LogOut, ChevronDown, ChevronUp } from 'lucide-react';

export default function Error({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);

  const isChunkError =
    error?.name === 'ChunkLoadError' ||
    error?.message?.includes('ChunkLoadError') ||
    error?.message?.includes('Failed to load chunk') ||
    error?.message?.includes('Loading chunk') ||
    error?.message?.includes('module factory is not available') ||
    error?.message?.includes('stale browser cache') ||
    error?.message?.includes('instantiated because it was required') ||
    error?.message?.includes('Failed to fetch dynamically imported module');

  const waitUntilServerReady = async (maxWaitMs = 6000) => {
    const start = Date.now();
    while (Date.now() - start < maxWaitMs) {
      try {
        const res = await fetch('/api/auth/csrf', {
          method: 'GET',
          cache: 'no-store',
        });
        if (res.ok || res.status === 401 || res.status === 403) {
          return true;
        }
      } catch (_) {
        // Máy chủ đang khởi động lại trong 1-2 giây, tiếp tục chờ ngắn
      }
      await new Promise((r) => setTimeout(r, 600));
    }
    return false;
  };

  const performHardReload = async () => {
    try {
      if (typeof window !== 'undefined') {
        await waitUntilServerReady(6500);
        if ('serviceWorker' in navigator) {
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(
            registrations.map((reg) => {
              reg.active?.postMessage({ type: 'CLEAR_ALL_CACHES' });
              return reg.update().catch(() => {});
            })
          );
        }
        if ('caches' in window) {
          const names = await caches.keys();
          await Promise.all(names.map((n) => caches.delete(n)));
        }
        const url = new URL(window.location.href);
        url.searchParams.set('_v', Date.now().toString());
        window.location.replace(url.toString());
        return;
      }
    } catch (_) {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    }
  };

  useEffect(() => {
    console.error('Lỗi ứng dụng toàn cục (Root Error Boundary):', error);

    // Tự động tải lại trang kèm kiểm tra máy chủ sẵn sàng nếu gặp lỗi ChunkLoadError khi cập nhật build mới
    if (isChunkError && typeof window !== 'undefined') {
      const retryCountRaw = sessionStorage.getItem('chunk_reload_count') || '0';
      const lastChunkReload = parseInt(sessionStorage.getItem('last_chunk_reload') || '0', 10);
      const now = Date.now();
      const retryCount = now - lastChunkReload > 45000 ? 0 : parseInt(retryCountRaw, 10);
      const backoffSchedule = [400, 1500, 3000, 5000, 7500];

      if (retryCount < backoffSchedule.length) {
        sessionStorage.setItem('chunk_reload_count', String(retryCount + 1));
        sessionStorage.setItem('last_chunk_reload', String(now));
        const delayMs = backoffSchedule[retryCount];
        const timer = setTimeout(() => {
          void performHardReload();
        }, delayMs);
        return () => clearTimeout(timer);
      }
    }
  }, [error, isChunkError]);

  const handleClearCacheAndRelogin = async () => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.clear();
        sessionStorage.clear();
        if ('caches' in window) {
          const names = await caches.keys();
          await Promise.all(names.map((n) => caches.delete(n)));
        }
        document.cookie.split(';').forEach((c) => {
          document.cookie = c
            .replace(/^ +/, '')
            .replace(/=.*/, '=;expires=' + new Date().toUTCString() + ';path=/');
        });
      }
    } catch (e) {
      console.error(e);
    }
    window.location.href = '/login';
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="flex flex-col items-center justify-center p-8 sm:p-10 bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] shadow-sm max-w-xl w-full text-center">
        <div
          className={`p-3.5 rounded-2xl mb-4 border ${
            isChunkError
              ? 'bg-amber-50 text-[#D97706] border-amber-200'
              : 'bg-rose-50 text-[#E11D48] border-rose-200'
          }`}
        >
          <AlertTriangle className="w-8 h-8" />
        </div>

        <h2 className="text-lg font-bold text-[#003B3A] mb-2">
          {isChunkError ? 'Hệ thống vừa cập nhật phiên bản mới' : 'Đã xảy ra lỗi tải dữ liệu'}
        </h2>

        <p className="text-slate-600 text-xs sm:text-sm mb-5 max-w-md leading-relaxed">
          {isChunkError
            ? 'Hệ thống đang tự động kết nối và nạp tệp giao diện mới nhất. Bạn cũng có thể bấm "Tải lại ngay" bên dưới.'
            : 'Một phần của trang vừa gặp sự cố tạm thời. Vui lòng thử tải lại trang để tiếp tục làm việc.'}
        </p>

        <div className="w-full mb-5">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="flex items-center justify-between w-full px-3.5 py-2 bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            <span>Chi tiết lỗi kỹ thuật {error?.digest ? `(Mã: ${error.digest})` : ''}</span>
            {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showDetails && (
            <div className="mt-2 p-3 bg-slate-950 text-emerald-400 rounded-xl text-left font-mono text-[11px] overflow-x-auto max-h-40 border border-slate-800">
              <p className="font-bold text-rose-400">
                {error?.name || 'Error'}: {error?.message || 'Không có mô tả chi tiết'}
              </p>
              {error?.digest && <p className="text-amber-400 mt-1">Digest: {error.digest}</p>}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full">
          <button
            onClick={() => {
              sessionStorage.removeItem('chunk_reload_count');
              void performHardReload();
            }}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold rounded-xl transition shadow-xs w-full sm:w-auto cursor-pointer"
          >
            <RefreshCcw className="w-4 h-4" />
            Tải lại ngay
          </button>

          <button
            onClick={handleClearCacheAndRelogin}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-[#F0FDFA] hover:bg-teal-100/80 text-[#00736E] border border-teal-200 text-xs font-semibold rounded-xl transition w-full sm:w-auto cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Xóa bộ nhớ đệm & Đăng nhập lại
          </button>
        </div>
      </div>
    </div>
  );
}
