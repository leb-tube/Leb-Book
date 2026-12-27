    // ===== Helpers =====
    function escapeHtml(text) {
      if (text == null) return "";
      return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function getAvatar(name) {
      const firstLetter = (name || "م").trim().charAt(0).toUpperCase();
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#1877f2"/><text x="50%" y="54%" font-size="34" fill="white" text-anchor="middle" dominant-baseline="middle" font-family="Arial">${firstLetter}</text></svg>`;
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }

    function getChatId(a, b) { return [a, b].sort().join("_"); }

    // ===== Tabs =====
    function switchTab(tabId, btn) {
      document.querySelectorAll(".tab-content").forEach(el => el.classList.remove("active"));
      document.querySelectorAll(".tab-btn").forEach(el => el.classList.remove("active"));
      document.getElementById(tabId).classList.add("active");
      btn.classList.add("active");
    }

    // ===== Listen to chats =====
    function listenToChats() {
      db.collection("chats")
        .where("participants", "array-contains", currentUser.uid)
        .onSnapshot(async (snapshot) => {
          const friends = [], requests = [], seen = new Set([currentUser.uid]);
          snapshot.forEach((doc) => {
            const data = doc.data();
            const other = (data.participants || []).find(id => id !== currentUser.uid);
            if (!other) return;
            seen.add(other);
            if (data.status === "accepted") friends.push({ chatId: doc.id, userId: other });
            else if (data.status === "pending" && data.to === currentUser.uid)
              requests.push({ chatId: doc.id, userId: other });
          });
          await renderFriends(friends);
          await renderRequests(requests);
          await loadSuggested(seen);
        }, (err) => console.error("❌ خطأ في جلب البيانات:", err));
    }

    // ===== Friends =====
    async function renderFriends(list) {
      const container = document.getElementById("friendsList");
      document.getElementById("friendsCount").textContent = list.length > 0 ? list.length : "";

      if (list.length === 0) {
        allFriendsData = [];
        localStorage.setItem("previewFriendsList", JSON.stringify([]));
        container.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">لا يوجد أصدقاء حالياً</div>';
        return;
      }

      const data = await Promise.all(list.map(async (f) => {
        const doc = await db.collection("users").doc(f.userId).get();
        return { ...f, user: doc.exists ? doc.data() : { name: "مستخدم" } };
      }));
      allFriendsData = data;

      const preview = data.slice(0, 9).map(f => {
        const u = f.user || {};
        return {
          userId: f.userId,
          name: u.name || u.fullName || u.username || "مستخدم",
          photoURL: u.profilePicture || u.profilePic || u.photoURL || "user.svg"
        };
      });
      localStorage.setItem("previewFriendsList", JSON.stringify(preview));

      drawFriendsCards(data);
    }

    function drawFriendsCards(friends) {
      const container = document.getElementById("friendsList");
      const valid = (friends || []).filter(f => f && f.user && Object.keys(f.user).length > 0);

      if (valid.length === 0) {
        container.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">لا توجد نتائج مطابقة</div>';
        return;
      }

      container.innerHTML = valid.map(f => {
        const rawName = f.user.name || "مستخدم";
        const name = escapeHtml(rawName);
        const job = escapeHtml(f.user.job || "صديق");
        const fallback = getAvatar(rawName);
        const pic = f.user.profilePicture || fallback;
        return `
          <div class="card">
            <img src="${pic}" alt="${name}" onerror="this.onerror=null;this.src='${fallback}';">
            <h4>${name}</h4>
            <p>${job}</p>
            <div class="actions">
              <button type="button" class="btn btn-primary" onclick="openChat('${f.chatId}')">
                <i class="fas fa-comment"></i> مراسلة
              </button>
              <button type="button" class="btn btn-danger" onclick="deleteChatRelation('${f.chatId}',this,true)">
                إزالة
              </button>
            </div>
          </div>`;
      }).join("");
    }

    function filterFriends() {
      const q = document.getElementById("searchInput").value.toLowerCase();
      drawFriendsCards(allFriendsData.filter(f => (f.user.name || "").toLowerCase().includes(q)));
    }

    // ===== Requests =====
    async function renderRequests(list) {
      const container = document.getElementById("requestsList");
      document.getElementById("requestsCount").textContent = list.length > 0 ? list.length : "";

      if (list.length === 0) {
        container.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">لا توجد طلبات صداقة جديدة</div>';
        return;
      }

      const html = await Promise.all(list.map(async (r) => {
        const doc = await db.collection("users").doc(r.userId).get();
        const u = doc.exists ? doc.data() : { name: "مستخدم" };
        const rawName = u.name || "مستخدم";
        const name = escapeHtml(rawName);
        const fallback = getAvatar(rawName);
        const pic = u.profilePicture || fallback;
        return `
          <div class="card">
            <img src="${pic}" alt="${name}" onerror="this.onerror=null;this.src='${fallback}';">
            <h4>${name}</h4>
            <p>أرسل لك طلب صداقة</p>
            <div class="actions">
              <button type="button" class="btn btn-primary" onclick="acceptRequest('${r.chatId}',this)">قبول</button>
              <button type="button" class="btn btn-secondary" onclick="deleteChatRelation('${r.chatId}',this,false)">رفض</button>
            </div>
          </div>`;
      }));
      container.innerHTML = html.join("");
    }

    // ===== Suggested =====
    async function loadSuggested(excludedIds) {
      const container = document.getElementById("suggestedList");
      const snapshot = await db.collection("users").limit(30).get();
      let html = "";

      snapshot.forEach((doc) => {
        if (excludedIds.has(doc.id)) return;
        const u = doc.data();
        if (!u || typeof u.name !== "string" || u.name.trim() === "") return;

        const rawName = u.name.trim();
        const name = escapeHtml(rawName);
        const job = escapeHtml(u.job || "مقترح لك");
        const fallback = getAvatar(rawName);
        const hasPic = typeof u.profilePicture === "string" && u.profilePicture.trim() !== "";
        const pic = hasPic ? u.profilePicture.trim() : fallback;

        html += `
          <div class="card">
            <img src="${pic}" alt="${name}" onerror="this.onerror=null;this.src='${fallback}';">
            <h4>${name}</h4>
            <p>${job}</p>
            <div class="actions">
              <button type="button" class="btn btn-primary" onclick="sendFriendRequest('${doc.id}',this)">
                <i class="fas fa-user-plus"></i> إضافة صديق
              </button>
            </div>
          </div>`;
      });

      container.innerHTML = html || '<div class="empty-state" style="grid-column:1/-1;">لا توجد اقتراحات حالياً</div>';
    }

    // ===== Actions =====
    async function sendFriendRequest(userId, btn) {
      btn.disabled = true;
      btn.innerHTML = "جاري الإرسال...";
      try {
        const chatId = getChatId(currentUser.uid, userId);
        await db.collection("chats").doc(chatId).set({
          participants: [currentUser.uid, userId],
          from: currentUser.uid,
          to: userId,
          status: "pending",
          timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
      } catch (err) {
        alert("خطأ في الإرسال: " + err.message);
        btn.disabled = false;
        btn.innerHTML = "إضافة صديق";
      }
    }

    async function acceptRequest(chatId, btn) {
      btn.disabled = true;
      btn.innerHTML = "جاري القبول...";
      try {
        await db.collection("chats").doc(chatId).update({
          status: "accepted",
          acceptedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      } catch (err) {
        alert("خطأ في القبول: " + err.message);
        btn.disabled = false;
        btn.innerHTML = "قبول";
      }
    }

    async function deleteChatRelation(chatId, btn, confirmFirst) {
      if (confirmFirst && !confirm("هل تريد إزالة هذا الصديق وحذف المحادثة؟")) return;
      btn.disabled = true;
      btn.innerHTML = "جاري...";
      try {
        await db.collection("chats").doc(chatId).delete();
      } catch (err) {
        alert("خطأ في الحذف: " + err.message);
        btn.disabled = false;
      }
    }

    function openChat(chatId) {
      window.location.href = `chat.html?chatId=${chatId}`;
    }

    function goHome(e) {
      e.preventDefault();
      const target = "index.html";
      if (window.top !== window.self) window.top.location.href = target;
      else window.location.href = target;
      return false;
    }

    // ===== Auth =====
    firebase.auth().onAuthStateChanged((user) => {
      if (user) {
        currentUser = user;
        console.log("✅ تم التعرف على المستخدم:", user.uid);
        listenToChats();
      } else {
        setTimeout(() => {
          if (!firebase.auth().currentUser) {
            alert("انتهت الجلسة أو لم يتم تسجيل الدخول، سيتم تحويلك للرئيسية");
            window.location.href = "chat.html";
          }
        }, 1000);
      }
    });