const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');
const fs = require('fs');
const path = require('path');

const hostname = '0.0.0.0';
const port = parseInt(process.env.PORT || '3000', 10);

// Detect mode: default to PRODUCTION for high performance and stability
const hasBuild = fs.existsSync(path.resolve(__dirname, '.next/BUILD_ID'));
const isDev = process.env.NODE_ENV === 'development';
if (!isDev && !hasBuild) {
  console.warn('[Skyline Server] .next/BUILD_ID đang được cập nhật bởi next build. Đợi 3 giây để khởi động lại...');
  setTimeout(() => process.exit(1), 3000);
}

process.on('uncaughtException', (err) => {
  console.error('[Skyline Server] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Skyline Server] Unhandled Rejection at:', promise, 'reason:', reason);
});

// =========================================================================
// BỘ ĐỆM CHUNK DỰ PHÒNG (ZERO-DOWNTIME STATIC & CHUNK SERVING)
// 1. Lưu trữ đệ quy toàn bộ .next/static/* vào .next-chunk-cache/static/* (giữ 48h)
// 2. Phục vụ trực tiếp từ đĩa cứng cả file .next/static mới vừa sinh trong lúc build
//    lẫn file cũ trong .next-chunk-cache (vượt qua manifest tĩnh cũ trong RAM của NextNodeServer)
// =========================================================================
const STATIC_CACHE_ROOT = path.resolve(__dirname, '.next-chunk-cache', 'static');
const NEXT_STATIC_ROOT = path.resolve(__dirname, '.next', 'static');

const STATIC_MIME_MAP = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function copyDirectoryRecursiveSync(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    try {
      if (entry.isDirectory()) {
        copyDirectoryRecursiveSync(srcPath, destPath);
      } else if (entry.isFile()) {
        fs.copyFileSync(srcPath, destPath);
      }
    } catch (_) {}
  }
}

function pruneOldFilesRecursiveSync(dirPath, now, maxAgeMs) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    try {
      if (entry.isDirectory()) {
        pruneOldFilesRecursiveSync(fullPath, now, maxAgeMs);
      } else if (entry.isFile()) {
        const stat = fs.statSync(fullPath);
        if (now - stat.mtimeMs > maxAgeMs) {
          fs.unlinkSync(fullPath);
        }
      }
    } catch (_) {}
  }
}

function syncChunksWithArchive() {
  try {
    fs.mkdirSync(STATIC_CACHE_ROOT, { recursive: true });
    const now = Date.now();
    const maxAgeMs = 48 * 60 * 60 * 1000; // Giữ chunk dự phòng trong 48 giờ

    copyDirectoryRecursiveSync(NEXT_STATIC_ROOT, STATIC_CACHE_ROOT);
    pruneOldFilesRecursiveSync(STATIC_CACHE_ROOT, now, maxAgeMs);
  } catch (err) {
    console.warn('[Skyline Server] Cảnh báo đồng bộ chunk cache:', err.message);
  }
}

function tryServeStaticAssetDirect(req, res, pathname) {
  if (!pathname.startsWith('/_next/static/')) return false;
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;

  let decodedSubPath = '';
  try {
    decodedSubPath = decodeURIComponent(pathname.slice('/_next/static/'.length));
  } catch (_) {
    return false;
  }
  if (!decodedSubPath || decodedSubPath.includes('\0')) return false;

  const liveCandidate = path.resolve(NEXT_STATIC_ROOT, decodedSubPath);
  const archiveCandidate = path.resolve(STATIC_CACHE_ROOT, decodedSubPath);

  // Chặn tuyệt đối path traversal ra ngoài thư mục tĩnh
  const isSafeLive =
    liveCandidate.startsWith(NEXT_STATIC_ROOT + path.sep) && fs.existsSync(liveCandidate);
  const isSafeArchive =
    archiveCandidate.startsWith(STATIC_CACHE_ROOT + path.sep) && fs.existsSync(archiveCandidate);

  const chosenPath = isSafeLive ? liveCandidate : isSafeArchive ? archiveCandidate : null;
  if (!chosenPath) {
    // Đảm bảo nếu chunk đang được ghi dở trong lúc build thì trình duyệt/Cloudflare tuyệt đối không cache lỗi 404
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
    return false;
  }

  try {
    const stat = fs.statSync(chosenPath);
    if (!stat.isFile()) return false;

    const ext = path.extname(chosenPath).toLowerCase();
    const contentType = STATIC_MIME_MAP[ext] || 'application/octet-stream';
    const cacheHeader = isSafeLive
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=3600';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control': cacheHeader,
      'X-Content-Type-Options': 'nosniff',
    });

    if (req.method === 'HEAD') {
      res.end();
    } else {
      fs.createReadStream(chosenPath).pipe(res);
    }
    return true;
  } catch (_) {
    return false;
  }
}

