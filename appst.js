/* =========================================================
   1. حقن تنسيقات نافذة الرفع (CSS) تلقائياً
   ========================================================= */
(function injectUploadStyles() {
    if (document.getElementById('upload-ui-styles')) return;
    const style = document.createElement('style');
    style.id = 'upload-ui-styles';
    style.textContent = `
        .upload-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px); display: none; align-items: center; justify-content: center; z-index: 99999; }
        .upload-overlay.is-active { display: flex; }
        .upload-overlay-card { background: #fff; border-radius: 16px; padding: 24px 28px; min-width: 300px; max-width: 90vw; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,0.35); animation: upload-pop 0.2s ease-out; }
        @keyframes upload-pop { from { transform: scale(0.92); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        .upload-overlay-spinner { width: 46px; height: 46px; margin: 0 auto 14px; border: 4px solid #e5e7eb; border-top-color: #3b82f6; border-radius: 50%; animation: upload-spin 0.8s linear infinite; }
        @keyframes upload-spin { to { transform: rotate(360deg); } }
        .upload-overlay-title { font-size: 15px; font-weight: 600; color: #111827; margin: 0 0 12px; }
        .upload-overlay-bar { height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden; margin-bottom: 8px; }
        .upload-overlay-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #3b82f6, #8b5cf6); border-radius: 4px; transition: width 0.25s ease; }
        .upload-overlay-pct { font-size: 13px; font-weight: 700; color: #3b82f6; margin: 0; font-variant-numeric: tabular-nums; }
        body.upload-in-progress { overflow: hidden; }
    `;
    document.head.appendChild(style);
})();

/* =========================================================
   2. إنشاء زر ونافذة المحادثات وتفعيلهما
   ========================================================= */
