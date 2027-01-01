// ==================== Firebase Config ====================
const firebaseConfig = {
    apiKey: "AIzaSyBpYsm2OBNGSP7KfLBVP1AA-2eb4wItpH0",
    authDomain: "leb-book.firebaseapp.com",
    databaseURL: "https://leb-book-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "leb-book",
    storageBucket: "leb-book.appspot.com",
    messagingSenderId: "401280361228",
    appId: "1:401280361228:web:f9807d5f063fe9533e9f29",
    measurementId: "G-HVTK327NFC"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

const db = firebase.firestore();
const auth = firebase.auth();
const rtdb = firebase.database();

// ==================== Global State ====================
let currentUser = null;
let currentChatId = null;
let currentFriendId = null;
let messagesUnsub = null;
let statusRef = null;

let pendingImageBase64 = null;
let pendingAudioBase64 = null;
let mediaRecorder = null;
let audioChunks = [];
let recordingTimer = null;
let recordingSeconds = 0;
let messageToForward = null;

// ==================== Helpers ====================
function showToast(message, type = "") {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.className = "toast show " + type;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.className = "toast " + type;
    }, 2500);
}

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getAvatar(name) {
    const letter = (name || "م").charAt(0).toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">
        <rect width="80" height="80" fill="#1877f2"/>
        <text x="50%" y="54%" font-size="34" fill="white" text-anchor="middle"
              dominant-baseline="middle" font-family="Arial">${letter}</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function openLightbox(src) {
    const img = document.getElementById("lightboxImg");
    const box = document.getElementById("lightbox");
    if (!img || !box) return;
    img.src = src;
    box.style.display = "flex";
}

// ==================== Content Formatting ====================
function formatContent(text) {
    if (!text) return "";
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = String(text).split(urlRegex);

    return parts
        .map((part) => {
            if (/^https?:\/\/[^\s]+$/.test(part)) {
                const url = part;

                // YouTube (watch, shorts, embed, youtu.be)
                const ytMatch = url.match(
                    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
                );
                if (ytMatch && ytMatch[1]) {
                    return `<div class="msg-video-wrap" onclick="event.stopPropagation()">
                                <iframe class="msg-video-frame" src="https://www.youtube.com/embed/${ytMatch[1]}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
                            </div>
                            <a href="${escapeHtml(url)}" class="msg-video-link" target="_blank" rel="noopener" onclick="event.stopPropagation()">${escapeHtml(url)}</a>`;
                }

                // Vimeo
                const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
                if (vimeoMatch && vimeoMatch[1]) {
                    return `<div class="msg-video-wrap" onclick="event.stopPropagation()">
                                <iframe class="msg-video-frame" src="https://player.vimeo.com/video/${vimeoMatch[1]}" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>
                            </div>
                            <a href="${escapeHtml(url)}" class="msg-video-link" target="_blank" rel="noopener" onclick="event.stopPropagation()">${escapeHtml(url)}</a>`;
                }

                // Direct video links
                if (/\.(mp4|webm|ogg)(?:\?[^\s]*)?$/i.test(url)) {
                    return `<div class="msg-video-wrap" onclick="event.stopPropagation()">
                                <video controls src="${escapeHtml(url)}"></video>
                            </div>
                            <a href="${escapeHtml(url)}" class="msg-video-link" target="_blank" rel="noopener" onclick="event.stopPropagation()">${escapeHtml(url)}</a>`;
                }

                // Direct audio links
                if (/\.(mp3|wav|m4a|aac)(?:\?[^\s]*)?$/i.test(url)) {
                    return `<div class="msg-audio-wrap" onclick="event.stopPropagation()">
                                <audio controls src="${escapeHtml(url)}"></audio>
                            </div>
                            <a href="${escapeHtml(url)}" class="msg-video-link" target="_blank" rel="noopener" onclick="event.stopPropagation()">${escapeHtml(url)}</a>`;
                }

                // Regular link
                return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${escapeHtml(url)}</a>`;
            }
            return escapeHtml(part).replace(/\n/g, "<br>");
        })
        .join("");
}

// ==================== Mobile Sidebar ====================
function showSidebarMobile() {
    const sidebar = document.getElementById("sidebar");
    const chatArea = document.getElementById("chatArea");
    if (sidebar) sidebar.classList.remove("hidden-mobile");
    if (chatArea) chatArea.classList.add("hidden-mobile");
}

// ==================== Media Selection ====================
function handleImageSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.type.startsWith("audio/")) {
        handleAudioFile(file);
        return;
    }

    const reader = new FileReader();
    reader.onload = function (e) {
        const img = new Image();
        img.onload = function () {
            const canvas = document.createElement("canvas");
            const MAX = 800;
            let w = img.width;
            let h = img.height;

            if (w > MAX || h > MAX) {
                if (w > h) {
                    h = Math.round((h * MAX) / w);
                    w = MAX;
                } else {
                    w = Math.round((w * MAX) / h);
                    h = MAX;
                }
            }

            canvas.width = w;
            canvas.height = h;
            canvas.getContext("2d").drawImage(img, 0, 0, w, h);

            clearMediaSelection();
            pendingImageBase64 = canvas.toDataURL("image/jpeg", 0.65);

            const previewImg = document.getElementById("previewImg");
            if (previewImg) {
                previewImg.src = pendingImageBase64;
                previewImg.style.display = "block";
            }
            const previewBar = document.getElementById("previewBar");
            if (previewBar) previewBar.style.display = "flex";
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function handleAudioFile(file) {
    if (file.size > 750 * 1024) {
        showToast("حجم الملف الصوتي كبير جداً (الحد الأقصى 750KB)", "error");
        return;
    }
    const reader = new FileReader();
    reader.onload = function (e) {
        clearMediaSelection();
        pendingAudioBase64 = e.target.result;
        showAudioPreview(pendingAudioBase64);
    };
    reader.readAsDataURL(file);
}

async function toggleAudioRecording(btnElement) {
    if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
        clearInterval(recordingTimer);
        if (btnElement) btnElement.classList.remove("recording");
        return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast("المتصفح لا يدعم تسجيل الصوت", "error");
        return;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const options = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
            ? { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 32000 }
            : { audioBitsPerSecond: 32000 };

        mediaRecorder = new MediaRecorder(stream, options);
        audioChunks = [];
        recordingSeconds = 0;

        mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) audioChunks.push(e.data);
        };

        mediaRecorder.onstop = () => {
            clearInterval(recordingTimer);
            const audioBlob = new Blob(audioChunks, {
                type: mediaRecorder.mimeType || "audio/webm"
            });
            stream.getTracks().forEach((track) => track.stop());
            handleAudioFile(audioBlob);
        };

        mediaRecorder.start();
        if (btnElement) btnElement.classList.add("recording");
        showToast("جاري التسجيل الصوتي... اضغط مجدداً للإيقاف");

        recordingTimer = setInterval(() => {
            recordingSeconds++;
            if (recordingSeconds >= 60 && mediaRecorder && mediaRecorder.state === "recording") {
                mediaRecorder.stop();
                if (btnElement) btnElement.classList.remove("recording");
                showToast("تم الوصول للحد الأقصى للتسجيل (60 ثانية)");
            }
        }, 1000);
    } catch (err) {
        console.error("خطأ الميكروفون:", err);
        showToast("تعذر الوصول إلى الميكروفون", "error");
    }
}

function showAudioPreview(audioSrc) {
    const previewBar = document.getElementById("previewBar");
    const previewImg = document.getElementById("previewImg");
    if (!previewBar) return;
    if (previewImg) previewImg.style.display = "none";

    let previewAudio = document.getElementById("previewAudio");
    if (!previewAudio) {
        previewAudio = document.createElement("audio");
        previewAudio.id = "previewAudio";
        previewAudio.controls = true;
        previewBar.prepend(previewAudio);
    }
    previewAudio.src = audioSrc;
    previewAudio.style.display = "block";
    previewBar.style.display = "flex";
}

function clearMediaSelection() {
    pendingImageBase64 = null;
    pendingAudioBase64 = null;

    const picker = document.getElementById("imagePicker");
    if (picker) picker.value = "";

    const previewImg = document.getElementById("previewImg");
    if (previewImg) {
        previewImg.src = "";
        previewImg.style.display = "none";
    }

    const previewAudio = document.getElementById("previewAudio");
    if (previewAudio) {
        previewAudio.pause();
        previewAudio.src = "";
        previewAudio.style.display = "none";
    }

    const previewBar = document.getElementById("previewBar");
    if (previewBar) previewBar.style.display = "none";
}

function clearImageSelection() {
    clearMediaSelection();
}

// ==================== Presence ====================
function setupPresence(uid) {
    const userStatusRef = rtdb.ref("/status/" + uid);
    rtdb.ref(".info/connected").on("value", (snap) => {
        if (snap.val() === false) return;
        userStatusRef
            .onDisconnect()
            .set({ state: "offline", last_changed: firebase.database.ServerValue.TIMESTAMP })
            .then(() => {
                userStatusRef.set({
                    state: "online",
                    last_changed: firebase.database.ServerValue.TIMESTAMP
                });
            });
    });
}

function watchFriendStatus(friendId) {
    if (statusRef) statusRef.off();

    const dot = document.getElementById("statusDot");
    const statusText = document.getElementById("friendStatus");
    if (!dot || !statusText) return;

    statusRef = rtdb.ref("/status/" + friendId);
    statusRef.on("value", (snap) => {
        const data = snap.val();
        const online = data && data.state === "online";
        dot.classList.toggle("online", online);
        statusText.textContent = online ? "متصل الآن" : "غير متصل";
        statusText.classList.toggle("online-text", online);
    });
}

// ==================== Load Friends List ====================
async function loadFriendsList() {
    const list = document.getElementById("friendsList");
    if (!list || !currentUser) return;

    try {
        const chatsSnap = await db
            .collection("chats")
            .where("participants", "array-contains", currentUser.uid)
            .get();

        let friendIds = [];
        chatsSnap.forEach((doc) => {
            const data = doc.data();
            if (data.status && data.status !== "accepted" && data.status !== "friends") return;
            const other = (data.participants || []).find((id) => id !== currentUser.uid);
            if (other) friendIds.push(other);
        });

        friendIds = [...new Set(friendIds)];

        if (friendIds.length === 0) {
            list.innerHTML = '<div class="empty-state"><p>لا يوجد أصدقاء حالياً</p></div>';
            return;
        }

        list.innerHTML = "";
        let loaded = 0;

        for (const fid of friendIds) {
            const userDoc = await db.collection("users").doc(fid).get();
            if (!userDoc.exists) continue;

            const data = userDoc.data() || {};
            const name =
                data.name || data.displayName || data.fullName || data.username || data.firstName;
            if (!name) continue;

            loaded++;
            const fallbackAvatar = getAvatar(name);
            const avatar = data.profilePicture || data.profilePic || data.photoURL || fallbackAvatar;

            const item = document.createElement("div");
            item.className = "friend-item";
            item.id = "friend-item-" + fid;
            item.onclick = () => openChatWithFriend(fid);
            item.innerHTML = `
                <div class="avatar-wrap">
                    <img src="${avatar}" onerror="this.onerror=null; this.src='${fallbackAvatar}'" alt="${name}">
                    <span class="status-dot" id="dot-${fid}"></span>
                </div>
                <div class="friend-info">
                    <h4>${name}</h4>
                    <small id="status-text-${fid}">غير متصل</small>
                </div>
            `;
            list.appendChild(item);

            rtdb.ref("/status/" + fid).on("value", (snap) => {
                const online = snap.val() && snap.val().state === "online";
                const dotEl = document.getElementById("dot-" + fid);
                const textEl = document.getElementById("status-text-" + fid);
                if (dotEl) dotEl.classList.toggle("online", online);
                if (textEl) {
                    textEl.textContent = online ? "متصل الآن" : "غير متصل";
                    textEl.classList.toggle("online-text", online);
                }
            });
        }

        if (loaded === 0) {
            list.innerHTML = '<div class="empty-state"><p>لا يوجد أصدقاء حالياً</p></div>';
        }
    } catch (err) {
        console.error("فشل تحميل الأصدقاء:", err);
        list.innerHTML = '<div class="empty-state"><p>تعذر تحميل الأصدقاء</p></div>';
    }
}

// ==================== Open Chat ====================
async function openChatWithFriend(friendId, chatId = null) {
    if (!currentUser) return;
    currentFriendId = friendId;
    currentChatId = chatId || [currentUser.uid, friendId].sort().join("_");

    document.querySelectorAll(".friend-item").forEach((el) => el.classList.remove("active"));
    const activeItem = document.getElementById("friend-item-" + friendId);
    if (activeItem) activeItem.classList.add("active");

    const sidebar = document.getElementById("sidebar");
    const chatArea = document.getElementById("chatArea");
    const inputArea = document.getElementById("inputArea");
    if (sidebar) sidebar.classList.add("hidden-mobile");
    if (chatArea) chatArea.classList.remove("hidden-mobile");
    if (inputArea) inputArea.style.display = "flex";

    watchFriendStatus(friendId);

    try {
        const userDoc = await db.collection("users").doc(friendId).get();
        if (userDoc.exists) {
            const data = userDoc.data();
            const name = data.name || data.displayName || "مستخدم";
            const nameEl = document.getElementById("friendName");
            if (nameEl) nameEl.textContent = name;

            const avatarEl = document.getElementById("friendAvatar");
            if (avatarEl) {
                avatarEl.src = data.profilePicture || data.photoURL || getAvatar(name);
                avatarEl.style.display = "block";
                avatarEl.onerror = function () {
                    this.onerror = null;
                    this.src = getAvatar(name);
                };
            }
        }
    } catch (err) {
        console.warn(err);
    }

    listenToMessages();
}

// ==================== Listen to Messages ====================
// تجهيز مشغل صوت الرسائل الواردة (باستخدام رابط الصوت الخام الخاص بك)
const chatMsgSound = new Audio("https://github.com/leb-tube/Leb-Book/raw/refs/heads/main/Quik.wav");
chatMsgSound.preload = "auto";
chatMsgSound.volume = 1.0;

function listenToMessages() {
    if (messagesUnsub) messagesUnsub();

    const box = document.getElementById("messagesBox");
    if (!box) return;

    box.innerHTML = '<div class="empty-state"><img src="svg-bank/spinner.svg" width="20" alt=""></div>';

    let isFirstBatch = true; // لتجاهل صوت الرسائل المحملة مسبقاً عند فتح الشات

    messagesUnsub = db
        .collection("chats")
        .doc(currentChatId)
        .collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(
            (snapshot) => {
                // 1. فحص الرسائل الجديدة الواردة لتشغيل الصوت
                if (!isFirstBatch) {
                    let hasNewIncoming = false;
                    snapshot.docChanges().forEach((change) => {
                        if (change.type === "added") {
                            const msgData = change.doc.data();
                            if (msgData.senderId !== currentUser.uid) {
                                hasNewIncoming = true;
                            }
                        }
                    });

                    if (hasNewIncoming) {
                        chatMsgSound.currentTime = 0;
                        chatMsgSound.play().catch(() => {});
                    }
                }
                isFirstBatch = false;

                // 2. عرض الرسائل في الواجهة كالمعتاد
                box.innerHTML = "";

                if (snapshot.empty) {
                    box.innerHTML = `<div class="empty-state">
                        <img src="svg-bank/comment-icon.svg" alt="Edit"
                             style="width:16px; height:16px; flex-shrink:0; filter: invert(22%) sepia(87%) saturate(4756%) hue-rotate(341deg) brightness(93%) contrast(93%);">
                        <p>لا توجد رسائل بعد. ابدأ المحادثة!</p>
                    </div>`;
                    return;
                }

                snapshot.forEach((doc) => {
                    const data = doc.data();
                    const id = doc.id;
                    const isSent = data.senderId === currentUser.uid;

                    const msgEl = document.createElement("div");
                    msgEl.className = "message " + (isSent ? "sent" : "received");
                    msgEl.dataset.msgId = id;

                    const time = data.timestamp
                        ? new Date(data.timestamp.toDate()).toLocaleTimeString("ar-LB", {
                              hour: "2-digit",
                              minute: "2-digit"
                          })
                        : "";

                    const imageHtml = data.imageData
                        ? `<img src="${data.imageData}" class="msg-media" onclick="event.stopPropagation(); openLightbox('${data.imageData}')" alt="صورة">`
                        : "";

                    const audioHtml = data.audioData
                        ? `<div class="msg-audio-wrap" onclick="event.stopPropagation()">
                               <audio controls src="${data.audioData}"></audio>
                           </div>`
                        : "";

                    msgEl.innerHTML = `
                        <div class="msg-actions" onclick="event.stopPropagation()">
                            <button type="button" class="forward-msg-btn" title="مشاركة مع صديق">
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;">
                                    <polyline points="15 17 20 12 15 7"></polyline>
                                    <path d="M4 18v-2a4 4 0 0 1 4-4h12"></path>
                                </svg>
                            </button>
                            <button type="button" class="del-msg-btn" title="حذف الرسالة">
                                <img src="trash-FABRICA.svg" width="15" alt="" style="filter: brightness(0) invert(1);">
                            </button>
                        </div>
                        ${imageHtml}
                        ${audioHtml}
                        ${data.text ? `<div class="msg-text">${formatContent(data.text)}</div>` : ""}
                        <span class="msg-time">${time}</span>
                    `;

                    msgEl.addEventListener("click", () => {
                        document.querySelectorAll(".message.selected").forEach((el) => {
                            if (el !== msgEl) el.classList.remove("selected");
                        });
                        msgEl.classList.toggle("selected");
                    });

                    const fwdBtn = msgEl.querySelector(".forward-msg-btn");
                    if (fwdBtn) {
                        fwdBtn.addEventListener("click", (e) => {
                            e.stopPropagation();
                            openForwardModal({
                                text: data.text || "",
                                imageData: data.imageData || null,
                                audioData: data.audioData || null
                            });
                        });
                    }

                    const delBtn = msgEl.querySelector(".del-msg-btn");
                    if (delBtn) {
                        delBtn.addEventListener("click", (e) => {
                            e.stopPropagation();
                            deleteMessage(id);
                        });
                    }

                    box.appendChild(msgEl);
                });

                box.scrollTop = box.scrollHeight;
            },
            (err) => {
                console.error("خطأ في الاستماع للرسائل:", err);
                box.innerHTML = `<div class="empty-state">
                    <img src="svg-bank/fa-exclamation.svg" alt="Exclamation icon" class="yellow-icon">
                    <p>تعذر تحميل الرسائل</p>
                    <small>${err.message}</small>
                </div>`;
            }
        );
}

// ==================== Send Message ====================
async function sendMessage() {
    const input = document.getElementById("messageInput");
    if (!input) return;

    const text = input.value.trim();
    const image = pendingImageBase64;
    const audio = pendingAudioBase64;

    if (!text && !image && !audio) return;
    if (!currentUser || !currentChatId) return;

    input.value = "";
    clearMediaSelection();
    input.focus();

    try {
        const msg = {
            text: text,
            senderId: currentUser.uid,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        };
        if (image) msg.imageData = image;
        if (audio) msg.audioData = audio;

        await db
            .collection("chats")
            .doc(currentChatId)
            .collection("messages")
            .add(msg);
    } catch (err) {
        console.error("فشل الإرسال:", err);
        showToast("فشل الإرسال: " + err.message, "error");
        input.value = text;
    }
}

// ==================== Delete Message ====================
async function deleteMessage(msgId) {
    if (!msgId || !currentChatId) return;

    const confirmed = await customConfirm("هل تريد حذف هذه الرسالة؟");
    if (!confirmed) return;

    try {
        await db
            .collection("chats")
            .doc(currentChatId)
            .collection("messages")
            .doc(msgId)
            .delete();
        showToast("تم حذف الرسالة", "success");
    } catch (err) {
        console.error("فشل الحذف:", err);
        showToast("تعذر الحذف: " + err.message, "error");
    }
}

// ==================== Custom Confirm ====================
function customConfirm(message) {
    return new Promise((resolve) => {
        const overlay = document.getElementById("customConfirmOverlay");
        const textEl = document.getElementById("customConfirmText");
        const yesBtn = document.getElementById("customConfirmYes");
        const noBtn = document.getElementById("customConfirmNo");

        if (!overlay || !textEl || !yesBtn || !noBtn) {
            resolve(window.confirm(message));
            return;
        }

        textEl.textContent = message;
        overlay.style.display = "flex";

        const finish = (result) => {
            overlay.style.display = "none";
            yesBtn.onclick = null;
            noBtn.onclick = null;
            resolve(result);
        };

        yesBtn.onclick = () => finish(true);
        noBtn.onclick = () => finish(false);
    });
}

// ==================== Clear Current Chat ====================
async function clearCurrentChat() {
    if (!currentChatId) {
        showToast("اختر محادثة أولاً", "error");
        return;
    }

    const confirmed = await customConfirm("هل أنت متأكد من مسح جميع الرسائل في هذه المحادثة؟");
    if (!confirmed) return;

    try {
        const messagesRef = db.collection("chats").doc(currentChatId).collection("messages");
        const snapshot = await messagesRef.get();

        if (snapshot.empty) {
            showToast("لا توجد رسائل لمسحها");
            return;
        }

        const docs = snapshot.docs;
        for (let i = 0; i < docs.length; i += 500) {
            const batch = db.batch();
            docs.slice(i, i + 500).forEach((doc) => batch.delete(doc.ref));
            await batch.commit();
        }

        showToast(`تم مسح ${docs.length} رسالة`, "success");
    } catch (err) {
        console.error("فشل مسح المحادثة:", err);
        showToast("تعذر المسح: " + err.message, "error");
    }
}

// ==================== Forward / Share Message ====================
async function openForwardModal(msgData) {
    if (!currentUser) return;
    messageToForward = msgData;

    const modal = document.getElementById("forwardModal");
    const list = document.getElementById("forwardFriendsList");
    if (!modal || !list) return;

    modal.style.display = "flex";
    list.innerHTML =
        '<p style="text-align:center;color:#aaa;font-size:13px;">جاري تحميل الأصدقاء...</p>';

    try {
        const chatsSnap = await db
            .collection("chats")
            .where("participants", "array-contains", currentUser.uid)
            .get();

        let friendIds = [];
        chatsSnap.forEach((doc) => {
            const data = doc.data();
            if (data.status && data.status !== "accepted" && data.status !== "friends") return;
            const other = (data.participants || []).find((id) => id !== currentUser.uid);
            if (other) friendIds.push(other);
        });

        friendIds = [...new Set(friendIds)];
        if (friendIds.length === 0) {
            list.innerHTML =
                '<p style="text-align:center;color:#aaa;font-size:13px;">لا يوجد أصدقاء للمشاركة معهم</p>';
            return;
        }

        list.innerHTML = "";
        for (const fid of friendIds) {
            const userDoc = await db.collection("users").doc(fid).get();
            if (!userDoc.exists) continue;

            const uData = userDoc.data() || {};
            const name = uData.name || uData.displayName || uData.username || "مستخدم";
            const fallbackAvatar = getAvatar(name);
            const avatar = uData.profilePicture || uData.photoURL || fallbackAvatar;

            const row = document.createElement("div");
            row.className = "forward-friend-row";
            row.innerHTML = `
                <div style="display:flex;align-items:center;gap:10px;">
                    <img src="${avatar}" onerror="this.onerror=null;this.src='${fallbackAvatar}'" style="width:36px;height:36px;border-radius:50%;object-fit:cover;">
                    <span style="font-size:14px;font-weight:600;">${escapeHtml(name)}</span>
                </div>
                <button type="button" class="forward-send-btn">إرسال</button>
            `;

            row.querySelector(".forward-send-btn").addEventListener("click", function () {
                forwardMessageToFriend(fid, name, this);
            });

            list.appendChild(row);
        }
    } catch (err) {
        console.error("خطأ في جلب قائمة المشاركة:", err);
        list.innerHTML =
            '<p style="text-align:center;color:#ef4444;font-size:13px;">تعذر تحميل القائمة</p>';
    }
}

async function forwardMessageToFriend(friendId, friendName, btnEl) {
    if (!messageToForward || !currentUser) return;

    btnEl.disabled = true;
    btnEl.textContent = "...";

    const targetChatId = [currentUser.uid, friendId].sort().join("_");
    const newMsg = {
        text: messageToForward.text || "",
        senderId: currentUser.uid,
        timestamp: firebase.firestore.FieldValue.serverTimestamp(),
        forwarded: true
    };
    if (messageToForward.imageData) newMsg.imageData = messageToForward.imageData;
    if (messageToForward.audioData) newMsg.audioData = messageToForward.audioData;

    try {
        await db
            .collection("chats")
            .doc(targetChatId)
            .collection("messages")
            .add(newMsg);

        btnEl.textContent = "تم ✓";
        btnEl.style.background = "#16a34a";
        showToast(`تمت المشاركة مع ${friendName}`, "success");
    } catch (err) {
        console.error("فشل تحويل الرسالة:", err);
        btnEl.disabled = false;
        btnEl.textContent = "إرسال";
        showToast("فشلت المشاركة: " + err.message, "error");
    }
}

function closeForwardModal() {
    const modal = document.getElementById("forwardModal");
    if (modal) modal.style.display = "none";
    messageToForward = null;
}

// ==================== Auth State ====================
auth.onAuthStateChanged(async (user) => {
    if (!user) {
        window.location.href = "index.html";
        return;
    }

    currentUser = user;
    setupPresence(user.uid);
    await loadFriendsList();

    const params = new URLSearchParams(window.location.search);
    const chatId = params.get("chatId");
    let userId = params.get("userId");

    if (!userId && chatId) {
        userId = chatId.split("_").find((id) => id !== currentUser.uid);
    }

    if (userId) {
        openChatWithFriend(userId, chatId);
    }
});
// 1. تجهيز مشغل صوت الرسائل بالرابط الخام الصحيح
const chatMsgSound = new Audio("https://githubusercontent.com");
chatMsgSound.preload = "auto";
chatMsgSound.volume = 1.0;

// 2. قراءة حالة الكتم المحفوظة من المتصفح
let isChatMuted = localStorage.getItem("ytube_chat_muted") === "true";

// تحديث شكل زر الكتم وربط النقرة
function setupChatMuteButton() {
    const muteBtn = document.getElementById("toggleChatMuteBtn");
    if (!muteBtn) return;

    const updateBtnUI = () => {
        muteBtn.textContent = isChatMuted ? "🔕" : "🔔";
        muteBtn.title = isChatMuted ? "تفعيل صوت الرسائل" : "كتم صوت الرسائل";
    };

    updateBtnUI();

    muteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        isChatMuted = !isChatMuted;
        localStorage.setItem("ytube_chat_muted", isChatMuted);
        updateBtnUI();

        // تشغيل نغمة تجريبية خفيفة عند إلغاء الكتم للتأكيد
        if (!isChatMuted) {
            chatMsgSound.currentTime = 0;
            chatMsgSound.play().catch(() => {});
        }
    });
}
setupChatMuteButton();

// 3. فك حظر الصوت عند أول تفاعل للمستخدم في الموقع
const unlockChatMsgSound = () => {
    chatMsgSound.play().then(() => {
        chatMsgSound.pause();
        chatMsgSound.currentTime = 0;
    }).catch(() => {});
    document.removeEventListener("click", unlockChatMsgSound);
    document.removeEventListener("touchstart", unlockChatMsgSound);
};
document.addEventListener("click", unlockChatMsgSound);
document.addEventListener("touchstart", unlockChatMsgSound);

// 4. دالة الاستماع للرسائل مع احترام حالة الكتم (isChatMuted)
function listenToMessages() {
    if (messagesUnsub) messagesUnsub();

    const box = document.getElementById("messagesBox");
    if (!box) return;

    box.innerHTML = '<div class="empty-state"><img src="svg-bank/spinner.svg" width="20" alt=""></div>';

    const chatOpenedAt = Date.now();
    const playedMsgIds = new Set();

    messagesUnsub = db
        .collection("chats")
        .doc(currentChatId)
        .collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(
            (snapshot) => {
                box.innerHTML = "";

                if (snapshot.empty) {
                    box.innerHTML = `<div class="empty-state">
                        <img src="svg-bank/comment-icon.svg" alt="Edit"
                             style="width:16px; height:16px; flex-shrink:0; filter: invert(22%) sepia(87%) saturate(4756%) hue-rotate(341deg) brightness(93%) contrast(93%);">
                        <p>لا توجد رسائل بعد. ابدأ المحادثة!</p>
                    </div>`;
                    return;
                }

                snapshot.forEach((doc) => {
                    const data = doc.data();
                    const id = doc.id;
                    const isSent = data.senderId === currentUser.uid;

                    // تشغيل الصوت فقط للرسائل الواردة الجديدة وإذا لم يكن الصوت مكتوماً
                    const msgTimeMs = data.timestamp ? data.timestamp.toMillis() : Date.now();
                    if (!isSent && !playedMsgIds.has(id) && msgTimeMs >= (chatOpenedAt - 3000)) {
                        playedMsgIds.add(id);
                        if (!isChatMuted) {
                            chatMsgSound.currentTime = 0;
                            chatMsgSound.play().catch(() => {});
                        }
                    } else {
                        playedMsgIds.add(id);
                    }

                    const msgEl = document.createElement("div");
                    msgEl.className = "message " + (isSent ? "sent" : "received");
                    msgEl.dataset.msgId = id;

                    const time = data.timestamp
                        ? new Date(data.timestamp.toDate()).toLocaleTimeString("ar-LB", {
                              hour: "2-digit",
                              minute: "2-digit"
                          })
                        : "";

                    const imageHtml = data.imageData
                        ? `<img src="${data.imageData}" class="msg-media" onclick="event.stopPropagation(); openLightbox('${data.imageData}')" alt="صورة">`
                        : "";

                    const audioHtml = data.audioData
                        ? `<div class="msg-audio-wrap" onclick="event.stopPropagation()">
                               <audio controls src="${data.audioData}"></audio>
                           </div>`
                        : "";

                    msgEl.innerHTML = `
                        <div class="msg-actions" onclick="event.stopPropagation()">
                            <button type="button" class="forward-msg-btn" title="مشاركة مع صديق">
                                <svg xmlns="http://w3.org" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;">
                                    <polyline points="15 17 20 12 15 7"></polyline>
                                    <path d="M4 18v-2a4 4 0 0 1 4-4h12"></path>
                                </svg>
                            </button>
                            <button type="button" class="del-msg-btn" title="حذف الرسالة">
                                <img src="trash-FABRICA.svg" width="15" alt="" style="filter: brightness(0) invert(1);">
                            </button>
                        </div>
                        ${imageHtml}
                        ${audioHtml}
                        ${data.text ? `<div class="msg-text">${formatContent(data.text)}</div>` : ""}
                        <span class="msg-time">${time}</span>
                    `;

                    msgEl.addEventListener("click", () => {
                        document.querySelectorAll(".message.selected").forEach((el) => {
                            if (el !== msgEl) el.classList.remove("selected");
                        });
                        msgEl.classList.toggle("selected");
                    });

                    const fwdBtn = msgEl.querySelector(".forward-msg-btn");
                    if (fwdBtn) {
                        fwdBtn.addEventListener("click", (e) => {
                            e.stopPropagation();
                            openForwardModal({
                                text: data.text || "",
                                imageData: data.imageData || null,
                                audioData: data.audioData || null
                            });
                        });
                    }

                    const delBtn = msgEl.querySelector(".del-msg-btn");
                    if (delBtn) {
                        delBtn.addEventListener("click", (e) => {
                            e.stopPropagation();
                            deleteMessage(id);
                        });
                    }

                    box.appendChild(msgEl);
                });

                box.scrollTop = box.scrollHeight;
            },
            (err) => {
                console.error("خطأ في الاستماع للرسائل:", err);
                box.innerHTML = `<div class="empty-state">
                    <img src="svg-bank/fa-exclamation.svg" alt="Exclamation icon" class="yellow-icon">
                    <p>تعذر تحميل الرسائل</p>
                    <small>${err.message}</small>
                </div>`;
            }
        );
}