syncChunksWithArchive();

console.log(`[Skyline Server] Starting in ${isDev ? 'DEVELOPMENT' : 'PRODUCTION'} mode on ${hostname}:${port}...`);

const app = next({ dev: isDev, hostname, port, dir: path.resolve(__dirname) });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  syncChunksWithArchive();

  createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true);
      const pathname = parsedUrl.pathname || '/';

      // Phục vụ trực tiếp /_next/static/* từ đĩa cứng (.next/static hiện tại hoặc .next-chunk-cache)
      // Giúp loại bỏ 100% lỗi ChunkLoadError cả khi đang chạy next build ngầm hoặc tab trình duyệt cũ
      if (tryServeStaticAssetDirect(req, res, pathname)) {
        return;
      }

      // Chống cache HTML & RSC payload trên Trình duyệt / Cloudflare / Proxy cho mọi trang động
      const isImmutableStatic =
        pathname.startsWith('/_next/static/') ||
        pathname.startsWith('/images/') ||
        pathname.startsWith('/icons/') ||
        pathname.startsWith('/uploads/') ||
        pathname.startsWith('/fonts/');

      if (!isImmutableStatic) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.setHeader('CDN-Cache-Control', 'no-store');
        res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
        res.setHeader('Surrogate-Control', 'no-store');
      }

      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error handling', req.url, err);
      res.statusCode = 500;
      res.end('Internal Server Error');
    }
  })
  .once('error', (err) => {
    console.error('Server error:', err);
    process.exit(1);
  })
  .listen({ port, host: '::', ipv6Only: false, exclusive: true }, () => {
    console.log(`[Skyline Server] Running 24/7 (dual-stack exclusive) at http://localhost:${port} and http://192.168.10.239:${port}`);
    
    // =========================================================================
    // TỰ ĐỘNG TÁI KHỞI ĐỘNG KHI CÓ BẢN BUILD MỚI (CHỐNG VỠ GIAO DIỆN / MẤT CSS)
    // =========================================================================
    const buildIdFile = path.join(__dirname, '.next', 'BUILD_ID');
    const prerenderManifestFile = path.join(__dirname, '.next', 'prerender-manifest.json');
    let currentBuildId = fs.existsSync(buildIdFile) ? fs.readFileSync(buildIdFile, 'utf8').trim() : null;
    let isRestarting = false;
    setInterval(() => {
      try {
        if (fs.existsSync(buildIdFile) && fs.existsSync(prerenderManifestFile)) {
          const newBuildId = fs.readFileSync(buildIdFile, 'utf8').trim();
          if (newBuildId && newBuildId !== currentBuildId && !isRestarting) {
            isRestarting = true;
            console.log(`[Skyline Server] Phát hiện bản build mới (${newBuildId} != ${currentBuildId}).`);
            console.log('[Skyline Server] Đợi 1.5s cho tiến trình build hoàn tất ghi file rồi tự động nạp lại...');
            
            setTimeout(() => {
              syncChunksWithArchive();
              if (process.env.pm_id !== undefined) {
                process.exit(0);
              } else {
                const { spawn } = require('child_process');
                const child = spawn(process.argv[0], process.argv.slice(1), {
                  detached: true,
                  stdio: 'ignore',
                  cwd: __dirname
                });
                child.unref();
                process.exit(0);
              }
            }, 1500);
          }
        }
      } catch (watchErr) {
        console.error('[Skyline Server] Lỗi kiểm tra cập nhật BUILD_ID:', watchErr);
      }
    }, 2000);
    
    // =========================================================================
    // BỘ LẬP LỊCH TỰ ĐỘNG BÁO CÁO TUẦN / THÁNG BAN KT&ĐBCL (GIỜ VIỆT NAM GMT+7)
    // - Thứ Tư 14:00: Nhắc thành viên Ban KT&ĐBCL nộp Báo cáo Tuần
    // - Thứ Sáu 16:00: Tự động gửi Báo cáo Tuần cho Giám đốc Ban (Phạm Nguyên Thông)
    // - Ngày cuối tháng 17:00: Tự động gửi Báo cáo Tháng cho Giám đốc Ban (Phạm Nguyên Thông)
    // =========================================================================
    const qaCronFiredKeys = new Set();
    const triggerInternalCron = (cronPath) => {
      const http = require('http');
      const headers = {};
      if (process.env.CRON_SECRET) {
        headers['Authorization'] = `Bearer ${process.env.CRON_SECRET}`;
      }
      const reqCron = http.request(
        { hostname: '127.0.0.1', port, path: cronPath, method: 'GET', headers, timeout: 60000 },
        (resCron) => {
          let body = '';
          resCron.on('data', (chunk) => { body += chunk; });
          resCron.on('end', () => {
            console.log(`[KT&ĐBCL Auto-Scheduler] ${cronPath} -> HTTP ${resCron.statusCode}: ${body.slice(0, 220)}`);
          });
        }
      );
      reqCron.on('error', (err) => {
        console.error(`[KT&ĐBCL Auto-Scheduler] Lỗi gọi ${cronPath}:`, err.message);
      });
      reqCron.end();
    };

    setInterval(() => {
      try {
        const now = new Date();
        // Quy đổi sang giờ Việt Nam (UTC+7)
        const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
        const vnYear = vn.getUTCFullYear();
        const vnMonth = vn.getUTCMonth() + 1;
        const vnDay = vn.getUTCDate();
        const vnDow = vn.getUTCDay(); // 0=CN, 3=Thứ 4, 5=Thứ 6
        const vnHour = vn.getUTCHours();
        const lastDayOfMonth = new Date(Date.UTC(vnYear, vnMonth, 0)).getUTCDate();
        const dateKey = `${vnYear}-${String(vnMonth).padStart(2, '0')}-${String(vnDay).padStart(2, '0')}`;

        // 1. Nhắc nộp báo cáo tuần vào Thứ Tư 14:00 - 14:59
        if (vnDow === 3 && vnHour === 14) {
          const k = `WED_${dateKey}`;
          if (!qaCronFiredKeys.has(k)) {
            qaCronFiredKeys.add(k);
            triggerInternalCron('/api/cron/ktdbcl-weekly-report?mode=wednesday_reminder');
          }
        }

        // 2. Gửi Báo cáo Tuần cho Giám đốc Ban vào Thứ Sáu 16:00 - 16:59
        if (vnDow === 5 && vnHour === 16) {
          const k = `DIR_WEEKLY_${dateKey}`;
          if (!qaCronFiredKeys.has(k)) {
            qaCronFiredKeys.add(k);
            triggerInternalCron('/api/cron/ktdbcl-weekly-report?mode=director_weekly');
          }
        }

        // 3. Gửi Báo cáo Tháng cho Giám đốc Ban vào ngày cuối tháng 17:00 - 17:59
        if (vnDay === lastDayOfMonth && vnHour === 17) {
          const k = `DIR_MONTHLY_${vnYear}-${String(vnMonth).padStart(2, '0')}`;
          if (!qaCronFiredKeys.has(k)) {
            qaCronFiredKeys.add(k);
            triggerInternalCron('/api/cron/ktdbcl-weekly-report?mode=director_monthly');
          }
        }
      } catch (cronErr) {
        console.error('[KT&ĐBCL Auto-Scheduler] Lỗi kiểm tra lịch:', cronErr);
      }
    }, 10 * 60 * 1000); // Kiểm tra mỗi 10 phút

    // =========================================================================
    // GIÁM SÁT HỆ THỐNG SAO LƯU DỮ LIỆU ĐỊNH KỲ (PASSIVE WATCHDOG)
    // =========================================================================
    const lockFilePath = path.join(__dirname, 'data-backups', '.last_backup_date');
    let lastLoggedFridayDate = '';

    setInterval(() => {
      try {
        const now = new Date();
        const dayOfWeek = now.getDay(); // 5 = Thứ Sáu (Friday)
        const hour = now.getHours();     // 23 = 23h00

        if (dayOfWeek === 5 && hour === 23) {
          const todayStr = now.toISOString().split('T')[0];
          if (lastLoggedFridayDate !== todayStr) {
            lastLoggedFridayDate = todayStr;
            let hasBackupToday = false;
            if (fs.existsSync(lockFilePath)) {
              const lastDate = fs.readFileSync(lockFilePath, 'utf8').trim();
              if (lastDate === todayStr) hasBackupToday = true;
            }
            console.log(`[Backup Watchdog] Thứ 6 lúc 23h (${now.toLocaleString('vi-VN')}) - Master Scheduler: WINDOWS_SCHEDULER. Trạng thái sao lưu hôm nay: ${hasBackupToday ? 'ĐÃ HOÀN TẤT' : 'ĐANG CHỜ / ĐANG CHẠY'}`);
          }
        }
      } catch (scheduleErr) {
        console.error('[Backup Watchdog] Lỗi bộ giám sát sao lưu:', scheduleErr);
      }
    }, 60 * 1000);
  });
}).catch((err) => {
  console.error('App prepare error:', err);
  process.exit(1);
});