function initFloatingChat() {
    if (!document.getElementById('openChatBtn')) {
        const chatHTML = `
            <button type="button" class="floating-chat-btn" id="openChatBtn" title="افتح المحادثات" aria-label="افتح المحادثات">
                💬 <span>المحادثات</span>
            </button>
            <div class="chat-modal-overlay" id="chatModalOverlay" role="dialog" aria-modal="true" hidden>
                <div class="chat-modal-box">
                    <button type="button" class="close-chat-modal" id="closeChatBtn" title="إغلاق" aria-label="إغلاق المحادثة">✕</button>
                    <iframe class="chat-iframe" id="chatIframe" title="نافذة المحادثات" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer" loading="lazy"></iframe>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', chatHTML);
    }

    const openBtn = document.getElementById("openChatBtn"),
          closeBtn = document.getElementById("closeChatBtn"),
          overlay = document.getElementById("chatModalOverlay"),
          iframe = document.getElementById("chatIframe"),
          chatUrl = "chat.html";

    function toggleChat(forceClose = false) {
        if (!forceClose && !overlay.classList.contains("open")) {
            overlay.hidden = false;
            overlay.classList.add("open");
            if (iframe.getAttribute("src") !== chatUrl) iframe.setAttribute("src", chatUrl);
        } else {
            overlay.classList.remove("open");
            overlay.hidden = true;
            iframe.removeAttribute("src");
        }
    }

    if (openBtn && closeBtn && overlay && iframe) {
        openBtn.addEventListener("click", () => toggleChat());
        closeBtn.addEventListener("click", () => toggleChat(true));
        overlay.addEventListener("click", (e) => { if (e.target === overlay) toggleChat(true); });
        document.addEventListener("keydown", (e) => { if (e.key === "Escape" && overlay.classList.contains("open")) toggleChat(true); });
    }
}

/* =========================================================
   3. واجهة الرفع (UploadUI) وأدوات النشر
   ========================================================= */
window.UploadUI = {
    _overlay: null,
    _title: null,
    _fill: null,
    _pct: null,
    _safetyTimer: null,
    _ensure() {
        if (this._overlay) return;
        let ov = document.getElementById('uploadOverlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'uploadOverlay';
            ov.className = 'upload-overlay';
            ov.innerHTML = `
                <div class="upload-overlay-card">
                    <div class="upload-overlay-spinner"></div>
                    <p class="upload-overlay-title" id="uploadOverlayTitle">جاري الرفع...</p>
                    <div class="upload-overlay-bar">
                        <div class="upload-overlay-fill" id="uploadOverlayFill"></div>
                    </div>
                    <p class="upload-overlay-pct" id="uploadOverlayPct">0%</p>
                </div>`;
            document.body.appendChild(ov);
        }
        this._overlay = ov;
        this._title = ov.querySelector('#uploadOverlayTitle');
        this._fill = ov.querySelector('#uploadOverlayFill');
        this._pct = ov.querySelector('#uploadOverlayPct');
    },
    start(message) {
        this._ensure();
        this._title.textContent = message || 'جاري الرفع...';
        this._fill.style.width = '0%';
        this._pct.textContent = '0%';
        this._overlay.classList.add('is-active');
        document.body.classList.add('upload-in-progress');
        clearTimeout(this._safetyTimer);
        this._safetyTimer = setTimeout(() => {
            console.warn('UploadUI: auto-closed after 15 min');
            this.end();
        }, 15 * 60 * 1000);
    },
    update(percent, message) {
        this._ensure();
        const p = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
        this._fill.style.width = p + '%';
        this._pct.textContent = p + '%';
        if (message) this._title.textContent = message;
    },
    end() {
        clearTimeout(this._safetyTimer);
        if (this._overlay) this._overlay.classList.remove('is-active');
        document.body.classList.remove('upload-in-progress');
    }
};

window.uploadWithProgress = async function(file, opts) {
    const {
        kind = 'video',
        timeout = 600000,
        startMessage = kind === 'video' ? 'جاري رفع الفيديو...' : 'جاري رفع الصورة...',
        uploader = null,
        onProgress = null
    } = opts || {};

    if (!uploader) throw new Error('uploader function is required');

    UploadUI.start(startMessage);
    let gotRealProgress = false;
    const sim = setInterval(() => {
        if (gotRealProgress) return;
        const cur = parseInt(UploadUI._pct?.textContent || '0', 10) || 0;
        if (cur < 90) UploadUI.update(cur + Math.random() * 1.5);
    }, 600);

    const onP = (p) => {
        gotRealProgress = true;
        UploadUI.update(p);
        if (typeof onProgress === 'function') onProgress(p);
    };

    try {
        const result = await Promise.race([
            uploader(file, onP),
            new Promise((_, rej) => setTimeout(() => rej(new Error(kind === 'video' ? 'VIDEO_UPLOAD_TIMEOUT' : 'IMAGE_UPLOAD_TIMEOUT')), timeout))
        ]);
        UploadUI.update(100);
        await new Promise(r => setTimeout(r, 400));
        return result;
    } finally {
        clearInterval(sim);
        UploadUI.end();
    }
};

window.findPostButton = function(exactText, modalSelector) {
    if (modalSelector) {
        const b = document.querySelector(modalSelector);
        if (b) return b;
    }
    const buttons = Array.from(document.querySelectorAll('.post-btn'));
    const norm = (exactText || '').trim();
    for (const b of buttons) {
        if ((b.textContent || '').trim() === norm) return b;
    }
    return buttons[0] || null;
};

window.setPostButtonLoading = function(button, loading, textWhenLoading) {
    if (!button) return;
    if (loading) {
        if (!button._originalHTML) button._originalHTML = button.innerHTML;
        button.disabled = true;
        button.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${textWhenLoading || 'جاري النشر...'}`;
    } else {
        button.disabled = false;
        button.innerHTML = button._originalHTML || button.textContent || 'نشر';
        button._originalHTML = null;
    }
};

