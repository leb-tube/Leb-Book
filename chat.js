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
let pendingImageBase64 = null;
let pendingAudioBase64 = null;
let mediaRecorder = null;
let audioChunks = [];
let messageToForward = null;

// ==================== Helpers ====================
function showToast(message, type = "") {
    const toast = document.getElementById("toast");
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

function formatContent(text) {
    if (!text) return "";
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = text.split(urlRegex);

    return parts.map((part) => {
        if (/^https?:\/\/[^\s]+$/.test(part)) {
            const url = part;

            // YouTube (watch, shorts, embed, youtu.be)
            const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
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

            // Direct video links (.mp4, .webm, .ogg)
            if (/\.(mp4|webm|ogg)(?:\?[^\s]*)?$/i.test(url)) {
                return `<div class="msg-video-wrap" onclick="event.stopPropagation()">
                            <video controls src="${escapeHtml(url)}"></video>
                        </div>
                        <a href="${escapeHtml(url)}" class="msg-video-link" target="_blank" rel="noopener" onclick="event.stopPropagation()">${escapeHtml(url)}</a>`;
            }

            // Direct audio links (.mp3, .wav, .m4a)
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
    }).join("");
}

// ==================== Mobile Sidebar ====================
function showSidebarMobile() {
    document.getElementById("sidebar").classList.remove("hidden-mobile");
    document.getElementById("chatArea").classList.add("hidden-mobile");
}

// ==================== Media Selection (Image & Audio) ====================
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
                    h = Math.round(h * MAX / w);
                    w = MAX;
                } else {
                    w = Math.round(w * MAX / h);
                    h = MAX;
                }
            }

            canvas.width = w;
            canvas.height = h;
            canvas.getContext("2d").drawImage(img, 0, 0, w, h);

            clearMediaSelection();
            pendingImageBase64 = canvas.toDataURL("image/jpeg", 0.65);

            const previewImg = document.getElementById("previewImg");
            previewImg.src = pendingImageBase64;
            previewImg.style.display = "block";
            document.getElementById("previewBar").style.display = "flex";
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
        if (btnElement) btnElement.classList.remove("recording");
        return;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
        audioChunks = [];

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) audioChunks.push(e.data);
        };
        mediaRecorder.onstop = () => {
            const audioBlob = new Blob(audioChunks, { type: "audio/webm" });
            stream.getTracks().forEach((track) => track.stop());
            handleAudioFile(audioBlob);
        };

        mediaRecorder.start();
        if (btnElement) btnElement.classList.add("recording");
        showToast("جاري التسجيل الصوتي... اضغط مجدداً للإيقاف");
    } catch (err) {
        showToast("تعذر الوصول إلى الميكروفون", "error");
    }
}

function showAudioPreview(audioSrc) {
    const previewBar = document.getElementById("previewBar");
    const previewImg = document.getElementById("previewImg");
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

    document.getElementById("previewBar").style.display = "none";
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

// ==================== Listen to Messages ====================
function listenToMessages() {
    if (messagesUnsub) messagesUnsub();

    const box = document.getElementById("messagesBox");
    box.innerHTML = '<div class="empty-state"><img src="svg-bank/spinner.svg" width="20" alt=""></div>';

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

// ==================== Forward / Share Message ====================
async function openForwardModal(msgData) {
    messageToForward = msgData;
    const modal = document.getElementById("forwardModal");
    const list = document.getElementById("forwardFriendsList");
    modal.style.display = "flex";
    list.innerHTML = '<p style="text-align:center;color:#aaa;font-size:13px;">جاري تحميل الأصدقاء...</p>';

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
            list.innerHTML = '<p style="text-align:center;color:#aaa;font-size:13px;">لا يوجد أصدقاء للمشاركة معهم</p>';
            return;
        }

        list.innerHTML = "";
        for (const fid of friendIds) {
            const userDoc = await db.collection("users").doc(fid).get();
            if (!userDoc.exists) continue;

            const uData = userDoc.data() || {};
            const name = uData.name || uData.displayName || uData.username || "مستخدم";
            const fallbackAvatar = typeof getAvatar === "function" ? getAvatar(name) : "";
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
        list.innerHTML = '<p style="text-align:center;color:#ef4444;font-size:13px;">تعذر تحميل القائمة</p>';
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
    document.getElementById("forwardModal").style.display = "none";
    messageToForward = null;
}