window.clearPostForm = function(manager, context) {
    const cfg = context === 'public' ? {
        contentId: 'publicPostContent',
        videoInputId: 'publicVideoFileInput',
        imageInputId: 'publicPostImageInput',
        previewIds: ['publicVideoPreview', 'publicVideoContainer', 'publicImagePreview', 'publicImagePreviewContainer'],
        resetProps: ['publicPostImage', 'publicVideoFile', 'publicVideoLink'],
        removeMethods: ['removePublicPostImage', 'removePublicVideoFile', 'removePublicVideoLink', 'removePublicVideoPreview']
    } : {
        contentId: 'postContent',
        videoInputId: 'videoFileInput',
        imageInputId: 'postImageUpload',
        previewIds: ['videoPreview', 'videoContainer', 'postImagePreview', 'imagePreviewContainer'],
        resetProps: ['currentPostImage', 'videoLink'],
        removeMethods: ['removePostImage', 'removeVideoLink', 'removePostVideoPreview', 'removeVideoFile', 'removePublicVideoPreview']
    };

    const contentEl = document.getElementById(cfg.contentId);
    if (contentEl) {
        contentEl.value = '';
        contentEl.style.height = '';
    }
    if (manager && manager.postContent && context !== 'public') {
        manager.postContent.value = '';
        manager.postContent.style.height = '';
    }

    const vi = document.getElementById(cfg.videoInputId);
    if (vi) vi.value = '';
    const ii = document.getElementById(cfg.imageInputId);
    if (ii) ii.value = '';

    for (const m of cfg.removeMethods) {
        try {
            if (manager && typeof manager[m] === 'function') manager[m]();
            else if (typeof window[m] === 'function') window[m]();
        } catch (e) { console.warn(`remove ${m}:`, e); }
    }

    for (const p of cfg.resetProps) {
        if (manager) manager[p] = null;
    }

    for (const id of cfg.previewIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.tagName === 'IMG') {
            el.src = '';
            el.style.display = 'none';
        } else if (el.tagName === 'VIDEO') {
            try { el.pause(); } catch {}
            if (el.src && el.src.startsWith('blob:')) URL.revokeObjectURL(el.src);
            el.removeAttribute('src');
            el.load?.();
            el.style.display = 'none';
        } else {
            const inner = el.querySelector('video');
            if (inner) {
                try { inner.pause(); } catch {}
                if (inner.src && inner.src.startsWith('blob:')) URL.revokeObjectURL(inner.src);
            }
            el.innerHTML = '';
            el.style.display = 'none';
        }
    }

    const ogContainerIds = context === 'public'
        ? ['publicOgPreviewContainer', 'publicLinkPreview']
        : ['mainOgPreviewContainer', 'personalLinkPreview'];

    ogContainerIds.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerHTML = '';
        el.style.display = 'none';
        delete el.dataset.ogUrl;
        delete el.dataset.ogState;
    });

    if (window.activeLinkPreviewData) {
        if (context === 'public') window.activeLinkPreviewData.publicPostContent = null;
        else window.activeLinkPreviewData.postContent = null;
    }

    if (contentEl) {
        delete contentEl.dataset.linkPreview;
        if (typeof contentEl._resetLinkPreview === 'function') contentEl._resetLinkPreview();
    }
};

/* =========================================================
   4. معاينة الروابط (Link Preview)
   ========================================================= */
window.activeLinkPreviewData = { postContent: null, publicPostContent: null };

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 6000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

function setupLinkPreview(textareaId, previewBoxId) {
    const textarea = document.getElementById(textareaId);
    if (!textarea) return;

    let previewBox = document.getElementById(previewBoxId);
    if (!previewBox) {
        previewBox = document.createElement('div');
        previewBox.id = previewBoxId;
        previewBox.style.cssText = 'display: none; border: 1px solid #d0d7de; border-radius: 10px; overflow: hidden; margin: 10px 0; background: #fff; direction: rtl; text-align: right; box-shadow: 0 2px 6px rgba(0,0,0,0.06);';
        textarea.parentNode.insertBefore(previewBox, textarea.nextSibling);
    }

    let lastUrl = '';
    let typingTimer;

    textarea.addEventListener('input', function () {
        clearTimeout(typingTimer);
        const urlMatch = this.value.match(/(https?:\/\/[^\s]+)/g);
        if (!urlMatch) {
            previewBox.style.display = 'none';
            previewBox.innerHTML = '';
            lastUrl = '';
            window.activeLinkPreviewData[textareaId] = null;
            return;
        }

        const currentUrl = urlMatch[0];
        if (currentUrl === lastUrl) return;

        typingTimer = setTimeout(async () => {
            lastUrl = currentUrl;
            let hostname = currentUrl;
            try { hostname = new URL(currentUrl).hostname; } catch {}

            let meta = { url: currentUrl, title: hostname, description: currentUrl, image: '' };
            window.activeLinkPreviewData[textareaId] = meta;

            previewBox.style.display = 'block';
            previewBox.innerHTML = '<div style="padding: 12px; color: #555; font-size: 13px;">⏳ جاري تحميل معاينة الرابط...</div>';

            try {
                const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(currentUrl)}`;
                const res = await fetchWithTimeout(apiUrl, {}, 6000);
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const json = await res.json();
                if (json.status === 'success' && json.data) {
                    meta.title = json.data.title || meta.title;
                    meta.description = json.data.description || meta.description;
                    if (json.data.image && json.data.image.url) {
                        meta.image = json.data.image.url.replace(/^http:\/\//i, 'https://');
                    }
                    window.activeLinkPreviewData[textareaId] = meta;
                }
            } catch (e) {
                console.warn('فشل Microlink، استخدام البطاقة الاحتياطية:', e);
            }

            const imgHtml = meta.image
                ? `<img src="${escapeHtml(meta.image)}" alt="معاينة" loading="lazy" onerror="this.style.display='none'" style="width: 100%; max-height: 240px; object-fit: cover; display: block;" />`
                : '';

            previewBox.innerHTML = `
                <div style="position: relative;">
                    <button type="button" data-close style="position: absolute; top: 8px; left: 8px; background: rgba(0,0,0,0.65); color: #fff; border: none; border-radius: 50%; width: 26px; height: 26px; cursor: pointer; z-index: 2;">✕</button>
                    ${imgHtml}
                    <div style="padding: 10px 12px;">
                        <div style="font-size: 11px; color: #666; margin-bottom: 3px;">${escapeHtml(hostname)}</div>
                        <div style="font-weight: bold; font-size: 15px; color: #111; margin-bottom: 4px;">${escapeHtml(meta.title)}</div>
                        <div style="font-size: 13px; color: #555; line-height: 1.4;">${escapeHtml(meta.description)}</div>
                    </div>
                </div>
            `;

            const closeBtn = previewBox.querySelector('button[data-close]');
            if (closeBtn) {
                closeBtn.addEventListener('click', () => {
                    window.activeLinkPreviewData[textareaId] = null;
                    previewBox.style.display = 'none';
                    previewBox.innerHTML = '';
                    lastUrl = '';
                });
            }
        }, 600);
    });
}

/* =========================================================
   5. زر الرجوع من صفحة الصديق
   ========================================================= */
function updateBackButtonVisibility() {
    const viewedUid = new URLSearchParams(window.location.search).get("uid");
    const backBtn = document.getElementById("backFromFriendBtn");
    if (!backBtn) return;

    const currentUid = window.authSystem?.currentUser?.uid
        || (typeof firebase !== "undefined" && typeof firebase.auth === "function" ? firebase.auth().currentUser?.uid : null)
        || null;

    if (viewedUid && viewedUid !== currentUid) {
        backBtn.style.setProperty("display", "inline-flex", "important");
    } else {
        backBtn.style.setProperty("display", "none", "important");
    }
}

window.goBackFromFriend = function() {
    if (window.history.length > 1) window.history.back();
    else window.location.href = "index.html";
};

(function hookHistory() {
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;
    history.pushState = function (...args) {
        originalPushState.apply(this, args);
        updateBackButtonVisibility();
    };
    history.replaceState = function (...args) {
        originalReplaceState.apply(this, args);
        updateBackButtonVisibility();
    };
})();

window.addEventListener("popstate", updateBackButtonVisibility);

/* =========================================================
   6. تشغيل التهيئة عند جاهزية الصفحة
   ========================================================= */
function initAllUIHelpers() {
    initFloatingChat();
    setupLinkPreview('postContent', 'personalLinkPreview');
    setupLinkPreview('publicPostContent', 'publicLinkPreview');
    updateBackButtonVisibility();

    if (typeof firebase !== "undefined" && typeof firebase.auth === "function") {
        firebase.auth().onAuthStateChanged(() => updateBackButtonVisibility());
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllUIHelpers);
} else {
    initAllUIHelpers();
}
