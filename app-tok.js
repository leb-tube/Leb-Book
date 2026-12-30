            async function uploadToCloudinaryGlobal(fileOrList, onProgress, options = {}) {
            const file = fileOrList instanceof FileList ? fileOrList[0] : fileOrList;
            if (!file) throw new Error("لم يتم اختيار أي ملف");

            const isVideo = file.type.startsWith("video/");
            const resourceType = options.resourceType || (isVideo ? "video" : "image");

           
            const preset = options.uploadPreset || (isVideo ? "vedio-Upload" : "lebbook_video");
            const cloudName = options.cloudName || "nnag6nrm"; // تأكد من وضع اسم السحابة الحقيقي هنا

            if (!preset) {
                throw new Error(`Upload preset مفقود للنوع ${resourceType}`);
            }

            const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`;

            // مهلة افتراضية: 10 دقائق للفيديو، دقيقة للصورة
            const timeout = options.timeout ?? (isVideo ? 600000 : 60000);

            const formData = new FormData();
            formData.append("file", file);
            formData.append("upload_preset", preset);

            return new Promise((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                let settled = false;

                const settle = (fn, arg) => {
                    if (settled) return;
                    settled = true;
                    fn(arg);
                };

                xhr.open("POST", endpoint);
                xhr.timeout = timeout;

                // ===== دعم الإلغاء =====
                const signal = options.signal;
                const handleAbort = () => {
                    try {
                        xhr.abort();
                    } catch {}
                    settle(reject, Object.assign(new Error("تم إلغاء الرفع"), {
                        name: "AbortError"
                    }));
                };
                if (signal) {
                    if (signal.aborted) return handleAbort();
                    signal.addEventListener("abort", handleAbort, {
                        once: true
                    });
                }

                // ===== تقدم الرفع =====
                xhr.upload.onprogress = (e) => {
                    if (e.lengthComputable && typeof onProgress === "function") {
                        onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
                    }
                };

                // ===== نجاح / خطأ =====
                xhr.onload = () => {
                    if (xhr.status >= 200 && xhr.status < 300) {
                        try {
                            const data = JSON.parse(xhr.responseText);
                            if (!data.secure_url) {
                                throw new Error("لم يتم استلام رابط من Cloudinary");
                            }
                            // ✅ إعادة كائن كامل يحتوي على url و publicId و deleteToken
                            settle(resolve, {
                                url: data.secure_url,
                                publicId: data.public_id || null,
                                deleteToken: data.delete_token || null,
                                secure_url: data.secure_url,
                                public_id: data.public_id || null,
                                resourceType: data.resource_type || resourceType,
                                width: data.width,
                                height: data.height,
                                format: data.format,
                                bytes: data.bytes,
                                raw: data
                            });
                        } catch (err) {
                            settle(reject, new Error("استجابة غير صالحة من Cloudinary"));
                        }
                    } else {
                        let msg = `فشل الرفع (${xhr.status})`;
                        try {
                            msg = JSON.parse(xhr.responseText)?.error?.message || msg;
                        } catch {}
                        settle(reject, new Error(msg));
                    }
                };

                xhr.onerror = () => settle(reject, new Error("فشل الاتصال بالخادم"));
                xhr.ontimeout = () =>
                    settle(
                        reject,
                        new Error(isVideo ? "VIDEO_UPLOAD_TIMEOUT" : "IMAGE_UPLOAD_TIMEOUT")
                    );
                xhr.onabort = () =>
                    settle(reject, Object.assign(new Error("تم إلغاء الرفع"), {
                        name: "AbortError"
                    }));

                xhr.send(formData);
            });
        }

            class LazyLoader {
                constructor() {
                    ((this.observer = null), this.init());
                }
                init() {
                    "IntersectionObserver" in window
                        ? ((this.observer = new IntersectionObserver(
                              (e) => {
                                  e.forEach((e) => {
                                      if (e.isIntersecting) {
                                          const t = e.target,
                                              o = t.getAttribute("data-src");
                                          (o &&
                                              ((t.src = o),
                                              t.classList.add("lazyloaded"),
                                              t.removeAttribute("data-src")),
                                              this.observer.unobserve(t));
                                      }
                                  });
                              },
                              {
                                  rootMargin: "50px 0px",
                                  threshold: 0.01,
                              },
                          )),
                          document.querySelectorAll("img.lazyload").forEach((e) => {
                              this.observer.observe(e);
                          }))
                        : document.querySelectorAll("img.lazyload").forEach((e) => {
                              const t = e.getAttribute("data-src");
                              t && ((e.src = t), e.classList.add("lazyloaded"));
                          });
                }
                observe(e) {
                    this.observer && e && this.observer.observe(e);
                }
            }
            class AppManager {
                constructor() {
                    ((this.lazyLoader = new LazyLoader()),
                        (this.authSystem = new AuthSystem()),
                        (this.postManager = new PostManager()),
                        (this.pageManager = new PageManager()),
                        (this.photoManager = new PhotoManager()),
                        this.init());
                }
                async init() {
                    await this.authSystem.init();
                }
            }
            class AuthSystem {
                constructor() {
                    ((this.currentUser = null),
                        (this.userData = null),
                        (this.sessionTimeout = null),
                        (this.isUploadingPhoto = !1),
                        this.init());
                }
                async init() {
                    (this.setupEventListeners(),
                        await this.checkAuthState(),
                        this.cleanOldSessions());
                }
                cleanOldSessions() {
                    Object.keys(localStorage)
                        .filter(
                            (e) =>
                                e.startsWith("lebBook_session_") &&
                                !e.includes(this.getSessionId()),
                        )
                        .forEach((e) => localStorage.removeItem(e));
                }
                getSessionId() {
                    return sessionStorage.getItem("session_id") || this.generateSessionId();
                }
                generateSessionId() {
                    const e =
                        "session_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
                    return (sessionStorage.setItem("session_id", e), e);
                }
                setupEventListeners() {
                    (document
                        .getElementById("showLoginBtn")
                        .addEventListener("click", () => this.openAuthModal("login")),
                        document
                            .getElementById("showRegisterBtn")
                            .addEventListener("click", () => this.openAuthModal("register")),
                        document
                            .getElementById("closeAuthBtn")
                            .addEventListener("click", () => this.closeAuthModal()),
                        document.querySelectorAll(".auth-tab").forEach((e) => {
                            e.addEventListener("click", (e) => {
                                const t = e.target.dataset.tab;
                                this.switchTab(t);
                            });
                        }),
                        document
                            .getElementById("loginBtn")
                            .addEventListener("click", () => this.login()),
                        document
                            .getElementById("registerBtn")
                            .addEventListener("click", () => this.register()),
                        document
                            .getElementById("profilePictureInput")
                            .addEventListener("change", (e) =>
                                this.previewImage(e, document.getElementById("profilePreview")),
                            ),
                        document
                            .getElementById("coverPictureInput")
                            .addEventListener("change", (e) =>
                                this.previewImage(e, document.getElementById("coverPreview")),
                            ),
                        document.getElementById("userMenu").addEventListener("click", (e) => {
                            (e.stopPropagation(),
                                document.getElementById("dropdownMenu").classList.toggle("active"));
                        }),
                        document.addEventListener("click", () => {
                            document.getElementById("dropdownMenu").classList.remove("active");
                        }),
                        document.getElementById("logoutBtn").addEventListener("click", (e) => {
                            (e.preventDefault(), this.logout());
                        }),
                        document
                            .getElementById("changeProfileBtn")
                            ?.addEventListener("click", (e) => {
                                (e.preventDefault(), (window.activePhotoTarget = "profile"));
                                const t = document.getElementById("coverOptionsModal");
                                (t && (t.style.display = "flex"),
                                    window.photoManager?.loadSavedPhotosForPicker &&
                                        window.photoManager.loadSavedPhotosForPicker("profile"));
                            }),
                        document.getElementById("closeCoverModal").addEventListener("click", () => {
                            document.getElementById("coverOptionsModal").style.display = "none";
                        }),
                        document
                            .getElementById("changeCoverBtnDropdown")
                            ?.addEventListener("click", (e) => {
                                (e.preventDefault(), (window.activePhotoTarget = "cover"));
                                const t = document.getElementById("coverOptionsModal");
                                (t && (t.style.display = "flex"),
                                    window.photoManager?.loadSavedPhotosForPicker &&
                                        window.photoManager.loadSavedPhotosForPicker("cover"));
                            }),
                        document
                            .getElementById("changeCoverBtnMain")
                            ?.addEventListener("click", (e) => {
                                (e.stopPropagation(), (window.activePhotoTarget = "cover"));
                                const t = document.getElementById("coverOptionsModal");
                                (t && (t.style.display = "flex"),
                                    window.photoManager?.loadSavedPhotosForPicker &&
                                        window.photoManager.loadSavedPhotosForPicker("cover"));
                            }),
                        document
                            .getElementById("profileUploadBtn")
                            ?.addEventListener("click", (e) => {
                                (e.stopPropagation(), (window.activePhotoTarget = "profile"));
                                const t = document.getElementById("coverOptionsModal");
                                (t && (t.style.display = "flex"),
                                    window.photoManager?.loadSavedPhotosForPicker &&
                                        window.photoManager.loadSavedPhotosForPicker("profile"));
                            }),
                        document
                            .getElementById("uploadNewCoverBtn")
                            ?.addEventListener("click", () => {
                                const e =
                                    "profile" === (window.activePhotoTarget || "cover")
                                        ? "profileUploadInput"
                                        : "coverUploadInput";
                                document.getElementById(e)?.click();
                            }),
                        document
                            .getElementById("removeCoverBtn")
                            .addEventListener("click", async () => {
                                if (confirm("هل أنت متأكد من إزالة صورة الغلاف؟"))
                                    try {
                                        (await db
                                            .collection("users")
                                            .doc(this.currentUser.uid)
                                            .update({
                                                coverPicture: "",
                                                updatedAt:
                                                    firebase.firestore.FieldValue.serverTimestamp(),
                                            }),
                                            this.userData &&
                                                ((this.userData.coverPicture = ""),
                                                this.saveUserData(this.userData)),
                                            (document.getElementById(
                                                "coverPhoto",
                                            ).style.backgroundImage = ""),
                                            (document.getElementById(
                                                "removeCoverBtn",
                                            ).style.display = "none"),
                                            this.showMessage("تم إزالة صورة الغلاف", "success"));
                                    } catch (e) {
                                        (console.error("Error removing cover:", e),
                                            this.showMessage(
                                                "حدث خطأ أثناء إزالة الغلاف",
                                                "error",
                                            ));
                                    }
                            }));
                }
                setupSessionTimeout() {
                    this.sessionTimeout && clearTimeout(this.sessionTimeout);
                    this.sessionTimeout = setTimeout(() => {
                        this.logout();
                    }, 864e5);
                }
                saveUserData(e) {
                    const t = this.getSessionId(),
                        o = `lebBook_data_${e.uid}_${t}`,
                        n = {
                            ...e,
                            _sessionId: t,
                            _timestamp: Date.now(),
                        };
                    (localStorage.setItem(o, JSON.stringify(n)),
                        sessionStorage.setItem(
                            "currentSession",
                            JSON.stringify({
                                userId: e.uid,
                                sessionId: t,
                                loggedInAt: Date.now(),
                            }),
                        ),
                        (this.userData = e));
                }
                getUserData() {
                    if (this.userData) return this.userData;
                    const e = JSON.parse(sessionStorage.getItem("currentSession") || "{}");
                    if (!e.userId || !e.sessionId) return null;
                    const t = `lebBook_data_${e.userId}_${e.sessionId}`,
                        o = localStorage.getItem(t);
                    if (!o) return null;
                    const n = JSON.parse(o);
                    if (n._sessionId !== e.sessionId) return (this.logout(), null);
                    return Date.now() - n._timestamp > 864e5
                        ? (this.logout(), null)
                        : ((this.userData = n), n);
                }
            async checkAuthState() {
    if (sessionStorage.getItem("currentUserId")) {
        document.body.classList.remove("user-logged-out");
    }

    auth.onAuthStateChanged(async (user) => {
        // منع التدخل أثناء عملية إنشاء حساب جديد حتى تكتمل
        if (this.isRegistering) return;

        const visitingUid = new URLSearchParams(window.location.search).get("uid");

        if (user) {
            this.currentUser = user;
            sessionStorage.setItem("currentUserId", user.uid);
            this.saveAuthState(true);
            this.setupSessionTimeout();

            if (visitingUid && visitingUid !== user.uid) {
                document.body.classList.add("visiting-friend");
                try {
                    const doc = await db.collection("users").doc(user.uid).get();
                    if (doc.exists) {
                        const data = doc.data();
                        const picEl = document.querySelector(".profile-pic-small");
                        const nameEl = document.querySelector(".user-menu span");

                        if (picEl) {
                            picEl.src = data.profilePicture || data.photoURL || user.photoURL || "user.svg";
                        }
                        if (nameEl) {
                            nameEl.textContent = data.name || user.displayName || "حسابي";
                        }
                    }
                } catch (err) {
                    console.error("Error loading visitor header info:", err);
                }
                await this.loadFriendProfile(visitingUid);
            } else {
                document.body.classList.remove("visiting-friend");
                await this.loadUserData();
                this.updateUIAfterLogin();
                if (typeof loadFriendsDirectlyFromDB === "function") {
                    loadFriendsDirectlyFromDB(user.uid);
                }
            }
        } else {
            sessionStorage.removeItem("currentUserId");
            this.clearUserData();
            this.updateUIAfterLogout();
        }
    });
}

               async loadUserData() {
    if (!this.currentUser) return;

    try {
        const docRef = db.collection("users").doc(this.currentUser.uid);
        const docSnap = await docRef.get();
        const dbData = docSnap.exists ? docSnap.data() : {};

        // دمج بيانات Firestore مع بيانات Firebase Auth كاحتياط في حال نقص الاسم أو الصورة
        const userData = {
            uid: this.currentUser.uid,
            name: dbData.name || this.currentUser.displayName || "مستخدم",
            email: dbData.email || this.currentUser.email || "",
            profilePicture: dbData.profilePicture || this.currentUser.photoURL || "user.svg",
            coverPicture: dbData.coverPicture || "LEB.svg",
            friends: Array.isArray(dbData.friends) ? dbData.friends : [],
            photos: Array.isArray(dbData.photos) ? dbData.photos : [],
            ...dbData,
        };

        // إذا لم يكن المستند موجوداً في Firestore (مثل الحسابات القديمة المعلقة)، أنشئه الآن
        if (!docSnap.exists) {
            await docRef.set({
                ...userData,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            }, { merge: true });
        }

        // حفظ البيانات محلياً وتحديث الواجهة فوراً
        this.userData = userData;
        if (typeof this.saveUserData === "function") {
            this.saveUserData(userData);
        }
        if (typeof this.updateUIWithLocalData === "function") {
            this.updateUIWithLocalData(userData);
        }
        if (typeof updateIntroSection === "function") {
            updateIntroSection(userData);
        }

        // تحديث صور المنشورات في الخلفية دون تعطيل سرعة فتح الحساب
        if (typeof this.updateAllPostsProfile === "function" && userData.profilePicture) {
            this.updateAllPostsProfile(userData.profilePicture).catch((err) =>
                console.warn("Background posts profile update skipped:", err)
            );
        }
    } catch (err) {
        console.error("Error loading user data:", err);
    }
}

                async updateAllPostsProfile(e) {
                    firebase.auth().currentUser ||
                        (console.warn("⏳ Firebase Auth غير جاهز — في انتظار الاستعادة..."),
                        await new Promise((e) => {
                            const t = firebase.auth().onAuthStateChanged((o) => {
                                (t(), e(o));
                            });
                        }));
                    const t = firebase.auth().currentUser?.uid,
                        o = this.currentUser?.uid;
                    if (t && o)
                        if (t === o)
                            if (e && "string" == typeof e && e.trim())
                                try {
                                    const t = await db
                                        .collection("posts")
                                        .where("userId", "==", o)
                                        .get();
                                    if (t.empty) return;
                                    const n = db.batch();
                                    let i = 0;
                                    (t.forEach((t) => {
                                        t.data().userId === o &&
                                            (n.update(t.ref, {
                                                userPhoto: e,
                                            }),
                                            i++);
                                    }),
                                        i > 0 &&
                                            (await n.commit(),
                                            console.log(`✅ تم تحديث صورة ${i} منشور`)));
                                } catch (e) {
                                    console.error(
                                        "❌ Error updating posts profile:",
                                        e.code,
                                        e.message,
                                    );
                                }
                            else console.warn("⚠️ newProfileUrl غير صالح:", e);
                        else
                            console.warn("⚠️ UID mismatch:", {
                                firebaseUid: t,
                                appUid: o,
                            });
                    else
                        console.warn("⚠️ لا يوجد مستخدم مسجل:", {
                            firebaseUid: t,
                            appUid: o,
                        });
                }
                async handleImageUpload(e, t = "profile") {
                    const o = e.target.files[0];
                    if (!o) return;
                    if (!navigator.onLine)
                        return (
                            this.showMessage("أنت غير متصل بالإنترنت حالياً.", "error"),
                            void (e.target.value = "")
                        );
                    if (this.isUploadingPhoto)
                        return void this.showMessage(
                            "يرجى الانتظار، جاري معالجة الصورة الحالية...",
                            "info",
                        );
                    const n = window.activePhotoTarget || t;
                    this.isUploadingPhoto = !0;
                    try {
                        this.showMessage("جاري ضغط الصورة وتجهيزها...", "info");
                        const e = await this.compressImage(o, "cover" === n ? 1200 : 600);
                        this.showMessage("جاري رفع الصورة إلى السيرفر...", "info");
                        const t = uploadToCloudinaryGlobal(e),
                            i = new Promise((e, t) =>
                                setTimeout(() => t(new Error("UPLOAD_TIMEOUT")), 25e3),
                            ),
                            s = await Promise.race([t, i]);
                        if (!s) throw new Error("EMPTY_URL");
                        (this.showMessage("جاري حفظ التغييرات...", "info"),
                            await this.applyPhotoUpdate(s, n, !0));
                        const r = document.getElementById("coverOptionsModal");
                        r && (r.style.display = "none");
                    } catch (e) {
                        this.handlePhotoError(e);
                    } finally {
                        ((this.isUploadingPhoto = !1), (e.target.value = ""));
                    }
                }
                updateUIWithLocalData(e) {
                    if (!e) return;
                    if (
                        (e.profilePicture && this.updateProfileImages(e.profilePicture),
                        e.coverPicture)
                    ) {
                        const t = document.getElementById("coverPhoto"),
                            o = document.getElementById("removeCoverBtn");
                        (t && (t.style.backgroundImage = `url('${e.coverPicture}')`),
                            o && (o.style.display = "block"));
                    }
                    const t = e.name || "مستخدم",
                        o = document.getElementById("headerUserName"),
                        n = document.getElementById("postUserName"),
                        i = document.getElementById("mainProfileName");
                    (o && (o.textContent = t),
                        n && (n.textContent = t),
                        i && (i.textContent = t),
                        "function" == typeof updateIntroSection && updateIntroSection(e),
                        this.showMainUI());
                }
                updateProfileImages(e) {
                    [
                        document.getElementById("headerProfilePic"),
                        document.getElementById("mainProfilePic"),
                        document.getElementById("postProfilePic"),
                    ].forEach((t) => {
                        t &&
                            (t.setAttribute("data-src", e),
                            window.lazyLoader
                                ? window.lazyLoader.observe(t)
                                : ((t.src = e), t.classList.add("lazyloaded")));
                    });
                }
              showMainUI() {
    document.getElementById("loggedOutContent")?.classList.add("is-hidden");
    document.getElementById("mainHeader")?.classList.remove("is-hidden");
    document.getElementById("mainContainer")?.classList.remove("is-hidden");
    
    // إزالة كلاس الإخفاء عن الهيدر العلوي فوراً
    this.showByClass("top-header");
     
}

hideByClass(className) {
    document.querySelectorAll('.' + className).forEach(el => {
        el.classList.add('is-hidden');
    });
}

showByClass(className) {
    document.querySelectorAll('.' + className).forEach(el => {
        el.classList.remove('is-hidden');
    });
}

updateUIAfterLogin() {
    this.showMainUI();
    document.body.classList.remove("user-logged-out");
    document.body.classList.add("user-logged-in");

    this.showByClass("top-header");
    this.showByClass("main-header");
    this.showByClass("main-container");

    window.postManager?.loadPosts();
    if (window.photoManager) {
        window.photoManager.loadAllPhotos();
        window.photoManager.loadUserPhotos();
    }

    const userData = this.getUserData?.();
    if (userData) {
        if (userData.coverPicture) {
            const coverEl = document.getElementById("coverPhoto");
            if (coverEl) coverEl.style.backgroundImage = `url('${userData.coverPicture}')`;

            const removeBtn = document.getElementById("removeCoverBtn");
            if (removeBtn) removeBtn.classList.remove("is-hidden");
        }

        if (userData.profilePicture) {
            [
                "headerProfilePic",
                "mainProfilePic",
                "postProfilePic",
                "publicPostProfilePic",
            ].forEach((id) => {
                const imgEl = document.getElementById(id);
                if (imgEl) imgEl.src = userData.profilePicture;
            });
        }
    }
}

               updateUIAfterLogout() {
    // إخفاء عناصر المستخدم المسجل باستخدام الكلاس الموحد
    document.getElementById("mainHeader")?.classList.add("is-hidden");
    document.getElementById("mainContainer")?.classList.add("is-hidden");
    this.hideByClass("top-header");
    this.hideByClass("main-header");
    this.hideByClass("main-container");

    // إظهار محتوى الزوار بسلاسة دون كسر تنسيق الشاشات
    const loggedOutEl = document.getElementById("loggedOutContent");
    if (loggedOutEl) {
        loggedOutEl.style.opacity = "0";
        loggedOutEl.classList.remove("is-hidden");

        requestAnimationFrame(() => {
            loggedOutEl.style.transition = "opacity 0.3s ease";
            loggedOutEl.style.opacity = "1";
        });
    }

    document.body.classList.remove("user-logged-in");
    document.body.classList.add("user-logged-out");
    this.resetAllForms();
}

                resetAllForms() {
                    ["loginForm", "registerForm", "postForm"].forEach((e) => {
                        const t = document.getElementById(e);
                        if (t) {
                            t.querySelectorAll(".image-preview, #imagePreviewContainer").forEach(
                                (e) => {
                                    e && (e.style.display = "none");
                                },
                            );
                            const e = document.getElementById("videoLinkPreview");
                            e && (e.innerHTML = "");
                            const o = document.getElementById("videoLinkContainer");
                            o && (o.style.display = "none");
                        }
                    });
                }
                performLogoutUI() {
                    (document
                        .querySelectorAll(".auth-message, .login-required")
                        .forEach((e) => (e.style.display = "none")),
                        (document.getElementById("loggedOutContent").style.display = "flex"),
                        (document.getElementById("mainHeader").style.display = "none"),
                        (document.getElementById("maincontainer").style.display = "none"));
                }
                clearAllIntervals() {
                    (this.intervals?.forEach((e) => clearInterval(e)), (this.intervals = []));
                }
                showByClass(e) {
                    document.querySelectorAll(`.${e}`).forEach((e) => {
                        e.style.removeProperty("display");
                    });
                }
                async login() {
                    this.clearUserData();
                    const e = document.getElementById("loginEmail").value.trim(),
                        t = document.getElementById("loginPassword").value.trim(),
                        o = document.getElementById("loginBtn"),
                        n = document.getElementById("loginError");
                    if (e && t)
                        try {
                            ((o.disabled = !0), (o.textContent = "جاري تسجيل الدخول..."));
                            const n = await auth.signInWithEmailAndPassword(e, t);
                            ((this.currentUser = n.user),
                                this.showByClass("top-header"),
                                this.showByClass("main-header"),
                                this.showByClass("main-container"),
                                this.showSuccess(
                                    document.getElementById("loginSuccess"),
                                    "تم تسجيل الدخول بنجاح!",
                                ),
                                setTimeout(async () => {
                                    (this.closeAuthModal(),
                                        await this.loadUserData(),
                                        this.updateUIAfterLogin());
                                }, 1500));
                        } catch (e) {
                            let t = "حدث خطأ أثناء تسجيل الدخول";
                            switch (e.code) {
                                case "auth/user-not-found":
                                    t = "البريد الإلكتروني غير مسجل";
                                    break;
                                case "auth/wrong-password":
                                    t = "كلمة المرور غير صحيحة";
                                    break;
                                case "auth/invalid-email":
                                    t = "البريد الإلكتروني غير صالح";
                                    break;
                                case "auth/user-disabled":
                                    t = "هذا الحساب معطل";
                            }
                            this.showError(n, t);
                        } finally {
                            ((o.disabled = !1), (o.textContent = "تسجيل الدخول"));
                        }
                    else this.showError(n, "يرجى ملء جميع الحقول");
                }
                async loadFriendProfile(e) {
                    try {
                        document.body.classList.add("visiting-friend");
                        const t = await db.collection("users").doc(e).get();
                        if (!t.exists) return;
                        const o = t.data(),
                            n = o.name || o.fullName || "مستخدم",
                            i = o.profilePicture || o.profilePic || o.photoURL || "user.svg",
                            s = document.querySelector(".profile-name"),
                            r = document.querySelector(".profile-pic-large"),
                            a = document.querySelector(".cover-photo");
                        (s && (s.textContent = n),
                            r && (r.src = i),
                            a &&
                                (a.style.backgroundImage =
                                    o.coverPicture || o.coverPhoto
                                        ? `url('${o.coverPicture || o.coverPhoto}')`
                                        : "none"));
                        let l = document.getElementById("visitingFriendBanner");
                        if (!l) {
                            ((l = document.createElement("div")),
                                (l.id = "visitingFriendBanner"),
                                (l.style.cssText =
                                    "background:#e7f3ff; color:#1877f2; padding:12px 16px; border-radius:12px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; font-weight:700; font-size:14px; border:1px solid #bcd9ff; box-shadow: 0 2px 6px rgba(0,0,0,0.05);"));
                            const e = document.querySelector(".main-content");
                            e && e.prepend(l);
                        }
                        l.innerHTML = /* html */ `
            <span>👤 أنت تشاهد الملف الشخصي لـ <strong>${n}</strong> (للقراءة فقط)</span>
            <a href="index.html" style="background:#1877f2; color:#fff; padding:7px 16px; border-radius:8px; font-size:13px; text-decoration:none; font-weight:700;">← العودة لحسابي الأصلي</a>
        `;
                        const d = document.querySelector(".intro-section");
                        d &&
                            (d.innerHTML = /* html */ `
                <h4><img src="svg-bank/user-profile.svg" alt="مستخدم" width="16" height="16"> التعريف</h4>
                <p><img src="svg-bank/place-svgrepo-com.svg" alt="المكان" width="16" height="16"> ${o.location || o.city || "لم يحدد المكان"}</p>
                <p><img src="svg-bank/briefcase-svgrepo-com.svg" alt="المهنة" width="16" height="16"> ${o.job || o.work || "لم يحدد المهنة"}</p>
                <p><img src="svg-bank/graduation-svgrepo-com.svg" alt="التعليم" width="16" height="16"> ${o.education || "لم يحدد التعليم"}</p>
            `);
                        const c = document.getElementById("userPhotos");
                        if (c) {
                            const e = (Array.isArray(o.photos) ? o.photos : [])
                                .map((e) =>
                                    "string" == typeof e
                                        ? e
                                        : e?.url || e?.imageUrl || e?.src || "",
                                )
                                .filter((e) => e && e.startsWith("http"));
                            c.innerHTML =
                                e.length > 0
                                    ? e
                                          .slice(0, 9)
                                          .map(
                                              (e) =>
                                                  /* html */ `<div><img src="${e}" alt="صورة" onerror="this.parentElement.style.display='none'" /></div>`,
                                          )
                                          .join("")
                                    : '<p style="grid-column: 1/-1; font-size: 13px; color: #65676b; text-align: center; padding: 10px 0;">لا توجد صور عامة</p>';
                        }
                        (loadFriendsDirectlyFromDB(e),
                            window.postManager &&
                                "function" == typeof window.postManager.loadPosts &&
                                (await window.postManager.loadPosts(e)));
                    } catch (e) {
                        console.error("خطأ في تحميل ملف الصديق:", e);
                    }
                }
             async register() {
    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value.trim();
    const profileFile = document.getElementById("profilePictureInput").files[0];
    const coverFile = document.getElementById("coverPictureInput").files[0];
    const registerBtn = document.getElementById("registerBtn");
    const errorEl = document.getElementById("registerError");

    if (!name || !email || !password) {
        return this.showError(errorEl, "يرجى ملء جميع الحقول المطلوبة");
    }
    if (password.length < 6) {
        return this.showError(errorEl, "كلمة المرور يجب أن تكون 6 أحرف على الأقل");
    }

    this.isRegistering = true;
    registerBtn.disabled = true;
    registerBtn.textContent = "جاري إنشاء الحساب...";
    if (errorEl) errorEl.style.display = "none";

    try {
        // 1. إنشاء الحساب في Firebase Auth أولاً
        const userCredential = await auth.createUserWithEmailAndPassword(email, password);
        this.currentUser = userCredential.user;

        // 2. رفع الصور واستخراج الروابط النصية بأمان
        let profileUrl = "user.svg";
        let coverUrl = "LEB.svg";

        if (profileFile) {
            const uploadedProfile = await uploadToCloudinaryGlobal(profileFile);
            profileUrl = typeof uploadedProfile === "string"
                ? uploadedProfile
                : (uploadedProfile?.secure_url || uploadedProfile?.url || "user.svg");
        }

        if (coverFile) {
            const uploadedCover = await uploadToCloudinaryGlobal(coverFile);
            coverUrl = typeof uploadedCover === "string"
                ? uploadedCover
                : (uploadedCover?.secure_url || uploadedCover?.url || "LEB.svg");
        }

        // 3. تحديث ملف المستخدم في Auth
        await this.currentUser.updateProfile({
            displayName: name,
            photoURL: profileUrl,
        });

        // 4. تجهيز وحفظ البيانات في Firestore
        const userDoc = {
            uid: this.currentUser.uid,
            name: name,
            email: email,
            profilePicture: profileUrl,
            coverPicture: coverUrl,
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            friends: [],
            photos: profileUrl !== "user.svg" ? [profileUrl] : [],
        };

        await db.collection("users").doc(this.currentUser.uid).set(userDoc, { merge: true });

        // 5. حفظ البيانات محلياً وتحديث الواجهة فوراً
        const localData = { ...userDoc, createdAt: Date.now() };
        this.userData = localData;
        sessionStorage.setItem("currentUserId", this.currentUser.uid);

        if (typeof this.saveAuthState === "function") {
            this.saveAuthState(true);
        }
        if (typeof this.setupSessionTimeout === "function") {
            this.setupSessionTimeout();
        }
        if (typeof this.saveUserData === "function") {
            await this.saveUserData(localData);
        }

        if (typeof this.updateUIWithLocalData === "function") {
            this.updateUIWithLocalData(localData);
        }
        document.body.classList.remove("visiting-friend");
        this.updateUIAfterLogin();

        if (typeof loadFriendsDirectlyFromDB === "function") {
            loadFriendsDirectlyFromDB(this.currentUser.uid);
        }

        const successEl = document.getElementById("registerSuccess");
        if (successEl && typeof this.showSuccess === "function") {
            this.showSuccess(successEl, "تم إنشاء الحساب بنجاح!");
        }

        setTimeout(() => {
            this.closeAuthModal();
        }, 1200);

    } catch (err) {
        console.error("Register Error:", err);
        let msg = err.message || "حدث خطأ أثناء إنشاء الحساب";
        switch (err.code) {
            case "auth/email-already-in-use":
                msg = "البريد الإلكتروني مستخدم بالفعل";
                break;
            case "auth/invalid-email":
                msg = "البريد الإلكتروني غير صالح";
                break;
            case "auth/weak-password":
                msg = "كلمة المرور ضعيفة";
                break;
            case "permission-denied":
                msg = "صلاحيات قاعدة البيانات تمنع حفظ البيانات (تحقق من Firestore Rules)";
                break;
        }
        this.showError(errorEl, msg);
    } finally {
        this.isRegistering = false;
        registerBtn.disabled = false;
        registerBtn.textContent = "إنشاء حساب";
    }
}


                async compressImage(e, t = 1e3, o = 0.75) {
                    return new Promise((n, i) => {
                        const s = new FileReader();
                        (s.readAsDataURL(e),
                            (s.onload = (s) => {
                                const r = new Image();
                                ((r.src = s.target.result),
                                    (r.onload = () => {
                                        const s = document.createElement("canvas");
                                        let a = r.width,
                                            l = r.height;
                                        (a > t && ((l = Math.round((l * t) / a)), (a = t)),
                                            (s.width = a),
                                            (s.height = l));
                                        (s.getContext("2d").drawImage(r, 0, 0, a, l),
                                            s.toBlob(
                                                (t) => {
                                                    t
                                                        ? n(
                                                              new File([t], e.name, {
                                                                  type: "image/jpeg",
                                                              }),
                                                          )
                                                        : i(new Error("IMAGE_COMPRESSION_FAILED"));
                                                },
                                                "image/jpeg",
                                                o,
                                            ));
                                    }),
                                    (r.onerror = () => i(new Error("INVALID_IMAGE"))));
                            }),
                            (s.onerror = () => i(new Error("FILE_READ_ERROR"))));
                    });
                }
                handlePhotoError(e) {
                    (console.error("Photo Operation Error:", e),
                        !navigator.onLine ||
                        e.message?.includes("network") ||
                        e.message?.includes("Failed to fetch")
                            ? this.showMessage(
                                  "لا يوجد اتصال بالإنترنت. يرجى التحقق من الشبكة والمحاولة مرة أخرى.",
                                  "error",
                              )
                            : "UPLOAD_TIMEOUT" === e.message
                              ? this.showMessage(
                                    "استغرق الرفع وقتاً طويلاً بسبب ضعف الشبكة. حاول مجدداً.",
                                    "error",
                                )
                              : "INVALID_IMAGE" === e.message
                                ? this.showMessage("الملف المختار غير صالح أو تالف.", "error")
                                : this.showMessage(
                                      "حدث خطأ غير متوقع أثناء تحديث الصورة. حاول مرة أخرى.",
                                      "error",
                                  ));
                }
               async applyPhotoUpdate(e, t, o = !1) {
    if (!["profile", "cover"].includes(t))
        return void console.warn("applyPhotoUpdate: targetType غير صالح =>", t);

    // ✅ استخراج الرابط سواء كان نصاً مباشراً أو كائناً من Cloudinary
    const rawUrl = typeof e === "string" ? e : (e?.secure_url || e?.url || "");

    const n = (url) =>
        url && "string" == typeof url
            ? url
                  .replace(/([?&])t=\d+(?=&|$)/g, "$1")
                  .replace(/[?&]$/, "")
                  .replace(/\?&/, "?")
            : "";

    const i = n(rawUrl);
    if (!i || !this.currentUser) {
        console.warn("applyPhotoUpdate: لم يتم استلام رابط صالح أو المستخدم غير مسجل =>", { e, user: this.currentUser });
        return;
    }

    if (void 0 === db || !db)
        return void console.error("applyPhotoUpdate: قاعدة البيانات غير مهيأة");

    const s = db.collection("users").doc(this.currentUser.uid);
    (this.userData || (this.userData = {}),
        Array.isArray(this.userData.photos) || (this.userData.photos = []));

    const r = o ? [i, ...this.userData.photos] : this.userData.photos,
        a = [],
        l = new Set();
    for (const item of r) {
        const clean = n(typeof item === "string" ? item : (item?.secure_url || item?.url || ""));
        clean && !l.has(clean) && (l.add(clean), a.push(clean));
    }

    const d = a.slice(0, 12),
        c = {
            photos: d,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        };
    "profile" === t ? (c.profilePicture = i) : (c.coverPicture = i);

    try {
        "profile" === t
            ? await Promise.all([
                  s.set(c, { merge: !0 }),
                  this.currentUser.updateProfile({ photoURL: i }),
              ])
            : await s.set(c, { merge: !0 });
    } catch (err) {
        return (
            console.error("applyPhotoUpdate: فشل تحديث قاعدة البيانات", err),
            void (
                "function" == typeof this.showMessage &&
                this.showMessage("فشل تحديث الصورة، حاول مرة أخرى", "error")
            )
        );
    }

    this.userData.photos = d;
    if ("profile" === t) {
        this.userData.profilePicture = i;
    } else {
        this.userData.coverPicture = i;
    }

    if ("function" == typeof this.saveUserData) {
        try {
            await this.saveUserData(this.userData);
        } catch (err) {
            console.warn("applyPhotoUpdate: saveUserData فشل", err);
        }
    }

    if ("profile" === t) {
        "function" == typeof this.updateProfileImages && this.updateProfileImages(i);
        const mainPic = document.getElementById("mainProfilePic");
        if (mainPic) {
            mainPic.setAttribute("data-src", i);
            mainPic.src = i;
        }
        document.querySelectorAll(".user-avatar-small, #headerProfilePic, #postProfilePic").forEach((img) => {
            img.setAttribute("data-src", i);
            img.src = i;
        });
        if ("function" == typeof this.updateAllPostsProfile) {
            this.updateAllPostsProfile(i).catch((err) =>
                console.warn("Background posts update failed:", err)
            );
        }
    } else {
        const coverEl = document.getElementById("coverPhoto");
        if (coverEl) coverEl.style.backgroundImage = `url('${i}')`;
        const removeBtn = document.getElementById("removeCoverBtn");
        if (removeBtn) removeBtn.style.display = "block";
    }

    if (window.photoManager) {
        await window.photoManager.registerPhoto(i, t, null);
        window.photoManager.loadAllPhotos();
        window.photoManager.loadUserPhotos();
    }

    if ("function" == typeof this.showMessage) {
        this.showMessage(
            "profile" === t
                ? "تم تحديث الصورة الشخصية بنجاح!"
                : "تم تحديث صورة الغلاف بنجاح!",
            "success"
        );
    }
}
                async 
                async logout() {
                    try {
                        (this.stopAllMedia(), await auth.signOut());
                        const e = JSON.parse(sessionStorage.getItem("currentSession") || "{}");
                        if (e.userId && e.sessionId) {
                            const t = `lebBook_data_${e.userId}_${e.sessionId}`;
                            localStorage.removeItem(t);
                        }
                        (sessionStorage.clear(),
                            (this.currentUser = null),
                            (this.userData = null),
                            this.hideByClass("main-container"),
                            this.updateUIAfterLogout(),
                            this.showMessage("تم تسجيل الخروج بنجاح", "success"),
                            window.location.reload());
                    } catch (e) {
                        (console.error("Error logging out:", e),
                            this.showMessage("حدث خطأ أثناء تسجيل الخروج", "error"));
                    }
                }
                stopAllMedia() {
                    (document.querySelectorAll("video").forEach((e) => {
                        (e.pause(), (e.currentTime = 0), e.removeAttribute("src"), e.load());
                    }),
                        document.querySelectorAll("iframe").forEach((e) => {
                            e.src = "about:blank";
                        }),
                        [
                            "postsFeed",
                            "publicPostsFeed",
                            "videosGrid",
                            "friendPostsContainer",
                        ].forEach((e) => {
                            const t = document.getElementById(e);
                            t && (t.innerHTML = "");
                        }));
                }
                openAuthModal(e = "login") {
                    (document.getElementById("authModal").classList.add("active"),
                        this.switchTab(e),
                        this.clearForms());
                }
                closeAuthModal() {
                    (document.getElementById("authModal").classList.remove("active"),
                        this.clearForms());
                }
                switchTab(e) {
                    (document.querySelectorAll(".auth-tab").forEach((t) => {
                        t.classList.toggle("active", t.dataset.tab === e);
                    }),
                        document
                            .getElementById("loginForm")
                            .classList.toggle("active", "login" === e),
                        document
                            .getElementById("registerForm")
                            .classList.toggle("active", "register" === e));
                }
                previewImage(e, t) {
                    const o = e.target.files[0];
                    if (o) {
                        const e = new FileReader();
                        ((e.onload = function (e) {
                            ((t.src = e.target.result),
                                (t.style.display = "block"),
                                t.classList.add("lazyloaded"));
                        }),
                            e.readAsDataURL(o));
                    }
                }
                showError(e, t) {
                    ((e.textContent = t),
                        e.classList.add("active"),
                        setTimeout(() => {
                            e.classList.remove("active");
                        }, 5e3));
                }
                showSuccess(e, t) {
                    ((e.textContent = t),
                        e.classList.add("active"),
                        setTimeout(() => {
                            e.classList.remove("active");
                        }, 3e3));
                }
                showMessage(e, t) {
                    const o = document.createElement("div");
                    ((o.className = `upload-status ${t}`),
                        (o.textContent = e),
                        document.body.appendChild(o),
                        setTimeout(() => {
                            o.remove();
                        }, 3e3));
                }
                clearForms() {
                    ((document.getElementById("loginEmail").value = ""),
                        (document.getElementById("loginPassword").value = ""),
                        (document.getElementById("registerName").value = ""),
                        (document.getElementById("registerEmail").value = ""),
                        (document.getElementById("registerPassword").value = ""),
                        (document.getElementById("profilePictureInput").value = ""),
                        (document.getElementById("coverPictureInput").value = ""),
                        (document.getElementById("profilePreview").style.display = "none"),
                        (document.getElementById("coverPreview").style.display = "none"),
                        document.getElementById("loginError").classList.remove("active"),
                        document.getElementById("registerError").classList.remove("active"),
                        document.getElementById("loginSuccess").classList.remove("active"),
                        document.getElementById("registerSuccess").classList.remove("active"));
                }
                saveAuthState(e) {
                    sessionStorage.setItem("lebBook_loggedIn", e.toString());
                }
                clearUserData() {
                    (sessionStorage.removeItem("currentUserId"),
                        sessionStorage.removeItem("currentSession"),
                        localStorage.removeItem("lebBook_loggedIn"));
                }
            }
            class PostManager {
                constructor() {
                    ((this.postsFeed = document.getElementById("postsFeed")),
                        (this.postContent = document.getElementById("postContent")),
                        (this.postImageUpload = document.getElementById("postImageUpload")),
                        (this.postImagePreview = document.getElementById("postImagePreview")),
                        (this.imagePreviewContainer =
                            document.getElementById("imagePreviewContainer")),
                        (this.currentPostImage = null),
                        (this.editingPostId = null),
                        (this.videoLink = null),
                        (this.postToDelete = null),
                        this.init());
                }
                init() {
                    this.setupEventListeners();
                }
                processPostContent(e) {
                    if (!e || "string" != typeof e) return "";
                    let t = ((e) => {
                        const t = document.createElement("div");
                        return ((t.textContent = e), t.innerHTML);
                    })(e);
                    t = t.replace(/\n/g, "<br>");
                    return (
                        (t = t.replace(/(\b(?:https?:\/\/|www\.)[^\s<]+)/gi, function (e) {
                            let t = e.trim(),
                                o = t;
                            t.startsWith("www.") && (o = "https://" + t);
                            const n = o.slice(-1);
                            /[.,:;!?)]/.test(n) && ((o = o.slice(0, -1)), (t = t.slice(0, -1)));
                            return /* html */ `<a href="${o}" target="_blank" rel="noopener noreferrer" 
                 class="post-link">
                 <i class="fas fa-link"></i> ${
                     t
                         .replace(/^https?:\/\//, "")
                         .replace(/^www\./, "")
                         .substring(0, 30) + (t.length > 30 ? "..." : "")
                 }
                </a>`;
                        })),
                        t
                    );
                }
                setupEventListeners() {
                    this.postImageUpload?.addEventListener("change", (e) =>
                        this.previewPostImage(e),
                    );
                    const e = document.getElementById("confirmCancel"),
                        t = document.getElementById("confirmDelete");
                    (e && e.addEventListener("click", () => this.closeConfirmModal()),
                        t && t.addEventListener("click", () => this.deleteConfirmedPost()));
                    const o = document.getElementById("videoLinkInput");
                    o && o.addEventListener("input", (e) => this.handleVideoLink(e.target.value));
                }
                previewPostImage(e) {
                    const t = e.target.files[0];
                    if (!t) return;
                    if (t.size > 5242880)
                        return void this.showMessage(
                            "حجم الصورة كبير جداً. الحد الأقصى 5MB",
                            "error",
                        );
                    if (!["image/jpeg", "image/png", "image/gif", "image/webp"].includes(t.type))
                        return void this.showMessage(
                            "نوع الملف غير مدعوم. الرجاء اختيار صورة",
                            "error",
                        );
                    const o = new FileReader();
                    ((o.onload = (e) => {
                        ((this.postImagePreview.src = e.target.result),
                            this.postImagePreview.classList.add("lazyloaded"),
                            (this.imagePreviewContainer.style.display = "block"),
                            (this.currentPostImage = t));
                    }),
                        (o.onerror = () => {
                            this.showMessage("حدث خطأ في قراءة الملف", "error");
                        }),
                        o.readAsDataURL(t));
                }
           
handleVideoLink(e) {
    const t = document.getElementById("videoLinkPreview");
    if (!t) return;
    const o = e.trim();
    if (!o) return ((t.innerHTML = ""), void (this.videoLink = null));
    const fullUrl = o.startsWith("http") ? o : `https://${o}`;
    try {
        new URL(fullUrl);
    } catch (e) {
        return (
            (t.innerHTML = `
                <p style="color: #ff4444; padding: 10px; background: #ffe6e6; border-radius: 8px; font-size: 14px;">
                    ⚠️ الرابط غير صالح
                </p>
            `),
            void (this.videoLink = null)
        );
    }

    // 1. التحقق من روابط يوتيوب (العادية والشورتس)
    const n = this.extractYouTubeId(fullUrl);
    if (n) {
        const isShorts = /youtube\.com\/shorts\//i.test(fullUrl);
        return (
            (t.innerHTML = `
                <div style="margin: 10px 0; text-align: center;">
                    <div style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; border-radius: 8px;">
                        <iframe src="https://www.youtube.com/embed/${n}" 
                                style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0;"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                                allowfullscreen
                                loading="lazy"></iframe>
                    </div>
                    <p style="color: #65676b; font-size: 14px; margin-top: 5px;">
                        معاينة فيديو ${isShorts ? "YouTube Shorts" : "YouTube"}
                    </p>
                </div>
            `),
            void (this.videoLink = {
                url: fullUrl,
                type: "youtube",
                id: n,
                isShorts: isShorts,
            })
        );
    }

    // 2. التحقق من روابط فيسبوك (فيديوهات، ريلز، وروابط fb.watch)
    if (this.isFacebookVideo(fullUrl)) {
        const fbPlayerUrl = new URL("https://facebook.com");
        fbPlayerUrl.pathname = "/plugins/video.php";
        fbPlayerUrl.searchParams.set("href", fullUrl);
        fbPlayerUrl.searchParams.set("show_text", "false");
        fbPlayerUrl.searchParams.set("width", "560");

        return (
            (t.innerHTML = `
                <div style="margin: 10px 0; text-align: center;">
                    <div style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; border-radius: 8px; background: #000;">
                        <iframe src="${fbPlayerUrl.toString()}" 
                                style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0;"
                                scrolling="no" frameborder="0" allowfullscreen="true"
                                allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                                loading="lazy"></iframe>
                    </div>
                    <p style="color: #65676b; font-size: 14px; margin-top: 5px;">معاينة فيديو Facebook</p>
                </div>
            `),
            void (this.videoLink = {
                url: fullUrl,
                type: "facebook",
            })
        );
    }

    // 3. التحقق من روابط الفيديو المباشرة
    if (fullUrl.match(/\.(mp4|webm|ogg)$/i)) {
        return (
            (t.innerHTML = `
                <div style="margin: 10px 0;">
                    <video controls preload="metadata" style="width: 100%; max-height: 200px; border-radius: 8px;">
                        <source src="${fullUrl}" type="video/mp4">
                        متصفحك لا يدعم تشغيل الفيديو.
                    </video>
                    <p style="color: #65676b; font-size: 14px; margin-top: 5px;">معاينة فيديو مباشر</p>
                </div>
            `),
            void (this.videoLink = {
                url: fullUrl,
                type: "direct",
            })
        );
    }

    // 4. أي رابط خارجي آخر
    return (
        (t.innerHTML = `
            <div style="padding: 10px; background: #f0f2f5; border-radius: 8px;">
                <p style="color: #65676b; font-size: 14px; margin-bottom: 5px;">
                    <i class="fas fa-external-link-alt"></i> رابط خارجي
                </p>
                <a href="${fullUrl}" target="_blank" rel="noopener noreferrer" 
                   style="color: #1877f2; word-break: break-all; font-size: 14px;">
                   ${fullUrl}
                </a>
            </div>
        `),
        void (this.videoLink = {
            url: fullUrl,
            type: "link",
        })
    );
}

extractYouTubeId(e) {
    const t = [
        /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([^&?#\/]+)/,
        /youtube\.com\/v\/([^&?#\/]+)/,
        /youtube\.com\/user\/.*#.*\/[^\/]+\/([^&?#\/]+)/,
    ];
    for (const o of t) {
        const match = e.match(o);
        if (match && match[1]) return match[1];
    }
    return null;
}

isFacebookVideo(e) {
    return /(?:facebook\.com\/(?:.*\/videos\/|watch\/?\?v=|reel\/|share\/(?:v|r)\/)|fb\.watch\/)/i.test(e);
}


removeVideoLink() {
    const e = document.getElementById("videoLinkInput"),
        t = document.getElementById("videoLinkPreview"),
        o = document.getElementById("videoLinkContainer");
    (e && (e.value = ""),
        t && (t.innerHTML = ""),
        o && (o.style.display = "none"),
        (this.videoLink = null));
}
 


async createPost() {
    if (this._publishController) return;
    this._publishController = new AbortController();
    const signal = this._publishController.signal;

    const postBtn = window.findPostButton('نشر', '#createPostModal .post-btn');

    let postSaved = false;
    let postSavedLocally = false;
    let imageUrl = null;
    let videoData = null;
    const videoInput = document.getElementById('videoFileInput');
    const videoFile = videoInput && videoInput.files.length > 0 ? videoInput.files[0] : null;

    window.setPostButtonLoading(postBtn, true, 'جاري الرفع...');

    try {
        if (!sessionStorage.getItem('currentUserId')) {
            this.showMessage?.('يجب تسجيل الدخول أولاً', 'error');
            window.authSystem?.openAuthModal?.('login');
            return;
        }
        const currentUser = window.authSystem?.currentUser;
        if (!currentUser) {
            this.showMessage?.('انتهت الجلسة، يرجى إعادة تسجيل الدخول', 'error');
            window.authSystem?.openAuthModal?.('login');
            return;
        }

        const content = this.postContent ? this.postContent.value.trim() : '';
        let privacy = document.getElementById('postPrivacy')?.value || 'friends';
        if (!['public', 'friends', 'private'].includes(privacy)) privacy = 'friends';

        if (!(content || this.currentPostImage || this.videoLink || videoFile)) {
            this.showMessage?.('يرجى كتابة محتوى أو إضافة صورة أو فيديو', 'error');
            return;
        }
        if (videoFile && videoFile.size > 104857600) {
            this.showMessage?.('حجم الفيديو يتجاوز 100 ميغابايت.', 'error');
            return;
        }

        // ===== رفع الصورة =====
        if (this.currentPostImage) {
            if (signal.aborted) return;
            try {
                const uploader = typeof this.uploadToCloudinaryGlobal === 'function'
                    ? this.uploadToCloudinaryGlobal.bind(this)
                    : typeof uploadToCloudinaryGlobal === 'function'
                        ? uploadToCloudinaryGlobal : null;
                if (!uploader) throw new Error('دالة رفع الصور غير متوفرة');

                const res = await window.uploadWithProgress(this.currentPostImage, {
                    kind: 'image', timeout: 60000,
                    startMessage: 'جاري رفع الصورة...', uploader
                });
                imageUrl = typeof res === 'string' ? res : (res?.url || res?.secure_url);
                if (!imageUrl) throw new Error('لم يتم استلام رابط الصورة');
            } catch (e) {
                console.error('فشل رفع الصورة:', e);
                this.showMessage?.(e.message === 'IMAGE_UPLOAD_TIMEOUT'
                    ? 'انتهت مهلة رفع الصورة.' : 'فشل رفع الصورة، حاول مجددًا', 'error');
                return;
            }
        }

        // ===== رفع الفيديو =====
        if (videoFile) {
            try {
                const uploader = typeof this.uploadToCloudinaryGlobal === 'function'
                    ? this.uploadToCloudinaryGlobal.bind(this)
                    : typeof uploadToCloudinaryGlobal === 'function'
                        ? uploadToCloudinaryGlobal : null;
                if (!uploader) throw new Error('دالة رفع الفيديو غير متوفرة');

                const res = await window.uploadWithProgress(videoFile, {
                    kind: 'video', timeout: 600000,
                    startMessage: 'جاري رفع الفيديو...', uploader,
                    onProgress: (p) => {
                        if (typeof this.showUploadProgress === 'function') this.showUploadProgress(p);
                    }
                });

                if (typeof res === 'string') {
                    videoData = { type: 'direct_video', url: res, publicId: null };
                } else if (res && typeof res === 'object') {
                    const url = res.url || res.secure_url;
                    if (!url) throw new Error('لم يتم استلام رابط الفيديو');
                    videoData = {
                        type: 'direct_video', url,
                        publicId: res.public_id || res.publicId || null
                    };
                } else {
                    throw new Error('استجابة رفع غير صالحة');
                }
            } catch (e) {
                console.error('فشل رفع الفيديو:', e);
                this.showMessage?.(e.message === 'VIDEO_UPLOAD_TIMEOUT'
                    ? 'انتهت مهلة رفع الفيديو.' : 'فشل رفع الفيديو، حاول مجددًا', 'error');
                return;
            }
        } else if (this.videoLink) {
            const url = typeof this.videoLink === 'string' ? this.videoLink : this.videoLink?.url;
            if (url) {
                videoData = typeof this.videoLink === 'string'
                    ? { type: 'external_link', url }
                    : { ...this.videoLink, type: this.videoLink.type || 'external_link' };
            }
        }

        if (signal.aborted) return;

        window.setPostButtonLoading(postBtn, true, 'جاري النشر...');

        const userData = typeof window.authSystem?.getUserData === 'function'
            ? window.authSystem.getUserData() : null;
        const links = typeof this.extractLinksFromContent === 'function'
            ? this.extractLinksFromContent(content) : [];

        let linkPreview = null;
        try {
            const raw = window.activeLinkPreviewData?.postContent;
            if (raw && raw.url) {
                let img = raw.image || '';
                if (/^blob:/i.test(img)) img = '';
                linkPreview = {
                    url: raw.url,
                    domain: (() => { try { return new URL(raw.url).hostname.replace(/^www\./, ''); } catch { return ''; } })(),
                    title: raw.title || '',
                    description: raw.description || '',
                    image: img
                };
            }
        } catch (e) {}

        // ✅ بناء كود تضمين فيسبوك إذا كان الرابط من فيسبوك
        let embeddedHtml = null;
        if (this.videoLink && this.videoLink.type === 'facebook' && this.videoLink.url) {
            embeddedHtml = this.buildFacebookIframe(this.videoLink.url);
        }

        const postData = {
            userId: currentUser.uid,
            userName: userData?.name || currentUser.displayName || 'مستخدم',
            userPhoto: userData?.profilePicture || currentUser.photoURL || 'user.svg',
            content,
            imageUrl,
            videoData,
            embeddedHtml,   // ✅ الحقل الجديد
            privacy,
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            likes: [],
            comments: [],
            shares: 0,
            views: 0,
            viewedBy: [],
            hasLinks: links.length > 0,
            links,
            linkPreview,
            contentType: typeof this.getContentType === 'function'
                ? this.getContentType(content, imageUrl, videoData) : 'text'
        };

        const addPromise = db.collection('posts').add(postData);
        const addSettled = addPromise.then(ref => ({ ok: true, ref }), err => ({ ok: false, err }));
        let postRef = null;

        try {
            const r = await Promise.race([
                addSettled,
                new Promise(res => setTimeout(() => res({ timeout: true }), 10000))
            ]);
            if (r.timeout) {
                postSavedLocally = true;
                if (imageUrl) addPromise.then(ref => {
                    if (window.photoManager?.registerPhoto) {
                        window.photoManager.registerPhoto(imageUrl, 'post', ref.id).catch(() => {});
                    }
                }).catch(() => {});
            } else if (r.ok) { postRef = r.ref; postSaved = true; }
            else throw r.err;
        } catch (e) {
            console.error('فشل حفظ المنشور:', e);
            this.showMessage?.('فشل نشر المنشور، تحقق من اتصالك', 'error');
            if (videoData?.type === 'direct_video' && videoData?.publicId && typeof window.deleteFromCloudinary === 'function') {
                try { await window.deleteFromCloudinary(videoData.publicId, 'video'); } catch {}
            }
            return;
        }

        if (imageUrl && postRef && window.photoManager?.registerPhoto) {
            try {
                await window.photoManager.registerPhoto(imageUrl, 'post', postRef.id);
                await Promise.all([
                    window.photoManager.loadAllPhotos?.(),
                    window.photoManager.loadUserPhotos?.()
                ]);
            } catch (e) { console.warn('registerPhoto failed:', e); }
        }

        // 🧹 تفريغ النموذج والمعاينات
        window.clearPostForm(this, 'private');

        this.showMessage?.(postSavedLocally
            ? 'تم حفظ المنشور محليًا وسيُزامن تلقائيًا ✅'
            : 'تم نشر المنشور بنجاح ✅', postSavedLocally ? 'warning' : 'success');

        if (typeof this.loadPosts === 'function') {
            try {
                const p = this.loadPosts();
                p.catch(() => {});
                await Promise.race([p, new Promise(r => setTimeout(r, 5000))]);
            } catch (e) { console.warn('loadPosts failed:', e); }
        }

        if (typeof this.updateRelatedComponents === 'function') {
            try { this.updateRelatedComponents(imageUrl, videoData, privacy); } catch {}
        }
        if (typeof this.closePostModal === 'function') {
            try { this.closePostModal(); } catch {}
        }

        // ✅ تحديث الصفحة تلقائياً عند رفع صورة أو فيديو من الجهاز
        if (imageUrl || videoFile) {
            setTimeout(() => {
                window.location.reload();
            }, 600);
        }

    } catch (e) {
        if (e.name === 'AbortError') { console.log('تم إلغاء النشر'); return; }
        console.error('Error creating post:', e);
        this.showMessage?.(postSaved || postSavedLocally
            ? 'تم النشر لكن حدث خطأ في الواجهة.'
            : 'حدث خطأ أثناء النشر: ' + (e.message || 'حاول مجددًا'),
            postSaved || postSavedLocally ? 'warning' : 'error');
    } finally {
        this._publishController = null;
        window.setPostButtonLoading(postBtn, false);
        if (typeof this.showLoading === 'function') this.showLoading(false);
        if (typeof this.hideUploadProgress === 'function') this.hideUploadProgress();
    }

    // ✅ امسح معاينة OG (الشخصية والعامة)
    ['personalLinkPreview', 'publicLinkPreview',
     'mainOgPreviewContainer', 'publicOgPreviewContainer'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.innerHTML = '';
            el.style.display = 'none';
            delete el.dataset.ogUrl;
            delete el.dataset.ogState;
        }
    });

    // ✅ امسح activeLinkPreviewData
    if (window.activeLinkPreviewData) {
        window.activeLinkPreviewData.postContent = null;
        window.activeLinkPreviewData.publicPostContent = null;
    }

    // ✅ امسح dataset.linkPreview وأعد تهيئة lastUrl
    ['postContent', 'publicPostContent'].forEach(id => {
        const ta = document.getElementById(id);
        if (ta) {
            delete ta.dataset.linkPreview;
            ta.value = '';
            if (typeof ta._resetLinkPreview === 'function') ta._resetLinkPreview();
        }
    });
}

// ✅ أضف هذه الدالة المساعدة بجانب createPost داخل نفس الكلاس
buildFacebookIframe(url) {
    const fbPlayerUrl = new URL("https://www.facebook.com");
    fbPlayerUrl.pathname = "/plugins/video.php";
    fbPlayerUrl.searchParams.set("href", url);
    fbPlayerUrl.searchParams.set("height", "315");
    fbPlayerUrl.searchParams.set("show_text", "false");
    fbPlayerUrl.searchParams.set("width", "560");

    return `
        <div style="margin: 10px 0; text-align: center;">
            <div style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; border-radius: 8px; background: #000;">
                <iframe src="${fbPlayerUrl.toString()}" 
                        style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0;"
                        scrolling="no" frameborder="0" allowfullscreen="true"
                        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                        loading="lazy"></iframe>
            </div>
        </div>
    `;
}

             async loadPosts(e = null) {
                    try {
                        const t = new URLSearchParams(window.location.search).get("uid"),
                            o = sessionStorage.getItem("currentUserId"),
                            n = e || t || o;
                        if (!n) return;
                        const i = Boolean(n && n !== o),
                            s = document.getElementById("postsFeed");
                        if (!s) return;
                        "function" == typeof watchAccountActivity && watchAccountActivity(db, n, i);
                        const r = Date.now();
                        ((s.dataset.renderId = r),
                            (s.innerHTML = this.createLoadingHTML("جاري تحميل المنشورات...")));
                        let a = db.collection("posts").where("userId", "==", n);
                        i && (a = a.where("privacy", "==", "public"));
                        const l = await a.orderBy("timestamp", "desc").limit(20).get();
                        if (s.dataset.renderId !== String(r)) return;
                        s.innerHTML = "";
                        const d = l.docs.map((e) => ({
                            id: e.id,
                            ...e.data(),
                        }));
                        if (0 === d.length) {
                            const e = i
                                ? "لا توجد منشورات عامة لهذا الصديق بعد"
                                : "ابدأ بمشاركة أول منشور لك!";
                            return void (s.innerHTML = this.createEmptyStateHTML(
                                "لا توجد منشورات",
                                e,
                            ));
                        }
                        this.loadPostsBatch(d, s, 5, r);
                    } catch (e) {
                        (console.error("Error loading posts:", e),
                            this.showErrorMessage("حدث خطأ في تحميل المنشورات"));
                    }
                }
                loadPostsBatch(e, t, o = 5, n = null) {
                    let i = 0;
                    const s = () => {
                        if (n && t.dataset.renderId !== String(n)) return;
                        const r = document.createDocumentFragment();
                        (e.slice(i, i + o).forEach((e) => {
                            const t = this.createPostElement(e, e.id);
                            r.appendChild(t);
                        }),
                            t.appendChild(r),
                            (i += o),
                            i < e.length && requestAnimationFrame(s));
                    };
                    s();
                }
createPostElement(e, t) {
    const o = document.createElement("div");
    o.className = "post";
    o.dataset.postId = t;
    o._postData = e;

    const n = e.timestamp?.toDate
            ? e.timestamp.toDate().toLocaleDateString("ar-LB", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
              })
            : "الآن",
        i =
            window.authSystem.currentUser &&
            window.authSystem.currentUser.uid === e.userId;

    let s = "";
    e.imageUrl
        ? (s = /* html */ `<img src="${e.imageUrl}" alt="صورة المنشور" class="post-image" onclick="viewImage('${e.imageUrl}', '${e.userName}')">`)
        : e.videoData &&
          (s = /* html */ `<div class="public-post-media">${this.createVideoEmbed(e.videoData)}</div>`);

    // ✅ استخراج linkPreview من بيانات المنشور أو من المحتوى
    let linkPreview = e.linkPreview;
    if (!linkPreview || !linkPreview.url) {
        const urlMatch = (e.content || '').match(/https?:\/\/[^\s"'<>]+/);
        if (urlMatch) {
            linkPreview = {
                url: urlMatch[0],
                domain: (() => { try { return new URL(urlMatch[0]).hostname.replace(/^www\./,''); } catch { return ''; } })(),
                title: '',
                description: '',
                image: ''
            };
        }
    }

    // ✅ بناء حاوية OG
    const ogHtml = linkPreview && linkPreview.url
        ? `<div class="post-og-container" data-og-state="success" style="margin:10px 0; position:relative; z-index:1;">
             ${window.buildOgContainerHTML({
                 ...linkPreview,
                 domain: linkPreview.domain || (() => { try { return new URL(linkPreview.url).hostname.replace(/^www\./,''); } catch { return ''; } })()
             })}
           </div>`
        : '<div class="post-og-container" style="margin:10px 0;"></div>';

    const r = this.processPostContent(e.content || ""),
        a =
            Array.isArray(e.likes) &&
            e.likes.includes(window.authSystem?.currentUser?.uid),
        l = e.likes?.length || 0,
        d = e.comments?.length || 0,
        c = e.shares || 0,
        u = Array.isArray(e.viewedBy) ? e.viewedBy.length : e.views || 0,
        p =
            "public" === e.privacy
                ? "🌍 عام"
                : "friends" === e.privacy
                  ? "👥 الأصدقاء"
                  : "🔒 خاص",
        m = i
            ? /* html */ `
                <button class="post-menu-btn" onclick="togglePostMenu('${t}')">
                    <img src="3-dots.svg" width="14" alt="" style="vertical-align: middle;">
                </button>
                <div class="post-menu" id="postMenu-${t}">
                    <a class="post-menu-item" onclick="editPost('${t}')">
                        <img src="svg-bank/write-content-icon.svg" width="15" alt="" style="filter: invert(53%) sepia(72%) saturate(2680%) hue-rotate(326deg) brightness(101%) contrast(96%);">
                        <span>تعديل</span>
                    </a>
                    <a class="post-menu-item" onclick="deletePost('${t}')">
                        <img src="trash-FABRICA.svg" width="15" alt="" style="filter: invert(53%) sepia(72%) saturate(2680%) hue-rotate(326deg) brightness(101%) contrast(96%);">
                        <span>حذف</span>
                    </a>
                </div>
            `
            : "";

    o.innerHTML = /* html */ `
        <div class="post-header">
            <div class="post-user">
                <img src="${e.userPhoto}" alt="صورة الملف الشخصي">
                <div>
                    <strong>${e.userName}</strong>
                    <div class="post-meta">
                        <span>${n}</span>
                        <span> • </span>
                        <span>${p}</span>
                    </div>
                </div>
            </div>
            ${m}
        </div>

        <div class="post-content" id="postContent-${t}">${r}</div>
        ${s}
        ${ogHtml}

        <div class="post-actions">
            <button class="action-btn ${a ? "liked" : ""}"
                    data-like-btn="${t}"
                    onclick="window.toggleUnifiedLike('${t}', this)"
                    style="${a ? "color:#1877f2;" : ""}">
                <img src="svg-bank/like-icon.svg" width="14" height="14" alt=""
                     style="${a ? "filter: invert(39%) sepia(93%) saturate(1850%) hue-rotate(199deg) brightness(96%) contrast(94%); opacity: 1;" : "opacity: 0.7;"} vertical-align: middle; margin-left: 6px;">
                <span>(<span data-like-count="${t}">${l}</span>)</span>
            </button>
            <button class="action-btn" onclick="window.focusUnifiedComment('${t}')">
                <img src="svg-bank/comment-icon.svg" width="14" height="14" alt=""
                     style="opacity: 0.7; vertical-align: middle; margin-left: 6px;">
                <span>(<span data-comment-count="${t}">${d}</span>)</span>
            </button>
            <button class="action-btn" onclick="window.shareUnifiedPost('${t}')">
                <img src="svg-bank/share-icon.svg" width="14" height="14" alt=""
                     style="opacity: 0.7; vertical-align: middle; margin-left: 6px;">
                <span>(<span data-share-count="${t}">${c}</span>)</span>
            </button>
            <span class="action-btn post-views" style="cursor:default;">
                <img src="svg-bank/view-icon.svg" width="14" height="14" alt=""
                     style="opacity: 0.7; vertical-align: middle; margin-left: 6px;">
                <span>(<bdi data-view-count="${t}">${u}</bdi>)</span>
            </span>
        </div>

        ${"function" == typeof renderPostCommentsSection ? renderPostCommentsSection(e, t) : ""}
    `;

    window.postViewObserver?.observe(o);
    return o;
}


               createVideoEmbed(e) {
    if (!e) return "";
    let t = "";
    "object" == typeof e && (t = e.title || e.caption || e.name || "");
    const o = String(t).replace(
            /[<>&"']/g,
            (e) =>
                ({
                    "<": "&lt;",
                    ">": "&gt;",
                    "&": "&amp;",
                    '"': "&quot;",
                    "'": "&#39;",
                })[e],
        ),
        n = o
            ? `<div class="video-title" style="padding:10px 14px;font-size:15px;font-weight:600;color:#e4e6eb;background:#242526;border-bottom:1px solid #3a3b3c;">${o}</div>`
            : "";

    // 1. الفيديو المرفوع مباشرة (Cloudinary / Direct Video)
    if ("direct_video" === e.type && e.url) {
        let t = e.url;
        /res\.cloudinary\.com/.test(t) &&
            t.includes("/video/upload/") &&
            !t.includes("q_auto") &&
            (t = t.replace(
                "/video/upload/",
                "/video/upload/q_auto,f_auto,w_1280/",
            ));
        const o =
            /res\.cloudinary\.com/.test(t) && t.includes("/video/upload/")
                ? t
                      .replace("/video/upload/", "/video/upload/so_0/")
                      .replace(/\.(mp4|webm|mov|ogg)(\?.*)?$/i, ".jpg")
                : "";
        return `
            <div class="direct-video-box" style="margin:15px 0;border-radius:12px;overflow:hidden;background:#000;">
                ${n}
                <video controls controlsList="nodownload" preload="metadata" playsinline
                       ${o ? `poster="${o}" ` : ""}
                       style="width:100%;max-height:480px;display:block;background:#000;">
                    <source src="${t}" type="video/mp4">
                    متصفحك لا يدعم تشغيل الفيديو.
                </video>
            </div>`;
    }

    // 2. فيديوهات و Reels فيسبوك
    if ("facebook" === e.type && e.url) {
        const fbPlayerUrl = new URL("https://www.facebook.com");
        fbPlayerUrl.pathname = "/plugins/video.php";
        fbPlayerUrl.searchParams.set("href", e.url);
        fbPlayerUrl.searchParams.set("show_text", "false");
        fbPlayerUrl.searchParams.set("width", "560");
        fbPlayerUrl.searchParams.set("height", "315");

        return `
            <div class="fb-video-box" style="margin:15px 0; border-radius:12px; overflow:hidden; background:#000;">
                ${n}
                <div style="position:relative; padding-bottom:56.25%; height:0; overflow:hidden;">
                    <iframe src="${fbPlayerUrl.toString()}"
                            style="position:absolute; top:0; left:0; width:100%; height:100%; border:0;"
                            scrolling="no" frameborder="0" allowfullscreen="true"
                            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                            loading="lazy"></iframe>
                </div>
            </div>`;
    }

    // 3. فيديوهات YouTube و YouTube Shorts
    return "youtube" === e.type && e.id
        ? `
<div class="yt-box" data-id="${e.id}" onclick="startYouTubeVideo(this)" style="margin:15px 0; position:relative; padding-bottom:56.25%; border-radius:12px; overflow:hidden; background:#18191a; cursor:pointer; background-image:url('https://img.youtube.com/vi/${e.id}/hqdefault.jpg'); background-size:cover; background-position:center;">
  <div style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:68px; height:48px; display:flex; align-items:center; justify-content:center;">
    <svg viewBox="0 0 68 48" style="width: 100%; height: 100%; display: block; filter: drop-shadow(0 3px 10px rgba(0,0,0,0.45));">
      <path fill="#ff0000" d="M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55 C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19 C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z"></path>
      <path fill="#ffffff" d="M 45,24 27,14 27,34"></path>
    </svg>
  </div>
</div>
    `
        : "string" == typeof e
          ? `
            <div class="direct-video-box" style="margin:15px 0;border-radius:12px;overflow:hidden;background:#000;">
                <video controls preload="metadata" playsinline style="width:100%;max-height:480px;display:block;background:#000;">
                    <source src="${e}" type="video/mp4">
                </video>
            </div>`
          : "";
}
formatPostDate(e) {
    if (!e) return "الآن";
    try {
        return (e.toDate ? e.toDate() : new Date(e)).toLocaleDateString("ar-LB", {
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch (e) {
        return "الآن";
    }
}

                getPrivacyIcon(e) {
                    switch (e) {
                        case "public":
                            return "🌍";
                        case "private":
                            return "🔒";
                        default:
                            return "👤";
                    }
                }
                getPrivacyText(e) {
                    switch (e) {
                        case "public":
                            return "عام";
                        case "private":
                            return "خاص";
                        default:
                            return "شخصي";
                    }
                }
               async deletePost(postId) {
    if (!postId) return;
    if (!confirm("هل أنت متأكد من حذف هذا المنشور؟")) return;

    try {
        const postRef = db.collection("posts").doc(postId);

        // ===== 1. قراءة بيانات المنشور أولًا (للحصول على publicIds) =====
        let postData = null;
        try {
            const docSnap = await Promise.race([
                postRef.get(),
                new Promise((_, reject) =>
                    setTimeout(() => reject(new Error("GET_TIMEOUT")), 8000)
                )
            ]);
            if (docSnap.exists) postData = docSnap.data();
        } catch (e) {
            console.warn("فشل قراءة بيانات المنشور قبل الحذف:", e);
        }

        // ===== 2. حذف الفيديو من Cloudinary (resource_type: video) =====
        if (
            postData?.videoData?.type === "direct_video" &&
            postData?.videoData?.publicId
        ) {
            try {
                if (typeof window.deleteFromCloudinary === "function") {
                    await window.deleteFromCloudinary(
                        postData.videoData.publicId,
                        "video"
                    );
                } else {
                    console.warn(
                        "⚠️ window.deleteFromCloudinary غير متوفرة — الفيديو لن يُحذف من Cloudinary"
                    );
                }
            } catch (e) {
                console.warn("فشل حذف الفيديو من Cloudinary:", e);
            }
        }

        // ===== 3. حذف الصورة من Cloudinary (resource_type: image) =====
        if (postData?.imageUrl) {
            try {
                // استخدم publicId المحفوظ، أو استخرجه من الرابط
                const publicId =
                    postData.imagePublicId ||
                    (typeof this._extractCloudinaryPublicId === "function"
                        ? this._extractCloudinaryPublicId(postData.imageUrl)
                        : null);
                if (publicId && typeof window.deleteFromCloudinary === "function") {
                    await window.deleteFromCloudinary(publicId, "image");
                }
            } catch (e) {
                console.warn("فشل حذف الصورة من Cloudinary:", e);
            }
        }

        // ===== 4. حذف وثيقة المنشور من Firestore =====
        await postRef.delete();

        this.showMessage?.("تم حذف المنشور بنجاح", "success");

        // ===== 5. إعادة تحميل المنشورات =====
        if (typeof this.loadPosts === "function") {
            try {
                const loadPromise = this.loadPosts();
                loadPromise.catch(() => {});
                await Promise.race([
                    loadPromise,
                    new Promise((resolve) => setTimeout(resolve, 5000))
                ]);
            } catch (e) {
                console.warn("فشل تحميل المنشورات بعد الحذف:", e);
            }
        }
    } catch (e) {
        console.error("Error deleting post:", e);
        this.showMessage?.("حدث خطأ أثناء حذف المنشور", "error");
    }
}

// دالة مساعدة لاستخراج publicId من رابط Cloudinary
_extractCloudinaryPublicId(url) {
    if (!url || typeof url !== "string") return null;
    // مثال: https://res.cloudinary.com/<cloud>/image/upload/v123456/folder/name.jpg
    const match = url.match(
        /\/upload\/(?:v\d+\/)?(.+?)(?:\.[a-z0-9]+)?(?:\?|$)/i
    );
    return match ? match[1] : null;
}
                deleteConfirmedPost() {
                    (this.postToDelete &&
                        (this.deletePost(this.postToDelete), (this.postToDelete = null)),
                        this.closeConfirmModal());
                }
                showMessage(e, t) {
                    const o = document.createElement("div");
                    ((o.className = `upload-status ${t}`),
                        (o.textContent = e),
                        o.setAttribute("role", "alert"),
                        document.body.appendChild(o),
                        setTimeout(() => {
                            (o.classList.add("fade-out"), setTimeout(() => o.remove(), 300));
                        }, 3e3));
                }
                showLoading(e) {
                    const t = document.querySelector('#createPostModal button[type="submit"]');
                    t &&
                        (e
                            ? ((t.innerHTML =
                                  '<i class="fas fa-spinner fa-spin"></i> جاري النشر...'),
                              (t.disabled = !0))
                            : ((t.innerHTML = "نشر"), (t.disabled = !1)));
                }
                cancelPublish() {
                    this._publishController &&
                        (this._publishController.abort(),
                        (this._publishController = null),
                        this.showMessage("تم إلغاء النشر", "info"));
                }
                resetPostForm() {
                    ((this.postContent.value = ""), this.removePostImage(), this.removeVideoLink());
                    const e = document.getElementById("videoFileInput");
                    e && (e.value = "");
                }
                updateRelatedComponents(e, t, o) {
                    (t &&
                        "videos" === window.pageManager?.currentPage &&
                        window.pageManager.loadVideosPage?.(),
                        "public" === o &&
                            window.publicPostsManager &&
                            setTimeout(() => {
                                window.publicPostsManager.loadPublicPosts?.(!0);
                            }, 1e3));
                }
                closePostModal() {
                    const e = document.getElementById("createPostModal");
                    e && "block" === e.style.display && (e.style.display = "none");
                }
                closeConfirmModal() {
                    const e = document.getElementById("confirmModal");
                    e && (e.style.display = "none");
                }
createEmptyStateHTML(e, t) {
    return `<div class="empty-state"><div class="empty-state-icon"><img src="svg-bank/comment-icon.svg.com" width="18" height="18" alt="" style="opacity: 0.7; vertical-align: middle;"></div><h3>${e}</h3><p>${t}</p></div>`;
}
createLoadingHTML(e) {
    return `<div class="loading-state"><div class="spinner"></div><p>${e}</p></div>`;
}
showErrorMessage(e) {
    const t = document.getElementById("postsFeed");
    t &&
        (t.innerHTML = `<div class="error-state"><i class="fas fa-exclamation-triangle"></i><p>${e}</p><button onclick="window.postManager.loadPosts()" class="retry-btn"><i class="fas fa-redo"></i> إعادة المحاولة</button></div>`);
}
}


 
async function generateCloudinarySignature(stringToSign) {
    const msgBuffer = new TextEncoder().encode(stringToSign);
    const hashBuffer = await crypto.subtle.digest("SHA-1", msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

window.deleteFromCloudinary = async function (options) {
  const payload = typeof options === "string"
    ? { publicId: options }
    : {
        publicId:     options?.publicId,
        mediaUrl:     options?.url || options?.mediaUrl,
        resourceType: options?.resourceType
      };

  // استخراج publicId/resourceType من الرابط عند الحاجة
  if (payload.mediaUrl && (!payload.publicId || !payload.resourceType)) {
    const parsed = parseCloudinaryUrl(payload.mediaUrl);
    payload.publicId     = payload.publicId     || parsed.publicId;
    payload.resourceType = payload.resourceType || parsed.resourceType;
  }

  if (!payload.publicId) {
    return { ok: false, error: "publicId مطلوب" };
  }

  // توكن Firebase
  const user = (typeof firebase !== "undefined" && firebase.auth)
    ? firebase.auth().currentUser
    : null;

  let token = null;
  if (user) {
    try { token = await user.getIdToken(); } catch (_) { /* نكمل */ }
  }
  if (!token) {
    return { ok: false, error: "غير مسجل الدخول — يجب تسجيل الدخول أولاً" };
  }

  const endpoint = "https://fragrant-limit-666c.lifenasser85.workers.dev/delete-media";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    // بعض الحالات (401/403/500) قد لا تُرجع JSON
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      return await res.json();
    }
    return { ok: false, error: "استجابة غير متوقعة (" + res.status + ")" };
  } catch (e) {
    if (e && e.name === "AbortError") {
      return { ok: false, error: "انتهت المهلة — حاول مجدداً" };
    }
    return { ok: false, error: e?.message || String(e) };
  } finally {
    clearTimeout(timer);
  }
};

function parseCloudinaryUrl(url) {
  if (!url || typeof url !== "string") return { publicId: null, resourceType: null };

  const clean = url.split("?")[0].split("#")[0];

  // نوع المورد
  const typeMatch = clean.match(/\/(image|video|raw|auto)\/upload\//);
  let resourceType = typeMatch ? typeMatch[1] : null;
  if (resourceType === "auto") resourceType = "image"; // Cloudinary يتطلب نوعاً محدداً للحذف

  const parts = clean.split("/upload/");
  if (parts.length < 2) return { publicId: null, resourceType };

  // 1) احذف الإصدار إن وُجد مباشرة بعد /upload/
  let rest = parts[1].replace(/^v\d+\//, "");

  // 2) احذف مقاطع التحويلات من البداية فقط
  //    نستخدم قائمة مفاتيح Cloudinary المعروفة لتجنب حذف مجلد اسمه "my_folder"
  const TX_KEY = /^(?:w|h|c|q|f|ar|dpr|g|e|t|o|z|a|b|bo|co|du|fl|fn|ki|pg|r|u|vc|vs|x|y|ac|af|br|cs|dl|dn|eo|fps|so|sp|k)_/i;
  const segs = rest.split("/");
  while (segs.length > 1 && TX_KEY.test(segs[0])) segs.shift();
  rest = segs.join("/");

  // 3) احذف الامتداد النهائي (.jpg, .png, .mp4, .webp, ...)
  const publicId = rest.replace(/\.[^/.]+$/, "") || null;

  return { publicId, resourceType };
}
            class PhotoManager {
                constructor() {
                    this.init();
                }
                init() {
                    this.setupEventListeners();
                }
                setupEventListeners() {}
                resetProfilePictureUI() {
                    [
                        "headerProfilePic",
                        "mainProfilePic",
                        "postProfilePic",
                        "publicPostProfilePic",
                    ].forEach((e) => {
                        const t = document.getElementById(e);
                        t && (t.src = "user.svg");
                    });
                }
                resetCoverPictureUI() {
                    const e = document.getElementById("coverPhoto");
                    e && (e.style.backgroundImage = "");
                    const t = document.getElementById("removeCoverBtn");
                    t && (t.style.display = "none");
                }
                stripTimestamp(e) {
                    return e && "string" == typeof e
                        ? e.replace(/([?&])t=\d+(&|$)/, (e, t, o) => ("&" === o ? t : ""))
                        : "";
                }
                createPhotoRecord(e, t = "post", o = null) {
                    const n = this.stripTimestamp(e);
                    return {
                        id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                        url: n,
                        type: t,
                        postId: o || null,
                        createdAt: new Date().toISOString(),
                    };
                }
                normalizePhotoRecord(e) {
                    if (!e) return null;
                    if ("string" == typeof e) {
                        const t = this.stripTimestamp(e);
                        return t
                            ? {
                                  id: null,
                                  url: t,
                                  type: "post",
                                  postId: null,
                                  createdAt: null,
                              }
                            : null;
                    }
                    const t = this.stripTimestamp(e.url);
                    return t
                        ? {
                              id: e.id || null,
                              url: t,
                              type: e.type || "post",
                              postId: e.postId || null,
                              createdAt: e.createdAt || null,
                          }
                        : null;
                }
                getAllPhotoRecords() {
                    const e = window.authSystem?.getUserData?.();
                    if (!e) return [];
                    const t = [],
                        o = new Set();
                    if (
                        ((e.photos || []).forEach((e) => {
                            const n = this.normalizePhotoRecord(e);
                            n && !o.has(n.url) && (o.add(n.url), t.push(n));
                        }),
                        e.coverPicture)
                    ) {
                        const n = this.stripTimestamp(e.coverPicture);
                        n &&
                            !o.has(n) &&
                            (o.add(n),
                            t.push({
                                id: null,
                                url: n,
                                type: "cover",
                                postId: null,
                                createdAt: null,
                            }));
                    }
                    if (e.profilePicture) {
                        const n = this.stripTimestamp(e.profilePicture);
                        n &&
                            !o.has(n) &&
                            (o.add(n),
                            t.push({
                                id: null,
                                url: n,
                                type: "profile",
                                postId: null,
                                createdAt: null,
                            }));
                    }
                    return t;
                }
                async registerPhoto(e, t = "post", o = null) {
                    if (!e || !window.authSystem?.currentUser) return null;
                    const n = window.authSystem.getUserData();
                    if (!n) return null;
                    const i = this.createPhotoRecord(e, t, o);
                    if (!i.url) return null;
                    const s = (n.photos || [])
                        .map((e) => this.normalizePhotoRecord(e))
                        .filter(Boolean);
                    if (s.some((e) => e.url === i.url)) return i;
                    const r = [i, ...s].slice(0, 50);
                    n.photos = r;
                    try {
                        await db.collection("users").doc(window.authSystem.currentUser.uid).update({
                            photos: r,
                        });
                    } catch (e) {
                        console.warn("registerPhoto: تعذر الحفظ في Firestore", e);
                    }
                    return (
                        "function" == typeof window.authSystem.saveUserData &&
                            window.authSystem.saveUserData(n),
                        i
                    );
                }
              async deletePhotoRecord(record) {
        if (!record?.url) return;

        const label =
            record.type === 'profile' ? 'الصورة الشخصية'
            : record.type === 'cover' ? 'صورة الغلاف'
            : 'هذه الصورة من المنشور';

        const msg =
            record.type === 'post'
                ? `هل تريد حذف هذه الصورة؟\nملاحظة: سيتم حذف الصورة من المنشور، وليس المنشور نفسه.`
                : `هل أنت متأكد من حذف ${label}؟`;

        if (!confirm(msg)) return;

        const user = window.authSystem?.currentUser;
        if (!user) return;

        const userData = window.authSystem.getUserData();
        if (!userData) return;

        const cleanUrl = this.stripTimestamp(record.url);

        userData.photos = (userData.photos || []).filter(p => {
            const u = typeof p === 'string' ? p : p.url;
            return this.stripTimestamp(u) !== cleanUrl;
        });

        const update = { photos: userData.photos };

        if (record.type === 'cover' && this.stripTimestamp(userData.coverPicture) === cleanUrl) {
            update.coverPicture = '';
            userData.coverPicture = '';
            this.resetCoverPictureUI();
        }

        if (record.type === 'profile' && this.stripTimestamp(userData.profilePicture) === cleanUrl) {
            update.profilePicture = '';
            userData.profilePicture = '';
            this.resetProfilePictureUI();
            user.updateProfile({ photoURL: '' }).catch(() => {});
        }

        if (record.type === 'post' && record.postId) {
            try {
                const postRef = db.collection('posts').doc(record.postId);
                const postSnap = await postRef.get();
                if (postSnap.exists && postSnap.data().userId === user.uid) {
                    await postRef.update({ imageUrl: null });
                }
            } catch (e) {
                console.warn('تعذر حذف صورة المنشور من Firestore:', e);
            }
        }

        // حذف الصورة من Cloudinary تلقائياً
        if (cleanUrl && cleanUrl.includes('cloudinary.com') && typeof window.deleteFromCloudinary === 'function') {
            window.deleteFromCloudinary({
                url: cleanUrl,
                publicId: record.publicId || '',
                resourceType: 'image'
            }).catch(() => {});
        }

        try {
            await db.collection('users').doc(user.uid).update(update);
        } catch (e) {
            console.warn('تعذر تحديث userData في Firestore:', e);
        }

        if (typeof window.authSystem.saveUserData === 'function') {
            window.authSystem.saveUserData(userData);
        }

        this.showMessage('تم حذف الصورة بنجاح', 'success');

        this.loadAllPhotos();
        this.loadUserPhotos();
    }


               async loadAllPhotos() {
                    const e = document.getElementById("photosGrid");
                    if (!e) return;
                    const t = this.getAllPhotoRecords();
                    0 !== t.length
                        ? ((e.innerHTML = ""),
                          t.forEach((t) => {
                              const o = document.createElement("div");
                              ((o.className = "photo-card"), (o.style.position = "relative"));
                              const n = document.createElement("img");
                              ((n.className = "lazyload"),
                                  n.setAttribute("data-src", t.url),
                                  (n.alt =
                                      "cover" === t.type
                                          ? "صورة الغلاف"
                                          : "profile" === t.type
                                            ? "الصورة الشخصية"
                                            : "صورة منشور"),
                                  Object.assign(n.style, {
                                      width: "100%",
                                      height: "200px",
                                      objectFit: "cover",
                                      borderRadius: "8px",
                                      cursor: "pointer",
                                  }),
                                  (n.onclick = () => window.open(t.url, "_blank")));
                              const i = document.createElement("span");
                              ((i.textContent =
                                  "cover" === t.type
                                      ? "غلاف"
                                      : "profile" === t.type
                                        ? "شخصية"
                                        : "منشور"),
                                  Object.assign(i.style, {
                                      position: "absolute",
                                      top: "10px",
                                      left: "10px",
                                      background: "rgba(24,119,242,0.9)",
                                      color: "#fff",
                                      fontSize: "11px",
                                      padding: "3px 8px",
                                      borderRadius: "10px",
                                      pointerEvents: "none",
                                  }));
                              const s = document.createElement("button");
                              ((s.className = "delete-photo-btn"),
                                  (s.innerHTML =
                                      '<img src="trash-FABRICA.svg" width="15" alt="" style="filter: invert(53%) sepia(72%) saturate(2680%) hue-rotate(326deg) brightness(101%) contrast(96%);">'),
                                  (s.title = "حذف الصورة"),
                                  Object.assign(s.style, {
                                      position: "absolute",
                                      top: "10px",
                                      right: "10px",
                                      background: "rgba(255, 68, 68, 0.15)",
                                      color: "white",
                                      border: "none",
                                      borderRadius: "50%",
                                      width: "32px",
                                      height: "32px",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      cursor: "pointer",
                                      opacity: "0",
                                      transition: "opacity 0.3s",
                                  }),
                                  (s.onclick = (e) => {
                                      (e.stopPropagation(), this.deletePhotoRecord(t));
                                  }),
                                  o.appendChild(n),
                                  o.appendChild(i),
                                  o.appendChild(s),
                                  o.addEventListener("mouseenter", () => {
                                      s.style.opacity = "1";
                                  }),
                                  o.addEventListener("mouseleave", () => {
                                      s.style.opacity = "0";
                                  }),
                                  e.appendChild(o),
                                  window.lazyLoader
                                      ? window.lazyLoader.observe(n)
                                      : (n.src = t.url));
                        }))
                        : (e.innerHTML =
                              '<div style="text-align:center; padding:50px 20px; color:#65676b;"><svg style="width:60px; height:60px; color:#e4e6eb; margin-bottom:20px;"><use href="#images-icon"/></svg><p style="font-size:18px; margin-bottom:10px;">لا توجد صور بعد</p><p>ابدأ برفع صورة شخصية أو غلاف أو منشور بصورة!</p></div>');
                }

                async loadUserPhotos() {
                    const e = document.getElementById("userPhotos");
                    if (!e) return;
                    const t = this.getAllPhotoRecords().slice(0, 6);
                    0 !== t.length
                        ? ((e.innerHTML = ""),
                          t.forEach((t) => {
                              const o = document.createElement("img");
                              ((o.className = "lazyload"),
                                  o.setAttribute("data-src", t.url),
                                  (o.alt = "صورة"),
                                  (o.style.cursor = "pointer"),
                                  (o.onclick = () => window.open(t.url, "_blank")),
                                  window.lazyLoader
                                      ? window.lazyLoader.observe(o)
                                      : (o.src = t.url),
                                  e.appendChild(o));
                          }))
                        : (e.innerHTML =
                              '<p style="color:#65676b; text-align:center; padding:20px;">لا توجد صور</p>');
                }
                async loadSavedPhotosForPicker(e = "cover") {
                    const t = document.getElementById("savedCoversGallery");
                    if (!t) return;
                    t.innerHTML =
                        '<p style="grid-column:1/-1; text-align:center;">جاري تحميل صورك...</p>';
                    const o = this.getAllPhotoRecords();
                    ((t.innerHTML = ""),
                        0 !== o.length
                            ? o.forEach((o) => {
                                  const n = document.createElement("img");
                                  ((n.src = o.url),
                                      (n.alt = "صورة محفوظة"),
                                      (n.style.cssText =
                                          "width:100%; height:90px; object-fit:cover; border-radius:6px; cursor:pointer; border:2px solid transparent; transition:0.2s;"),
                                      (n.onmouseover = () => (n.style.borderColor = "#1877f2")),
                                      (n.onmouseout = () => (n.style.borderColor = "transparent")),
                                      (n.onclick = async () => {
                                          if (!this.isUploadingPhoto)
                                              if (navigator.onLine) {
                                                  ((this.isUploadingPhoto = !0),
                                                      (t.style.opacity = "0.5"),
                                                      (t.style.pointerEvents = "none"),
                                                      this.showMessage(
                                                          "جاري تحديث الصورة...",
                                                          "info",
                                                      ));
                                                  try {
                                                      await window.authSystem.applyPhotoUpdate(
                                                          o.url,
                                                          e,
                                                          !1,
                                                      );
                                                      const t =
                                                          document.getElementById(
                                                              "coverOptionsModal",
                                                          );
                                                      t && (t.style.display = "none");
                                                  } catch (e) {
                                                      window.authSystem.handlePhotoError(e);
                                                  } finally {
                                                      ((this.isUploadingPhoto = !1),
                                                          (t.style.opacity = "1"),
                                                          (t.style.pointerEvents = "auto"));
                                                  }
                                              } else
                                                  this.showMessage(
                                                      "لا يوجد اتصال بالإنترنت.",
                                                      "error",
                                                  );
                                      }),
                                      t.appendChild(n));
                              })
                            : (t.innerHTML =
                                  '<p style="grid-column:1/-1; color:#888; text-align:center;">لا توجد صور محفوظة بعد. ارفع صورة أولاً.</p>'));
                }
                showMessage(e, t = "info") {
                    const o = document.createElement("div");
                    ((o.className = `upload-status ${t}`),
                        (o.textContent = e),
                        document.body.appendChild(o),
                        setTimeout(() => o.remove(), 3e3));
                }
            }
            class PageManager {
                constructor() {
                    ((this.currentPage = "posts"),
                        (this.editingPostId = null),
                        (this.publicPostsManager = new PublicPostsManager()),
                        this.init());
                }
                init() {
                    (this.setupEventListeners(), this.showPage("posts"));
                }
                setupEventListeners() {
                    (document.querySelectorAll(".nav-item").forEach((e) => {
                        e.addEventListener("click", (e) => {
                            e.preventDefault();
                            const t = e.currentTarget,
                                o = t.dataset.page;
                            o &&
                                (this.showPage(o),
                                document.querySelectorAll(".nav-item").forEach((e) => {
                                    e.classList.remove("active");
                                }),
                                t.classList.add("active"));
                        });
                    }),
                        document.getElementById("confirmModal")?.addEventListener("click", (e) => {
                            e.target === document.getElementById("confirmModal") &&
                                this.closeConfirmModal();
                        }),
                        document.getElementById("editModal")?.addEventListener("click", (e) => {
                            e.target === document.getElementById("editModal") &&
                                this.closeEditModal();
                        }),
                        document.addEventListener("click", (e) => {
                            e.target.closest(".post-menu-btn") ||
                                e.target.closest(".post-menu") ||
                                document.querySelectorAll(".post-menu").forEach((e) => {
                                    e.classList.remove("active");
                                });
                        }));
                }
                showPage(e) {
                    document.querySelectorAll(".page-content").forEach((e) => {
                        (e.classList.remove("active"), (e.style.display = "none"));
                    });
                    const t = document.getElementById("postsFeed"),
                        o = document.querySelector(".create-post");
                    switch ((t && (t.style.display = "none"), o && (o.style.display = "none"), e)) {
                        case "posts":
                            (t && ((t.style.display = "block"), t.classList.add("active")),
                                o && (o.style.display = "block"),
                                window.postManager && window.postManager.loadPosts());
                            break;
                        case "public": {
                            const e = document.getElementById("publicPage");
                            if (e) {
                                ((e.style.display = "block"), e.classList.add("active"));
                                try {
                                    this.publicPostsManager?.loadPublicPosts &&
                                        this.publicPostsManager.loadPublicPosts(!0);
                                } catch (e) {
                                    console.warn("loadPublicPosts:", e);
                                }
                                try {
                                    const e = window.authSystem?.getUserData?.();
                                    if (e) {
                                        const t = document.getElementById("publicPostUserName"),
                                            o = document.getElementById("publicPostProfilePic");
                                        (t && (t.textContent = e.name || "مستخدم"),
                                            o && (o.src = e.profilePicture || "user.svg"));
                                    }
                                } catch (e) {
                                    console.warn("public header:", e);
                                }
                            }
                            break;
                        }
                        case "about": {
                            const e = document.getElementById("aboutPage");
                            e &&
                                ((e.style.display = "block"),
                                e.classList.add("active"),
                                this.loadAboutInfo());
                            break;
                        }
                        case "photos": {
                            const e = document.getElementById("photosPage");
                            e && ((e.style.display = "block"), e.classList.add("active"));
                            break;
                        }
                        case "videos": {
                            const e = document.getElementById("videosPage");
                            e &&
                                ((e.style.display = "block"),
                                e.classList.add("active"),
                                this.loadVideosPage());
                            break;
                        }
                    }
                    this.currentPage = e;
                }
                async loadAboutInfo() {
                    try {
                        const e = window.authSystem?.currentUser;
                        if (!e) return;
                        const t = window.authSystem.getUserData();
                        t &&
                            ((document.getElementById("aboutName").textContent =
                                t.name || "لم يتم التحديد"),
                            (document.getElementById("aboutJob").textContent =
                                t.job || "لم يتم التحديد"),
                            (document.getElementById("aboutEducation").textContent =
                                t.education || "لم يتم التحديد"),
                            (document.getElementById("aboutLocation").textContent =
                                t.location || "لم يتم التحديد"));
                    } catch (e) {
                        console.error("Error loading about info:", e);
                    }
                }
                async loadVideosPage() {
                    const e = document.getElementById("videosGrid");
                    if (e)
                        try {
                            e.innerHTML =
                                '<p style="text-align: center; padding: 40px; color: #65676b;">جاري تحميل الفيديوهات...</p>';
                            let t = [];
                            const o =
                                window.authSystem && window.authSystem.currentUser
                                    ? window.authSystem.currentUser.uid
                                    : null;
                            if (o)
                                try {
                                    const e = await db
                                            .collection("posts")
                                            .where("userId", "==", o)
                                            .get(),
                                        n = [];
                                    (e.forEach((e) => {
                                        const t = e.data();
                                        if (!t.videoData) return;
                                        const i = Array.isArray(t.likes) ? t.likes : [];
                                        let s = "";
                                        if (
                                            t.videoData.url &&
                                            ("direct" === t.videoData.type ||
                                                "direct_video" === t.videoData.type)
                                        )
                                            try {
                                                const e = t.videoData.url.split("/"),
                                                    o = e[e.length - 1].split("?")[0];
                                                s = decodeURIComponent(o)
                                                    .replace(/\.[^/.]+$/, "")
                                                    .replace(/[_-]/g, " ");
                                            } catch (e) {
                                                s = "";
                                            }
                                        let r = t.videoData.title || t.videoData.name || "";
                                        (!r &&
                                            t.content &&
                                            (r =
                                                t.content.length > 60
                                                    ? t.content.substring(0, 60) + "..."
                                                    : t.content),
                                            !r && s && (r = s),
                                            r || (r = "جاري جلب العنوان..."));
                                        const a = t.content || t.videoData.description || "",
                                            l = Boolean(
                                                t.videoData.title ||
                                                t.videoData.name ||
                                                t.content ||
                                                s,
                                            );
                                        n.push({
                                            ...t.videoData,
                                            postId: e.id,
                                            title: r,
                                            description: a,
                                            hasCustomTitle: l,
                                            timestamp: t.timestamp,
                                            likesCount: i.length,
                                            isLiked: i.includes(o),
                                            sharesCount: t.shares || 0,
                                        });
                                    }),
                                        n.sort((e, t) => {
                                            const o =
                                                e.timestamp && e.timestamp.toDate
                                                    ? e.timestamp.toDate()
                                                    : new Date(e.timestamp || 0);
                                            return (
                                                (t.timestamp && t.timestamp.toDate
                                                    ? t.timestamp.toDate()
                                                    : new Date(t.timestamp || 0)) - o
                                            );
                                        }),
                                        (t = n));
                                } catch (e) {
                                    console.error("Error loading user videos:", e);
                                }
                            const n = [
                                    {
                                        title: "ما للقوافي في حضرت امام علي خشعت",
                                        description:
                                            "قصيدة في مدح الإمام علي عليه السلام - كلمات أحمد ناصر الدين",
                                        youtubeId: "yzc3XquczwE",
                                        type: "youtube",
                                        url: "https://youtu.be/yzc3XquczwE",
                                        hasCustomTitle: !0,
                                    },
                                    {
                                        title: "Le Guide Arabe-The Arab Directory نُسْخَةٌ نَادِرَةٌ لِعَامِ ١٩٦٥: كِتَابُ الدَّلِيلُ الْعَرَبِيُّ",
                                        description:
                                            "إصدار تراثي نادر يوثق الحركة التجارية والصناعية والاقتصادية في العالم العربي عام ١٩٦٥. طُبع في بيروت - لبنان (دار Inter-Union) بثلاث لغات (العربية، الفرنسية، الإنجليزية).",
                                        youtubeId: "hQ1HYs9GNdc",
                                        type: "youtube",
                                        url: "https://youtu.be/hQ1HYs9GNdc",
                                        hasCustomTitle: !0,
                                    },
                                ],
                                i = t.length > 0 ? t : n;
                            ((e.innerHTML = ""),
                                i.forEach((t) => {
                                    const o = document.createElement("div");
                                    o.className = "video-card";
                                    let n = "";
                                    const i =
                                            t.type ||
                                            (t.youtubeId
                                                ? "youtube"
                                                : t.url
                                                  ? "direct_video"
                                                  : null),
s = t.postId
    ? /* html */ `
                <button class="delete-video-btn" onclick="deleteVideo('${t.postId}', this)" title="حذف الفيديو">
                    <svg viewBox="0 0 24 24" width="20" height="20">
                        <path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/>
                    </svg>
                </button>`
    : "";
if ("youtube" === i || t.youtubeId) {
    n = /* html */ `
                    <div class="video-container" style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; border-radius: 12px;">
                        ${s}
                        <iframe src="https://www.youtube-nocookie.com/embed/${t.youtubeId || t.id}"
                                style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0;"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                referrerpolicy="strict-origin-when-cross-origin"
                                allowfullscreen></iframe>
                    </div>`;
} else if (("direct_video" !== i && "direct" !== i) || !t.url)
    n = /* html */ `
                    <div class="video-container" style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; border-radius: 12px; background: #f0f2f5;">
                        ${s}
                        <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center;">
                            <svg class="static-icon" viewBox="0 0 24 24" style="font-size: 48px; color: #65676b;">
                                <path fill="currentColor" d="M17,10.5V7A1,1 0 0,0 16,6H4A1,1 0 0,0 3,7V17A1,1 0 0,0 4,18H16A1,1 0 0,0 17,17V13.5L21,17.5V6.5L17,10.5Z"/>
                            </svg>
                            <p style="margin-top: 10px; color: #1c1e21;">رابط فيديو</p>
                        </div>
                    </div>`;
else {
    const e = t.url.includes("/video/upload/")
        ? t.url
              .replace("/video/upload/", "/video/upload/so_0/")
              .replace(/\.(mp4|webm|mov)$/i, ".jpg")
        : "";
    n = /* html */ `
                    <div class="video-container" style="position: relative; margin: 15px 0; border-radius: 12px; overflow: hidden; background: #000;">
                        ${s}
                        <video controls controlsList="nodownload" preload="metadata" playsinline
                               ${e ? `poster="${e}"/* html */ ` : ""}
                               style="width: 100%; max-height: 400px; display: block; border-radius: 12px; background: #000;">
                            <source src="${t.url}" type="video/mp4">
                            متصفحك لا يدعم تشغيل الفيديو.
                        </video>
                    </div>`;
}
const r = t.isLiked ? "color: #1877f2; font-weight: bold;" : "",
    a = t.isLiked ? "liked" : "",
    l = t.likesCount > 0 ? "(" + t.likesCount + ")" : "",
    d = t.sharesCount > 0 ? "(" + t.sharesCount + ")" : "";
o.innerHTML = /* html */ `
                ${n}
                <div style="padding: 15px; background: white; position: relative;">
                    <h4 style="margin: 0 0 10px 0; color: #1c1e21;">${t.title}</h4>
                    <p style="color: #65676b; font-size: 14px; margin: 0 0 15px 0;">${t.description}</p>

                    <div class="video-actions">
                        <button class="video-like-btn ${a}" style="${r}">
                            <svg class="static-icon" viewBox="0 0 24 24">
                                <path fill="currentColor" d="M23,10C23,8.89 22.1,8 21,8H14.68L15.64,3.43C15.66,3.33 15.67,3.22 15.67,3.11C15.67,2.7 15.5,2.32 15.23,2.05L14.17,1L7.59,7.58C7.22,7.95 7,8.45 7,9V19A2,2 0 0,0 9,21H18C18.83,21 19.54,20.5 19.84,19.78L22.86,12.73C22.95,12.5 23,12.26 23,12V10M1,21H5V9H1V21Z"/>
                            </svg> أعجبني <span class="v-like-count">${l}</span>
                        </button>
                        <button class="video-share-btn">
                            <svg class="static-icon" viewBox="0 0 24 24">
                                <path fill="currentColor" d="M18,16.08C17.24,16.08 16.56,16.38 16.04,16.85L8.91,12.7C8.96,12.47 9,12.24 9,12C9,11.76 8.96,11.53 8.91,11.3L15.96,7.19C16.5,7.69 17.21,8 18,8A3,3 0 0,0 21,5A3,3 0 0,0 18,2A3,3 0 0,0 15,5C15,5.24 15.04,5.47 15.09,5.7L8.04,9.81C7.5,9.31 6.79,9 6,9A3,3 0 0,0 3,12A3,3 0 0,0 6,15C6.79,15 7.5,14.69 8.04,14.19L15.16,18.34C15.11,18.55 15.08,18.77 15.08,19C15.08,20.61 16.39,21.91 18,21.91C19.61,21.91 20.92,20.61 20.92,19A2.92,2.92 0 0,0 18,16.08Z"/>
                            </svg> مشاركة <span class="v-share-count">${d}</span>
                        </button>
                    </div>
                </div>
            `;

                                    const c = o.querySelector(".video-like-btn"),
                                        u = o.querySelector(".video-share-btn");
                                    if (
                                        (c.addEventListener("click", async () => {
                                            if (!t.postId)
                                                return void alert(
                                                    "لا يمكن الإعجاب بالفيديو الافتراضي",
                                                );
                                            if ("function" == typeof window.likePost)
                                                try {
                                                    await window.likePost(t.postId);
                                                } catch (e) {
                                                    return void console.error("likePost error:", e);
                                                }
                                            const e = c.querySelector(".v-like-count");
                                            let o =
                                                parseInt(e.textContent.replace(/\D/g, ""), 10) || 0;
                                            (c.classList.contains("liked")
                                                ? (c.classList.remove("liked"),
                                                  (c.style.color = ""),
                                                  (c.style.fontWeight = ""),
                                                  (o = Math.max(0, o - 1)))
                                                : (c.classList.add("liked"),
                                                  (c.style.color = "#1877f2"),
                                                  (c.style.fontWeight = "bold"),
                                                  (o += 1)),
                                                (e.textContent = o > 0 ? "(" + o + ")" : ""));
                                        }),
                                        u.addEventListener("click", async () => {
                                            if (!t.postId) {
                                                if (t.url)
                                                    try {
                                                        (await navigator.clipboard.writeText(t.url),
                                                            alert("تم نسخ رابط الفيديو!"));
                                                    } catch (e) {
                                                        alert("الرابط: " + t.url);
                                                    }
                                                return;
                                            }
                                            "function" == typeof window.shareUnifiedPost
                                                ? await window.shareUnifiedPost(t.postId)
                                                : "function" == typeof window.sharePost &&
                                                  (await window.sharePost(t.postId));
                                            const e = u.querySelector(".v-share-count"),
                                                o =
                                                    (parseInt(
                                                        e.textContent.replace(/\D/g, ""),
                                                        10,
                                                    ) || 0) + 1;
                                            e.textContent = "(" + o + ")";
                                        }),
                                        e.appendChild(o),
                                        !t.hasCustomTitle && ("youtube" === t.type || t.youtubeId))
                                    ) {
                                        const e = t.youtubeId || t.id,
                                            n = o.querySelector("h4");
                                        fetch(
                                            `https://noembed.com/embed?url=https://www.youtube.com/watch?v=${e}`,
                                        )
                                            .then((e) => e.json())
                                            .then((e) => {
                                                e && e.title && n
                                                    ? (n.textContent = e.title)
                                                    : n && (n.textContent = "فيديو يوتيوب");
                                            })
                                            .catch(() => {
                                                n && (n.textContent = "فيديو يوتيوب");
                                            });
                                    }
                                }));
                        } catch (t) {
                            (console.error("Error loading videos page:", t),
                                (e.innerHTML =
                                    '<p style="text-align: center; padding: 40px; color: #e41e3f;">حدث خطأ أثناء تحميل الفيديوهات. الرجاء إعادة المحاولة.</p>'));
                        }
                }
                async editPost(e) {
                    try {
                        const t = (await db.collection("posts").doc(e).get()).data();
                        ((document.getElementById("editPostContent").value = t.content || ""),
                            (this.editingPostId = e),
                            document.getElementById("editModal").classList.add("active"));
                    } catch (e) {
                        (console.error("Error editing post:", e),
                            this.showMessage("حدث خطأ أثناء تحميل المنشور للتحرير", "error"));
                    }
                }
                async saveEditedPost() {
                    if (!this.editingPostId) return;
                    const e = document.getElementById("editPostContent").value.trim();
                    if (e)
                        try {
                            await db
                                .collection("posts")
                                .doc(this.editingPostId)
                                .update({
                                    content: e,
                                    updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                                    hasLinks: /https?:\/\//i.test(e),
                                });
                            const t =
                                document.getElementById(
                                    `publicPostContent-${this.editingPostId}`,
                                ) || document.getElementById(`postContent-${this.editingPostId}`);
                            if (
                                t &&
                                ("function" == typeof window.renderPostContent
                                    ? window.renderPostContent(t, e)
                                    : "function" == typeof window.processLinks
                                      ? (t.innerHTML = window.processLinks(e))
                                      : (t.textContent = e),
                                !t.parentElement.querySelector(".edited-badge"))
                            ) {
                                const e = document.createElement("span");
                                ((e.className = "edited-badge"),
                                    (e.style.cssText =
                                        "color:#65676b;font-size:12px;margin-right:6px;"),
                                    (e.textContent = "(تم التعديل)"),
                                    t.parentElement.insertBefore(e, t.nextSibling));
                            }
                            (this.closeEditModal(),
                                this.showMessage("تم تحديث المنشور بنجاح", "success"));
                        } catch (e) {
                            (console.error("Error saving edited post:", e),
                                this.showMessage("حدث خطأ أثناء تحديث المنشور", "error"));
                        }
                    else alert("يرجى كتابة محتوى للمنشور");
                }
                closeEditModal() {
                    (document.getElementById("editModal").classList.remove("active"),
                        (this.editingPostId = null));
                }
                showMessage(e, t) {
                    const o = document.createElement("div");
                    ((o.className = `upload-status ${t}`),
                        (o.textContent = e),
                        document.body.appendChild(o),
                        setTimeout(() => {
                            o.remove();
                        }, 3e3));
                }
            }

function updateIntroSection(e) {
    const t = document.querySelector(".intro-section");
    if (!t) return;
    const o = t.querySelectorAll("p");
    if (
        (o[0] &&
            e.location &&
            (o[0].innerHTML = /* html */ `
                <svg class="static-icon" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,11.5A2.5,2.5 0 0,1 9.5,9A2.5,2.5 0 0,1 12,6.5A2.5,2.5 0 0,1 14.5,9A2.5,2.5 0 0,1 12,11.5M12,2A7,7 0 0,0 5,9C5,14.25 12,22 12,22C12,22 19,14.25 19,9A7,7 0 0,0 12,2Z"/>
                </svg> ${e.location}
            `),
        o[1] &&
            e.job &&
            (o[1].innerHTML = /* html */ `
                <svg class="static-icon" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M10,2H14A2,2 0 0,1 16,4V6H20A2,2 0 0,1 22,8V19A2,2 0 0,1 20,21H4C2.89,21 2,20.1 2,19V8C2,6.89 2.89,6 4,6H8V4C8,2.89 8.89,2 10,2M14,6V4H10V6H14Z"/>
                </svg> ${e.job}
            `),
        o[2] &&
            e.education &&
            (o[2].innerHTML = /* html */ `
                <svg class="static-icon" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,3L1,9L12,15L21,10.09V17H23V9M5,13.18V17.18L12,21L19,17.18V13.18L12,17L5,13.18Z"/>
                </svg> ${e.education}
            `),
        o[3])
    ) {
        const t = getJoinDate(e.createdAt);
        o[3].innerHTML = /* html */ `
                <svg class="static-icon" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M19,19H5V8H19M16,1V3H8V1H6V3H5C3.89,3 3,3.89 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5C21,3.89 20.1,3 19,3H18V1M17,12H12V17H17V12Z"/>
                </svg> انضم منذ ${t}
            `;
    }
}

function getJoinDate(e) {
    if (!e) return "٢٠٢٣";
    try {
        const t = e.toDate ? e.toDate() : new Date(e);
        return t.getFullYear().toString();
    } catch (e) {
        return "٢٠٢٣";
    }
}

            function formatDate(e) {
                const t = new Date() - e,
                    o = Math.floor(t / 6e4),
                    n = Math.floor(t / 36e5),
                    i = Math.floor(t / 864e5);
                return o < 1
                    ? "الآن"
                    : o < 60
                      ? `قبل ${o} دقيقة`
                      : n < 24
                        ? `قبل ${n} ساعة`
                        : i < 7
                          ? `قبل ${i} يوم`
                          : e.toLocaleDateString("ar-SA", {
                                month: "short",
                                day: "numeric",
                            });
            }

            function reinitializeApp() {
                (document.querySelectorAll(".horizontal-scroll").forEach((e) => {
                    const t = e.cloneNode(!0);
                    e.parentNode.replaceChild(t, e);
                }),
                    window.postManager &&
                        window.postManager.initScrollContainers &&
                        window.postManager.initScrollContainers(),
                    setTimeout(() => {
                        window.postManager &&
                            window.postManager.updateScrollButtons &&
                            window.postManager.updateScrollButtons();
                    }, 500));
            }

            function scrollToTop() {
                return new Promise((e) => {
                    const t = window.pageYOffset || document.documentElement.scrollTop;
                    if (0 === t) return void e();
                    const o = -t / 15;
                    const n = setInterval(() => {
                        0 !== window.pageYOffset ? window.scrollBy(0, o) : (clearInterval(n), e());
                    }, 15);
                    setTimeout(() => {
                        (clearInterval(n), window.scrollTo(0, 0), e());
                    }, 1e3);
                });
            }

            function closeEditInfoModal() {
                const e = document.querySelector(".edit-modal.info-modal");
                e &&
                    (e.classList.remove("active"),
                    setTimeout(() => {
                        e.remove();
                    }, 300));
            }

            function updateAllUserInfo(e) {
                const t = document.getElementById("aboutName"),
                    o = document.getElementById("aboutJob"),
                    n = document.getElementById("aboutEducation"),
                    i = document.getElementById("aboutLocation");
                (t && (t.textContent = e.name || "لم يتم التحديد"),
                    o && (o.textContent = e.job || "لم يتم التحديد"),
                    n && (n.textContent = e.education || "لم يتم التحديد"),
                    i && (i.textContent = e.location || "لم يتم التحديد"));
                const s = document.getElementById("mainProfileName"),
                    r = document.getElementById("postUserName"),
                    a = document.getElementById("headerUserName");
                (s && (s.textContent = e.name || "مستخدم"),
                    r && (r.textContent = e.name || "مستخدم"),
                    a && (a.textContent = e.name || "مستخدم"),
                    updateIntroSection(e));
            }
            ((window.deleteVideo = async function (e, t) {
                if (e) {
                    if (confirm("هل أنت متأكد من حذف هذا الفيديو؟"))
                        try {
                            ((t.disabled = !0),
                                (t.innerHTML =
                                    '<svg class="static-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22A10,10 0 0,1 2,12A10,10 0 0,1 12,2M12,4A8,8 0 0,0 4,12C4,13.85 4.63,15.55 5.68,16.91L16.91,5.68C15.55,4.63 13.85,4 12,4M12,20A8,8 0 0,0 20,12C20,10.15 19.37,8.45 18.32,7.09L7.09,18.32C8.45,19.37 10.15,20 12,20Z"/></svg> جاري الحذف...'),
                                await db.collection("posts").doc(e).update({
                                    videoData: null,
                                }),
                                window.pageManager &&
                                    (window.pageManager.showMessage(
                                        "تم حذف الفيديو بنجاح",
                                        "success",
                                    ),
                                    window.pageManager.loadVideosPage()));
                        } catch (e) {
                            (console.error("Error deleting video:", e),
                                window.pageManager &&
                                    window.pageManager.showMessage(
                                        "حدث خطأ أثناء حذف الفيديو",
                                        "error",
                                    ),
                                (t.disabled = !1),
                                (t.innerHTML =
                                    '<svg class="static-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg> حذف الفيديو'));
                        }
                } else alert("لا يمكن حذف الفيديوهات التجريبية");
            }),
                (window.createPost = function () {
                    window.postManager && window.postManager.createPost();
                }),
                (window.togglePostMenu = function (e, t) {
                    t?.stopPropagation();
                    const o = document.getElementById(`postMenu-${e}`);
                    o
                        ? (document.querySelectorAll(".post-menu").forEach((e) => {
                              e !== o && "block" === e.style.display && (e.style.display = "none");
                          }),
                          "block" === o.style.display
                              ? (o.style.display = "none")
                              : (o.style.display = "block"))
                        : console.error(`Menu element not found for post ${e}`);
                }),
               (window.removePostImage = function () {
                    if (window.postManager && typeof window.postManager.removePostImage === "function") {
                        window.postManager.removePostImage();
                    } else {
                        if (window.postManager) window.postManager.currentPostImage = null;
                        const prev = document.getElementById("imagePreview") || document.getElementById("postImagePreview");
                        const container = document.getElementById("imagePreviewContainer");
                        const input = document.getElementById("postImageInput") || document.getElementById("imageInput");
                        if (prev) { prev.src = ""; prev.style.display = "none"; }
                        if (container) container.style.display = "none";
                        if (input) input.value = "";
                    }
                }),
                (window.removeVideoLink = function () {
                    if (window.postManager && typeof window.postManager.removeVideoLink === "function") {
                        window.postManager.removeVideoLink();
                    } else if (window.postManager) {
                        window.postManager.videoLink = null;
                        window.postManager.currentPostVideo = null;
                    }
                }),
                (window.likePost = async function (e) {
                    if (window.authSystem?.currentUser)
                        try {
                            const t = db.collection("posts").doc(e),
                                o = await t.get(),
                                n = o.data().likes || [],
                                i = window.authSystem.currentUser.uid;
                            (n.includes(i)
                                ? await t.update({
                                      likes: firebase.firestore.FieldValue.arrayRemove(i),
                                  })
                                : await t.update({
                                      likes: firebase.firestore.FieldValue.arrayUnion(i),
                                  }),
                                window.postManager && window.postManager.loadPosts(),
                                document.getElementById("videosGrid") &&
                                    window.videoManager &&
                                    window.videoManager.loadVideosPage());
                        } catch (e) {
                            console.error("Error liking post:", e);
                        }
                    else alert("يجب تسجيل الدخول أولاً");
                }),
                (window.sharePost = async function (e) {
                    if (window.authSystem?.currentUser)
                        try {
                            (await db
                                .collection("posts")
                                .doc(e)
                                .update({
                                    shares: firebase.firestore.FieldValue.increment(1),
                                }),
                                window.postManager &&
                                    window.postManager.showMessage(
                                        "تمت المشاركة بنجاح!",
                                        "success",
                                    ),
                                window.postManager && window.postManager.loadPosts(),
                                document.getElementById("videosGrid") &&
                                    window.videoManager &&
                                    window.videoManager.loadVideosPage());
                        } catch (e) {
                            (console.error("Error sharing post:", e),
                                window.postManager &&
                                    window.postManager.showMessage(
                                        "حدث خطأ أثناء المشاركة",
                                        "error",
                                    ));
                        }
                    else alert("يجب تسجيل الدخول أولاً");
                }),
                (window.commentOnPost = async function (e) {
                    if (!window.authSystem?.currentUser) return void alert("يجب تسجيل الدخول أولاً");
                    const t = prompt("اكتب تعليقك:");
                    if (t && t.trim())
                        try {
                            const o = window.authSystem.currentUser,
                                n = window.authSystem.getUserData();
                            (await db
                                .collection("posts")
                                .doc(e)
                                .update({
                                    comments: firebase.firestore.FieldValue.arrayUnion({
                                        userId: o.uid,
                                        userName: n?.name || o.displayName,
                                        userPhoto: n?.profilePicture || o.photoURL,
                                        text: t,
                                        createdAt: new Date().toISOString(),
                                    }),
                                }),
                                window.postManager &&
                                    window.postManager.showMessage("تم إضافة تعليقك", "success"),
                                window.postManager && window.postManager.loadPosts());
                        } catch (e) {
                            (console.error("Error adding comment:", e),
                                window.postManager &&
                                    window.postManager.showMessage(
                                        "حدث خطأ أثناء إضافة التعليق",
                                        "error",
                                    ));
                        }
                }),
                document.addEventListener("click", function (e) {
                    e.target.closest(".post-menu") ||
                        e.target.closest(".post-menu-btn") ||
                        document.querySelectorAll(".post-menu").forEach((e) => {
                            "block" === e.style.display && (e.style.display = "none");
                        });
                }),
                (window.toggleLike = async function (e) {
                    try {
                        const t = auth.currentUser;
                        if (!t) return void alert("يجب تسجيل الدخول للإعجاب بالمنشورات");
                        const o = db.collection("posts").doc(e),
                            n = await o.get();
                        if (!n.exists) return void alert("المنشور غير موجود");
                        const i = n.data().likes || {},
                            s = t.uid;
                        (i[s] ? delete i[s] : (i[s] = !0),
                            await o.update({
                                likes: i,
                            }));
                        const r = document.getElementById(`like-btn-${e}`),
                            a = document.getElementById(`like-count-${e}`);
                        if (r) {
                            const e = r.querySelector("i");
                            i[s]
                                ? ((e.className = "fas fa-heart"), (r.style.color = "#f91880"))
                                : ((e.className = "far fa-heart"), (r.style.color = ""));
                        }
                        if (a) {
                            const e = Object.keys(i).length;
                            a.textContent = `${e} إعجاب${1 !== e ? "ات" : ""}`;
                        }
                    } catch (e) {
                        (console.error("❌ خطأ في الإعجاب:", e),
                            alert("حدث خطأ في الإعجاب بالمنشور"));
                    }
                }),
                (window.addComment = async function (e) {
                    try {
                        const t = auth.currentUser;
                        if (!t) return void alert("يجب تسجيل الدخول لإضافة تعليق");
                        const o = document.getElementById(`comment-input-${e}`),
                            n = o.value.trim();
                        if (!n) return void alert("يرجى كتابة تعليق");
                        const i = await db.collection("users").doc(t.uid).get(),
                            s = i.exists ? i.data() : {},
                            r = {
                                id: Date.now().toString(),
                                userId: t.uid,
                                userName: s.displayName || s.name || "مستخدم",
                                userPhoto: s.photoURL || s.profilePicture || "user.svg",
                                text: n,
                                timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                            },
                            a = db.collection("posts").doc(e);
                        (await a.update({
                            comments: firebase.firestore.FieldValue.arrayUnion(r),
                        }),
                            (o.value = ""));
                        const l = document.getElementById(`comments-${e}`);
if (l) {
    const t = document.createElement("div");
    t.className = "comment";
    t.innerHTML = /* html */ `
        <img src="${r.userPhoto}" alt="${r.userName}"
             onclick="viewFriendProfile('${r.userId}')" style="cursor: pointer;">
        <div class="comment-content">
            <div class="comment-header">
                <strong onclick="viewFriendProfile('${r.userId}')" style="cursor: pointer;">
                    ${r.userName}
                </strong>
                <span class="comment-time">الآن</span>
            </div>
            <p>${r.text}</p>
        </div>
    `;
    l.appendChild(t);

                            const o = document.getElementById(`comment-count-${e}`);
                            if (o) {
                                const e = parseInt(o.textContent) || 0;
                                o.textContent = `${e + 1} .${e + 1 !== 1 ? "ات" : ""}`;
                            }
                        }
                        window.postManager &&
                            window.postManager.refreshPosts &&
                            setTimeout(() => window.postManager.refreshPosts(), 500);
                    } catch (e) {
                        (console.error("❌ خطأ في إضافة التعليق:", e),
                            alert("حدث خطأ في إضافة التعليق"));
                    }
                }),
                (window.addComment = async function (e) {
                    try {
                        const t = auth.currentUser;
                        if (!t) return void alert("يجب تسجيل الدخول لإضافة تعليق");
                        const o = document.getElementById(`comment-input-${e}`),
                            n = o.value.trim();
                        if (!n) return void alert("يرجى كتابة تعليق");
                        const i = await db.collection("users").doc(t.uid).get(),
                            s = i.exists ? i.data() : {},
                            r = {
                                id: Date.now().toString(),
                                userId: t.uid,
                                userName: s.displayName || s.name || "مستخدم",
                                userPhoto: s.photoURL || s.profilePicture || "user.svg",
                                text: n,
                                timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                            },
                            a = db.collection("posts").doc(e);
                        (await a.update({
                            comments: firebase.firestore.FieldValue.arrayUnion(r),
                        }),
                            (o.value = ""));
                        const l = document.getElementById(`comments-${e}`);
                        if (l) {
                            const t = document.createElement("div");
                        t.className = "comment";
t.id = `comment-item-${r.id}`;
t.innerHTML = /* html */ `
    <img src="${r.userPhoto}" alt="${r.userName}"
         onclick="viewFriendProfile('${r.userId}')" style="cursor: pointer;">
    <div class="comment-content">
        <div class="comment-header">
            <strong onclick="viewFriendProfile('${r.userId}')" style="cursor: pointer;">
                ${r.userName}
            </strong>
            <span class="comment-time">الآن</span>
            <button onclick="deleteComment('${e}', '${r.id}')"
                    style="color: red; border: none; background: none; cursor: pointer; margin-right: 8px;"
                    title="حذف التعليق">
                🗑️
            </button>
        </div>
        <p>${r.text}</p>
    </div>
`;
l.appendChild(t);

const o = document.getElementById(`comment-count-${e}`);
if (o) {
    const e = parseInt(o.textContent) || 0;
    o.textContent = `${e + 1} تعليق${e + 1 !== 1 ? "ات" : ""}`;
}
}

                        window.postManager &&
                            window.postManager.refreshPosts &&
                            setTimeout(() => window.postManager.refreshPosts(), 500);
                    } catch (e) {
                        (console.error("❌ خطأ في إضافة التعليق:", e),
                            alert("حدث خطأ في إضافة التعليق"));
                    }
                }),
                (window.deleteComment = async function (e, t) {
                    if (confirm("هل أنت متأكد من حذف هذا التعليق؟"))
                        try {
                            const o = auth.currentUser;
                            if (!o) return;
                            const n = db.collection("posts").doc(e),
                                i = await n.get();
                            if (!i.exists) return;
                            const s = i.data(),
                                r = s.comments || [],
                                a = r.find((e) => e.id === t);
                            if (!a) return;
                            if (a.userId !== o.uid && s.userId !== o.uid)
                                return void alert("لا تملك صلاحية حذف هذا التعليق");
                            const l = r.filter((e) => e.id !== t);
                            await n.update({
                                comments: l,
                            });
                            const d = document.getElementById(`comment-item-${t}`);
                            d && d.remove();
                            const c = document.getElementById(`comment-count-${e}`);
                            if (c) {
                                const e = l.length;
                                c.textContent = `${e} تعليق${1 !== e ? "ات" : ""}`;
                            }
                        } catch (e) {
                            (console.error("❌ خطأ في حذف التعليق:", e),
                                alert("حدث خطأ أثناء حذف التعليق"));
                        }
                }),
                (window.focusComment = function (e) {
                    const t = document.getElementById(`comment-input-${e}`);
                    t && (t.focus(), loadComments(e));
                }),
                (window.loadComments = async function (e) {
                    try {
                        const t = document.getElementById(`comments-${e}`);
                        if (!t) return;
                        if (t.children.length > 0 && "true" === t.getAttribute("data-loaded"))
                            return;
                        const o = await db.collection("posts").doc(e).get();
                        if (!o.exists) return;
                        const n = o.data(),
                            i = n.comments || [],
                            s = auth.currentUser ? auth.currentUser.uid : null;
                        if (i.length > 0) {
                            let o = "";
                            (i.forEach((t) => {
const i = t.timestamp?.toDate
        ? formatDate(t.timestamp.toDate())
        : "الآن",
    r = s && (t.userId === s || n.userId === s);

o += /* html */ `
    <div class="comment" id="comment-item-${t.id}">
        <img src="${t.userPhoto}" alt="${t.userName}"
             onclick="viewFriendProfile('${t.userId}')" style="cursor: pointer;">
        <div class="comment-content">
            <div class="comment-header">
                <strong onclick="viewFriendProfile('${t.userId}')" style="cursor: pointer;">
                    ${t.userName}
                </strong>
                <span class="comment-time">${i}</span>
                ${
                    r
                        ? /* html */ `
                            <button onclick="deleteComment('${e}', '${t.id}')"
                                    style="color: red; border: none; background: none; cursor: pointer; margin-right: 8px;"
                                    title="حذف التعليق">
                                🗑️
                            </button>
                        `
                        : ""
                }
            </div>
            <p>${t.text}</p>
        </div>
    </div>
`;
}),
    (t.innerHTML = o));
}
t.setAttribute("data-loaded", "true");
} catch (e) {
    console.error("❌ خطأ في تحميل التعليقات:", e);
}
}),

                (window.confirmDeletePost = function (e) {
                    window.postManager &&
                        ((window.postManager.postToDelete = e),
                        document.getElementById("confirmModal").classList.add("active"));
                }),
                (window.editPost = function (e) {
                    (document
                        .querySelectorAll(".public-post-options-menu")
                        .forEach((e) => e.classList.remove("active")),
                        document
                            .querySelectorAll(".post-menu")
                            .forEach((e) => (e.style.display = "none")),
                        window.pageManager && window.pageManager.editPost(e));
                }),
                (window.editPublicPost = window.editPost),
                (window.renderPostContent = function (e, t) {
                    if (!e) return;
                    if (((e.textContent = ""), null == t || "" === t)) return;
                    const o = String(t);
                    ((e.style.whiteSpace = "pre-wrap"), (e.style.wordBreak = "break-word"));
                    const n = o.split(/(https?:\/\/[^\s]+)/g),
                        i = document.createDocumentFragment();
                    for (let e = 0; e < n.length; e++) {
                        const t = n[e];
                        if (t)
                            if (/^https?:\/\//.test(t)) {
                                const e = document.createElement("a");
                                ((e.href = t),
                                    (e.target = "_blank"),
                                    (e.rel = "noopener noreferrer"),
                                    (e.textContent = t),
                                    i.appendChild(e));
                            } else i.appendChild(document.createTextNode(t));
                    }
                    e.appendChild(i);
                }),
                (window.saveEditedPost = function () {
                    window.pageManager && window.pageManager.saveEditedPost();
                }),
                (window.closeConfirmModal = function () {
                    window.pageManager && window.pageManager.closeConfirmModal();
                }),
                (window.closeEditModal = function () {
                    window.pageManager && window.pageManager.closeEditModal();
                }),
                (window.viewImage = function (e, t) {
                    window.open(e, "_blank");
                }),
                (window.viewAllPhotos = function () {
                    window.pageManager && window.pageManager.showPage("photos");
                }),
                (window.viewAllFriends = function () {
                    window.location.href = "friends.html";
                }),
                (window.viewAllRecentPhotos = function () {
                    window.pageManager && window.pageManager.showPage("photos");
                }),
                (window.postManager = window.postManager || {
                    updateScrollButtons: function () {
                        console.log("تحديث أزرار التمرير...");
                        (document.querySelectorAll(".horizontal-scroll").forEach((e) => {
                            const t = e.parentElement?.querySelector(".scroll-btn.left"),
                                o = e.parentElement?.querySelector(".scroll-btn.right");
                            if (!t || !o) return;
                            const n = e.scrollLeft,
                                i = e.scrollWidth - e.clientWidth;
                            ((t.style.display = n <= 10 ? "none" : "flex"),
                                (o.style.display = n >= i - 10 ? "none" : "flex"));
                        }),
                            console.log("تم تحديث أزرار التمرير"));
                    },
                    scrollPosts: function (e, t) {
                        const o = t
                            .closest(".horizontal-scroll-container")
                            ?.querySelector(".horizontal-scroll");
                        if (!o) return;
                        (o.scrollBy({
                            left: "left" === e ? -300 : 300,
                            behavior: "smooth",
                        }),
                            setTimeout(() => this.updateScrollButtons(), 300));
                    },
                    initScrollContainers: function () {
                        (document.querySelectorAll(".horizontal-scroll").forEach((e) => {
                            e.addEventListener("scroll", () => {
                                this.updateScrollButtons();
                            });
                        }),
                            setTimeout(() => {
                                this.updateScrollButtons();
                            }, 1e3));
                    },
                }),
                (window.scrollContent = function (e, t) {
                    window.postManager.scrollPosts(e, t);
                }),
                firebase.auth().onAuthStateChanged(function (e) {
                    e &&
                        setTimeout(() => {
                            window.postManager &&
                                window.postManager.updateScrollButtons &&
                                window.postManager.updateScrollButtons();
                        }, 2e3);
                }),
                reinitializeApp(),
                document.addEventListener("click", function (e) {
                    if (e.target.closest('[data-action="send-request"]')) {
                        const t = e.target.closest('[data-action="send-request"]'),
                            o = t.getAttribute("data-friend-id");
                        (o && window.sendFriendRequest && window.sendFriendRequest(o, t),
                            e.preventDefault());
                    }
                    if (e.target.closest('[data-scroll="left"]')) {
                        const t = e.target.closest('[data-scroll="left"]');
                        (window.postManager &&
                            window.postManager.scrollPosts &&
                            window.postManager.scrollPosts("left", t),
                            e.preventDefault());
                    }
                    if (e.target.closest('[data-scroll="right"]')) {
                        const t = e.target.closest('[data-scroll="right"]');
                        (window.postManager &&
                            window.postManager.scrollPosts &&
                            window.postManager.scrollPosts("right", t),
                            e.preventDefault());
                    }
                }),
                (window.editAboutInfo = function () {
                    const e = window.authSystem.getUserData();
                    if (!e || !window.authSystem?.currentUser)
                        return void alert("يجب تسجيل الدخول لتعديل المعلومات");
                    scrollToTop();
                    const t = document.createElement("div");
                 ((t.className = "edit-modal info-modal"),
(t.innerHTML = /* html */ `
    <div class="edit-content" style="max-width: 450px;">
        <h3>
            <svg class="static-icon" viewBox="0 0 24 24">
                <path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z"/>
            </svg> تعديل المعلومات الشخصية
        </h3>

        <div class="edit-form" style="margin-top: 15px;">
            <div class="form-group" style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 6px; font-weight: 600; color: #1c1e21; font-size: 14px;">
                    <svg class="static-icon" viewBox="0 0 24 24">
                        <path fill="currentColor" d="M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z"/>
                    </svg> الاسم الكامل
                </label>
                <input type="text" id="editUserName"
                       value="${e.name || ""}"
                       style="width: 100%; padding: 10px; border: 2px solid #e4e6eb; border-radius: 8px; font-size: 14px;">
            </div>

            <div class="form-group" style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 6px; font-weight: 600; color: #1c1e21; font-size: 14px;">
                    <svg class="static-icon" viewBox="0 0 24 24">
                        <path fill="currentColor" d="M10,2H14A2,2 0 0,1 16,4V6H20A2,2 0 0,1 22,8V19A2,2 0 0,1 20,21H4C2.89,21 2,20.1 2,19V8C2,6.89 2.89,6 4,6H8V4C8,2.89 8.89,2 10,2M14,6V4H10V6H14Z"/>
                    </svg> المهنة
                </label>
                <input type="text" id="editUserJob"
                       value="${e.job || ""}"
                       style="width: 100%; padding: 10px; border: 2px solid #e4e6eb; border-radius: 8px; font-size: 14px;">
            </div>

            <div class="form-group" style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 6px; font-weight: 600; color: #1c1e21; font-size: 14px;">
                    <svg class="static-icon" viewBox="0 0 24 24">
                        <path fill="currentColor" d="M12,3L1,9L12,15L21,10.09V17H23V9M5,13.18V17.18L12,21L19,17.18V13.18L12,17L5,13.18Z"/>
                    </svg> التعليم
                </label>
                <input type="text" id="editUserEducation"
                       value="${e.education || ""}"
                       style="width: 100%; padding: 10px; border: 2px solid #e4e6eb; border-radius: 8px; font-size: 14px;">
            </div>

            <div class="form-group" style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 6px; font-weight: 600; color: #1c1e21; font-size: 14px;">
                    <svg class="static-icon" viewBox="0 0 24 24">
                        <path fill="currentColor" d="M12,6A2,2 0 0,0 14,4C14,3.62 13.9,3.27 13.71,2.97L12,0L10.29,2.97C10.1,3.27 10,3.62 10,4A2,2 0 0,0 12,6M16.6,16L15.53,14.92L14.45,16C13.15,17.29 10.87,17.3 9.56,16L8.5,14.92L7.4,16C6.75,16.64 5.88,17 4.96,17C4.23,17 3.56,16.77 3,16.39V21A1,1 0 0,0 4,22H20A1,1 0 0,0 21,21V16.39C20.44,16.77 19.77,17 19.04,17C18.12,17 17.25,16.64 16.6,16M18,9H13V7H11V9H6A3,3 0 0,0 3,12V13.54C3,14.62 3.88,15.5 4.96,15.5C5.5,15.5 6,15.3 6.34,14.93L8.5,12.8L10.61,14.93C11.35,15.67 12.64,15.67 13.38,14.93L15.5,12.8L17.65,14.93C18,15.3 18.5,15.5 19.04,15.5C20.12,15.5 21,14.62 21,13.54V12A3,3 0 0,0 18,9Z"/>
                    </svg> تاريخ الميلاد
                </label>
                <input type="date" id="editUserBirthday"
                       value="${e.birthday || ""}"
                       style="width: 100%; padding: 10px; border: 2px solid #e4e6eb; border-radius: 8px; font-size: 14px;">
            </div>

            <div class="form-group" style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 6px; font-weight: 600; color: #1c1e21; font-size: 14px;">
                    <svg class="static-icon" viewBox="0 0 24 24">
                        <path fill="currentColor" d="M12,11.5A2.5,2.5 0 0,1 9.5,9A2.5,2.5 0 0,1 12,6.5A2.5,2.5 0 0,1 14.5,9A2.5,2.5 0 0,1 12,11.5M12,2A7,7 0 0,0 5,9C5,14.25 12,22 12,22C12,22 19,14.25 19,9A7,7 0 0,0 12,2Z"/>
                    </svg> الموقع
                </label>
                <select id="editUserLocation"
                        style="width: 100%; padding: 10px; border: 2px solid #e4e6eb; border-radius: 8px; font-size: 14px;">
                    <option value="" ${e.location ? "" : "selected"}>اختر الموقع</option>
                    <option value="بيروت، لبنان" ${"بيروت، لبنان" === e.location ? "selected" : ""}>بيروت، لبنان</option>
                    <option value="طرابلس، لبنان" ${"طرابلس، لبنان" === e.location ? "selected" : ""}>طرابلس، لبنان</option>
                    <option value="صيدا، لبنان" ${"صيدا، لبنان" === e.location ? "selected" : ""}>صيدا، لبنان</option>
                    <option value="صور، لبنان" ${"صور، لبنان" === e.location ? "selected" : ""}>صور، لبنان</option>
                    <option value="زحلة، لبنان" ${"زحلة، لبنان" === e.location ? "selected" : ""}>زحلة، لبنان</option>
                    <option value="بعلبك، لبنان" ${"بعلبك، لبنان" === e.location ? "selected" : ""}>بعلبك، لبنان</option>
                    <option value="الهرمل، لبنان" ${"الهرمل، لبنان" === e.location ? "selected" : ""}>الهرمل، لبنان</option>
                    <option value="جونيه، لبنان" ${"جونيه، لبنان" === e.location ? "selected" : ""}>جونيه، لبنان</option>
                    <option value="بعبدا، لبنان" ${"بعبدا، لبنان" === e.location ? "selected" : ""}>بعبدا، لبنان</option>
                    <option value="دبي، الإمارات" ${"دبي، الإمارات" === e.location ? "selected" : ""}>دبي، الإمارات</option>
                    <option value="الرياض، السعودية" ${"الرياض، السعودية" === e.location ? "selected" : ""}>الرياض، السعودية</option>
                    <option value="عمّان، الأردن" ${"عمّان، الأردن" === e.location ? "selected" : ""}>عمّان، الأردن</option>
                    <option value="القاهرة، مصر" ${"القاهرة، مصر" === e.location ? "selected" : ""}>القاهرة، مصر</option>
                    <option value="أخرى" ${"أخرى" === e.location ? "selected" : ""}>أخرى</option>
                </select>
            </div>

            <div class="edit-buttons" style="display: flex; gap: 12px; justify-content: flex-end; margin-top: 20px;">
                <button class="confirm-btn cancel" onclick="closeEditInfoModal()" style="padding: 8px 20px; font-size: 14px;">
                    إلغاء
                </button>
                <button class="confirm-btn delete" onclick="saveAboutInfo()"
                        style="padding: 8px 20px; background: #1877f2; font-size: 14px;">
                    <svg class="static-icon" viewBox="0 0 24 24">
                        <path fill="currentColor" d="M15,9H5V5H15M12,19A3,3 0 0,1 9,16A3,3 0 0,1 12,13A3,3 0 0,1 15,16A3,3 0 0,1 12,19M17,3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V7L17,3Z"/>
                    </svg> حفظ
                </button>
            </div>
        </div>
    </div>
`),
document.body.appendChild(t),
setTimeout(() => {
    t.classList.add("active");
}, 10),
t.addEventListener("click", function (e) {
    e.target === t && closeEditInfoModal();
}));
}),

                (window.saveAboutInfo = async function () {
                    const e = document.getElementById("editUserName").value.trim(),
                        t = document.getElementById("editUserJob").value.trim(),
                        o = document.getElementById("editUserEducation").value.trim(),
                        n = document.getElementById("editUserBirthday").value;
                    let i = document.getElementById("editUserLocation").value;
                    if ("أخرى" === i) {
                        const e = document.getElementById("editCustomLocation")?.value.trim();
                        i = e || "أخرى";
                    }
                    const s = window.authSystem?.currentUser?.uid;
                    if (!s) return void alert("يجب تسجيل الدخول أولاً");
                    const r = window.authSystem.getUserData() || {},
                        a = {
                            ...r,
                            name: e || r.name,
                            job: t,
                            education: o,
                            birthday: n,
                            location: i,
                        };
                    try {
                        const e = window.db || firebase.firestore();
                        (await e.collection("users").doc(s).set(a, {
                            merge: !0,
                        }),
                            window.authSystem.userData && (window.authSystem.userData = a),
                            localStorage.setItem("userData_" + s, JSON.stringify(a)),
                            document.getElementById("aboutName") &&
                                (document.getElementById("aboutName").textContent =
                                    a.name || "لم يتم التحديد"),
                            document.getElementById("aboutJob") &&
                                (document.getElementById("aboutJob").textContent =
                                    a.job || "لم يتم التحديد"),
                            document.getElementById("aboutEducation") &&
                                (document.getElementById("aboutEducation").textContent =
                                    a.education || "لم يتم التحديد"),
                            document.getElementById("aboutBirthday") &&
                                (document.getElementById("aboutBirthday").textContent =
                                    r.birthday || "لم يتم التحديد"),
                            document.getElementById("aboutLocation") &&
                                (document.getElementById("aboutLocation").textContent =
                                    a.location || "لم يتم التحديد"),
                            closeEditInfoModal(),
                            "function" == typeof renderBirthdaysSection &&
                                renderBirthdaysSection());
                    } catch (e) {
                        (console.error("خطأ أثناء الحفظ في فايربيز:", e),
                            alert("فشل حفظ المعلومات في قاعدة البيانات: " + e.message));
                    }
                }),
                (window.renderBirthdaysSection = function () {
                    const e = document.getElementById("birthdaysList");
                    if (!e) return;
                    let t = [];
                    if (window.authSystem && "function" == typeof window.authSystem.getAllUsers)
                        t = window.authSystem.getAllUsers();
                    else if (window.authSystem && window.authSystem.users)
                        t = Object.values(window.authSystem.users);
                    else {
                        const e = window.authSystem?.getUserData();
                        e && (t = [e]);
                    }
const o = new Date();
o.setHours(0, 0, 0, 0);
let n = "";
(t.forEach((e) => {
    if (!e || !e.birthday) return;
    const t = e.birthday.split("-");
    if (3 !== t.length) return;
    const i = parseInt(t[1], 10),
        s = parseInt(t[2], 10);
    let r = new Date(o.getFullYear(), i - 1, s);
    r < o && r.setFullYear(o.getFullYear() + 1);
    const a = Math.ceil((r - o) / 864e5);

    0 === a
        ? (n += /* html */ `
            <div class="birthday-item" style="display: flex; align-items: center; gap: 10px; padding: 10px; background: #e7f3ff; border-radius: 8px; margin-bottom: 8px;">
                <i class="fas fa-gift" style="color: #1877f2; font-size: 20px;"></i>
                <div>
                    <strong style="color: #050505; font-size: 14px;">${e.name}</strong>
                    <p style="margin: 0; font-size: 12px; color: #1877f2; font-weight: bold;">عيد ميلاده اليوم! 🎉</p>
                </div>
            </div>
        `)
        : a > 0 &&
          a <= 7 &&
          (n += /* html */ `
            <div class="birthday-item" style="display: flex; align-items: center; gap: 10px; padding: 10px; border-bottom: 1px solid #e4e6eb;">
                <img src="svg-bank/birthday-born-b-day-date-of-birth-svgrepo-com.svg" alt="مستخدم" width="16" height="16">
                <div>
                    <strong style="color: #050505; font-size: 14px;">${e.name}</strong>
                    <p style="margin: 0; font-size: 12px; color: #65676b;">بعد ${a} ${1 === a ? "يوم" : "أيام"} (${s}/${i})</p>
                </div>
            </div>
        `);
}),
(e.innerHTML =
    n ||
    '<p style="color: #65676b; text-align: center; padding: 20px;">لا توجد أعياد ميلاد قريبة</p>'));
}),
document.addEventListener("DOMContentLoaded", () => {
    setTimeout(renderBirthdaysSection, 500);
}),

                document.addEventListener("DOMContentLoaded", async function () {
                    try {
                        ((window.lazyLoader = new LazyLoader()),
                            (window.authSystem = new AuthSystem()),
                            (window.postManager = new PostManager()),
                            (window.photoManager = new PhotoManager()),
                            (window.pageManager = new PageManager()),
                            (window.publicPostsManager = window.pageManager.publicPostsManager));
                    } catch (e) {
                        console.error("خطأ في تحميل التطبيق:", e);
                    }
                }));
            const svgDefs = document.createElement("svg");
            ((svgDefs.style.display = "none"),
                (svgDefs.innerHTML = "\n      \n    "),
                document.body.appendChild(svgDefs));
            class PublicPostsManager {
                constructor() {
                    ((this.lastPost = null),
                        (this.hasMorePosts = !0),
                        (this.currentFilter = "all"),
                        (this.publicVideoLink = null),
                        (this.publicVideoFile = null),
                        (this.publicPostImage = null),
                        this.init());
                }
                init() {
                    this.setupEventListeners();
                }
                setupEventListeners() {}
                previewPublicPostImage(e) {
                    const t = e.target.files[0];
                    if (!t) return;
                    this.publicPostImage = t;
                    const o = new FileReader();
                    ((o.onload = (e) => {
                        ((document.getElementById("publicPostImagePreview").src = e.target.result),
                            (document.getElementById("publicImagePreviewContainer").style.display =
                                "block"));
                    }),
                        o.readAsDataURL(t));
                }
  removePublicPostImage() {
    this.publicPostImage = null;

    const preview = document.getElementById("publicPostImagePreview");
    if (preview) preview.src = "";

    const container = document.getElementById("publicImagePreviewContainer");
    if (container) container.style.display = "none";

    const upload = document.getElementById("publicPostImageUpload");
    if (upload) upload.value = "";
}

previewPublicVideoLink(e) {
    const t = document.getElementById("publicVideoPreviewArea");
    if (!t) return;
    const o = (e || "").trim();
    if (!o) return ((t.innerHTML = ""), void (this.publicVideoLink = null));
    const n = o.match(
        /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([^&\n?#]+)/,
    );
    if (n && n[1]) {
        const e = n[1];
        return (
            (this.publicVideoLink = {
                url: o,
                type: "youtube",
                id: e,
            }),
            void (t.innerHTML = /* html */ `
                <div style="position:relative; padding-bottom:56.25%; height:0; overflow:hidden; border-radius:8px; background:#000;">
                    <iframe src="https://www.youtube.com/embed/${e}"
                            style="position:absolute; top:0; left:0; width:100%; height:100%; border:0;"
                            allowfullscreen></iframe>
                </div>
            `)
        );
    }
    if (o.match(/\.(mp4|webm|ogg)(\?.*)?$/i)) {
        let e = o;
        return (
            e.includes("https://cloudinary.com") &&
                e.includes("/video/upload/") &&
                !e.includes("q_auto") &&
                (e = e.replace(
                    "/video/upload/",
                    "/video/upload/q_auto,f_auto,w_720/",
                )),
            (this.publicVideoLink = {
                url: e,
                type: "direct_video",
            }),
            void (t.innerHTML = /* html */ `
                <video controls preload="auto" playsinline style="width:100%; max-height:220px; border-radius:8px; background:#000;">
                    <source src="${e}" type="video/mp4">
                </video>
            `)
        );
    }
    ((t.innerHTML =
        '<div style="padding:10px; text-align:center; color:#65676b;">رابط غير مدعوم</div>'),
        (this.publicVideoLink = null));
}

                removePublicVideoLink() {
                    this.publicVideoLink = null;
                    const e = document.getElementById("publicVideoLinkWrapper");
                    e && ((e.style.display = "none"), (e.innerHTML = ""));
                }

 async createPublicPost() {
    if (this._publicPublishController) return;
    this._publicPublishController = new AbortController();
    const signal = this._publicPublishController.signal;

    // 🎯 إيجاد الزر الصحيح (نص "نشر للعامة")
    const postBtn = window.findPostButton('نشر للعامة', '.public-post-btn, #createPublicPostModal .post-btn');

    let postSaved = false;
    let postSavedLocally = false;
    let imageUrl = null;
    let videoData = null;
    let videoFile = this.publicVideoFile || null;

    window.setPostButtonLoading(postBtn, true, 'جاري الرفع...');

    try {
        const currentUser = window.authSystem?.currentUser;
        if (!currentUser) {
            this.showMessage?.('يجب تسجيل الدخول أولاً', 'error');
            window.authSystem?.openAuthModal?.('login');
            return;
        }

        const contentEl = document.getElementById('publicPostContent');
        const content = contentEl?.value.trim() || '';
        let privacy = document.getElementById('publicPostPrivacy')?.value || 'public';
        if (!['public', 'friends', 'private'].includes(privacy)) privacy = 'public';

        if (!(content || this.publicPostImage || videoFile || this.publicVideoLink)) {
            this.showMessage?.('يرجى كتابة محتوى أو إضافة صورة أو فيديو', 'error');
            return;
        }
        if (videoFile && videoFile.size > 104857600) {
            this.showMessage?.('حجم الفيديو يتجاوز 100 ميغابايت. يرجى اختيار فيديو أصغر.', 'error');
            return;
        }

        // ===== رفع الصورة =====
        if (this.publicPostImage) {
            if (signal.aborted) return;
            try {
                const uploader =
                    typeof this.uploadToCloudinary === 'function'
                        ? this.uploadToCloudinary.bind(this)
                        : typeof uploadToCloudinaryGlobal === 'function'
                            ? uploadToCloudinaryGlobal : null;
                if (!uploader) throw new Error('دالة رفع الصور غير متوفرة');

                const res = await window.uploadWithProgress(this.publicPostImage, {
                    kind: 'image', timeout: 60000,
                    startMessage: 'جاري رفع الصورة...',
                    uploader
                });
                imageUrl = typeof res === 'string' ? res : (res?.url || res?.secure_url);
                if (!imageUrl) throw new Error('لم يتم استلام رابط الصورة');
            } catch (e) {
                console.error('فشل رفع الصورة:', e);
                this.showMessage?.(e.message === 'IMAGE_UPLOAD_TIMEOUT'
                    ? 'انتهت مهلة رفع الصورة. حاول مجددًا.'
                    : 'فشل رفع الصورة، حاول مرة أخرى', 'error');
                return;
            }
        }

        // ===== رفع الفيديو =====
        if (videoFile) {
            try {
                const uploader =
                    typeof this.uploadToCloudinary === 'function'
                        ? this.uploadToCloudinary.bind(this)
                        : typeof uploadToCloudinaryGlobal === 'function'
                            ? uploadToCloudinaryGlobal : null;
                if (!uploader) throw new Error('دالة رفع الفيديو غير متوفرة');

                const res = await window.uploadWithProgress(videoFile, {
                    kind: 'video', timeout: 600000,
                    startMessage: 'جاري رفع الفيديو...',
                    uploader,
                    onProgress: (p) => {
                        if (typeof this.showUploadProgress === 'function') this.showUploadProgress(p);
                    }
                });

                if (typeof res === 'string') {
                    videoData = { type: 'direct_video', url: res, publicId: null };
                } else if (res && typeof res === 'object') {
                    const url = res.url || res.secure_url;
                    if (!url) throw new Error('لم يتم استلام رابط الفيديو');
                    videoData = {
                        type: 'direct_video', url,
                        publicId: res.public_id || res.publicId || null
                    };
                } else {
                    throw new Error('استجابة رفع الفيديو غير صالحة');
                }
            } catch (e) {
                console.error('فشل رفع الفيديو:', e);
                this.showMessage?.(e.message === 'VIDEO_UPLOAD_TIMEOUT'
                    ? 'انتهت مهلة رفع الفيديو. تحقق من اتصالك وحاول مجددًا.'
                    : 'فشل رفع الفيديو، حاول مرة أخرى', 'error');
                return;
            }
        } else if (this.publicVideoLink) {
            const url = typeof this.publicVideoLink === 'string'
                ? this.publicVideoLink : this.publicVideoLink?.url;
            if (url) {
                videoData = typeof this.publicVideoLink === 'string'
                    ? { type: 'external_link', url }
                    : { ...this.publicVideoLink, type: this.publicVideoLink.type || 'external_link' };
            }
        }

        if (signal.aborted) return;

        // 🔄 تغيير نص الزر إلى "جاري النشر..." بعد انتهاء الرفع
        window.setPostButtonLoading(postBtn, true, 'جاري النشر...');

        const userData = typeof window.authSystem?.getUserData === 'function'
            ? window.authSystem.getUserData() : null;
        const links = typeof this.extractLinksFromContent === 'function'
            ? this.extractLinksFromContent(content) : [];

        // ✅ 1) تعريف linkPreview
        let linkPreview = null;
        try {
            const raw = window.activeLinkPreviewData?.publicPostContent;
            if (raw && raw.url) {
                let img = raw.image || '';
                if (/^blob:/i.test(img)) img = '';
                linkPreview = {
                    url: raw.url,
                    domain: (() => { try { return new URL(raw.url).hostname.replace(/^www\./, ''); } catch { return ''; } })(),
                    title: raw.title || '',
                    description: raw.description || '',
                    image: img
                };
            }
        } catch (e) { console.warn('linkPreview read fail:', e); }

        // ✅ 2) إعادة جلب OG إن كانت الصورة فارغة
        if (linkPreview && linkPreview.url && !linkPreview.image) {
            try {
                const res = await fetch(
                    `https://api.microlink.io/?url=${encodeURIComponent(linkPreview.url)}&meta=true&image=true&logo=true`,
                    { signal: AbortSignal.timeout(8000) }
                );
                if (res.ok) {
                    const json = await res.json();
                    if (json.status === 'success' && json.data) {
                        const d = json.data;
                        linkPreview.title = d.title || linkPreview.title;
                        linkPreview.description = d.description || linkPreview.description;
                        const img = d.image;
                        let imgUrl = (img && (img.url || (typeof img === 'string' ? img : ''))) || (d.logo && d.logo.url) || '';
                        imgUrl = imgUrl.replace(/^http:\/\//i, 'https://');
                        if (imgUrl && !/^blob:/i.test(imgUrl)) {
                            linkPreview.image = imgUrl;
                        }
                    }
                }
            } catch (e) {
                console.warn('OG refetch fail:', e);
            }
        }

        // ✅ 3) بناء كود تضمين فيسبوك إذا كان الرابط من فيسبوك
        let embeddedHtml = null;
        if (this.publicVideoLink && this.publicVideoLink.type === 'facebook' && this.publicVideoLink.url) {
            embeddedHtml = typeof this.buildFacebookIframe === 'function'
                ? this.buildFacebookIframe(this.publicVideoLink.url)
                : window.postManager?.buildFacebookIframe?.(this.publicVideoLink.url) || null;
        }

        const postData = {
            userId: currentUser.uid,
            userName: userData?.name || currentUser.displayName || 'مستخدم',
            userPhoto: userData?.profilePicture || currentUser.photoURL || 'user.svg',
            content,
            imageUrl,
            videoData,
            embeddedHtml,   // ✅ الحقل الجديد
            privacy,
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            likes: [],
            comments: [],
            shares: 0,
            views: 0,
            viewedBy: [],
            hasLinks: links.length > 0,
            links,
            linkPreview,
            contentType: typeof this.getContentType === 'function'
                ? this.getContentType(content, imageUrl, videoData) : 'text'
        };

        // ===== حفظ المنشور بمهلة =====
        const addPromise = db.collection('posts').add(postData);
        const addSettled = addPromise.then(ref => ({ ok: true, ref }), err => ({ ok: false, err }));
        let postRef = null;

        try {
            const r = await Promise.race([
                addSettled,
                new Promise(res => setTimeout(() => res({ timeout: true }), 10000))
            ]);
            if (r.timeout) {
                postSavedLocally = true;
                console.warn('Firestore add timed out — continuing.');
                if (imageUrl) addPromise.then(ref => {
                    if (window.photoManager?.registerPhoto) {
                        window.photoManager.registerPhoto(imageUrl, 'post', ref.id).catch(() => {});
                    }
                }).catch(() => {});
            } else if (r.ok) {
                postRef = r.ref; postSaved = true;
            } else {
                throw r.err;
            }
        } catch (e) {
            console.error('فشل حفظ المنشور:', e);
            this.showMessage?.('فشل نشر المنشور، تحقق من اتصالك وحاول مرة أخرى', 'error');
            // 🧹 حذف الفيديو اليتيم
            if (videoData?.type === 'direct_video' && videoData?.publicId && typeof window.deleteFromCloudinary === 'function') {
                try { await window.deleteFromCloudinary(videoData.publicId, 'video'); } catch {}
            }
            return;
        }

        // تسجيل الصورة
        if (imageUrl && postRef && window.photoManager?.registerPhoto) {
            try {
                await window.photoManager.registerPhoto(imageUrl, 'post', postRef.id);
                await Promise.all([
                    window.photoManager.loadAllPhotos?.(),
                    window.photoManager.loadUserPhotos?.()
                ]);
            } catch (e) { console.warn('registerPhoto failed:', e); }
        }

        if (typeof window.clearPostForm === 'function') {
            window.clearPostForm(this, 'public');
        }

        // إعلام المستخدم
        this.showMessage?.(postSavedLocally
            ? 'تم حفظ المنشور محليًا وسيُزامن تلقائيًا ✅'
            : 'تم نشر المنشور بنجاح! ✅', postSavedLocally ? 'warning' : 'success');

        // إعادة تحميل المنشورات بمهلة
        if (typeof this.loadPublicPosts === 'function') {
            try {
                const p = this.loadPublicPosts(true);
                p.catch(() => {});
                await Promise.race([p, new Promise(r => setTimeout(r, 5000))]);
            } catch (e) { console.warn('loadPublicPosts failed:', e); }
        }

        // ✅ تحديث الصفحة تلقائياً عند رفع صورة أو فيديو من الجهاز
        if (imageUrl || videoFile) {
            setTimeout(() => {
                window.location.reload();
            }, 600);
        }

    } catch (e) {
        if (e.name === 'AbortError') { console.log('تم إلغاء النشر'); return; }
        console.error('Error creating public post:', e);
        this.showMessage?.(postSaved || postSavedLocally
            ? 'تم النشر لكن حدث خطأ أثناء تحديث الواجهة.'
            : 'حدث خطأ أثناء النشر: ' + (e.message || 'حاول مجددًا'),
            postSaved || postSavedLocally ? 'warning' : 'error');
    } finally {
        this._publicPublishController = null;
        window.setPostButtonLoading(postBtn, false);
        if (typeof this.hideUploadProgress === 'function') this.hideUploadProgress();
    }

    // ✅ امسح معاينة OG (الشخصية والعامة)
    ['personalLinkPreview', 'publicLinkPreview',
     'mainOgPreviewContainer', 'publicOgPreviewContainer'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.innerHTML = '';
            el.style.display = 'none';
            delete el.dataset.ogUrl;
            delete el.dataset.ogState;
        }
    });

    // ✅ امسح activeLinkPreviewData
    if (window.activeLinkPreviewData) {
        window.activeLinkPreviewData.postContent = null;
        window.activeLinkPreviewData.publicPostContent = null;
    }

    // ✅ امسح dataset.linkPreview وأعد تهيئة lastUrl
    ['postContent', 'publicPostContent'].forEach(id => {
        const ta = document.getElementById(id);
        if (ta) {
            delete ta.dataset.linkPreview;
            ta.value = '';
            if (typeof ta._resetLinkPreview === 'function') ta._resetLinkPreview();
        }
    });
}

                async loadPublicPosts(e = !1) {
                    try {
                        const t = document.getElementById("publicPostsFeed");
                        if (!t) return;
                        e &&
                            ((t.innerHTML =
                                '<div style="text-align:center; padding:40px; color:#65676b;"><i class="fas fa-spinner fa-spin"></i> جاري تحميل المنشورات...</div>'),
                            (this.lastPost = null),
                            (this.hasMorePosts = !0));
                        let o = db
                            .collection("posts")
                            .where("privacy", "==", "public")
                            .orderBy("timestamp", "desc")
                            .limit(10);
                        this.lastPost && !e && (o = o.startAfter(this.lastPost));
                        const n = await o.get();
                        if ((e && (t.innerHTML = ""), n.empty))
                            return (
                                e &&
                                    (t.innerHTML =
                                        '<div style="text-align:center; padding:40px; color:#65676b;">لا توجد منشورات عامة بعد</div>'),
                                void (this.hasMorePosts = !1)
                            );
                        (n.forEach((e) => {
                            (t.appendChild(this.createPublicPostElement(e.data(), e.id)),
                                (this.lastPost = e));
                        }),
                            n.size >= 10 && this.addLoadMoreButton(t));
                    } catch (e) {
                        console.error("❌ خطأ في تحميل المنشورات العامة:", e);
                        const t = document.getElementById("publicPostsFeed");
                        t &&
                            (t.innerHTML =
                                '<div style="text-align:center; padding:30px; color:#e41e3f;">حدث خطأ في التحميل</div>');
                    }
                }
                addLoadMoreButton(e) {
                    e.querySelector(".load-more-btn")?.remove();
                    const t = document.createElement("button");
                    ((t.className = "load-more-btn"),
                        (t.textContent = "تحميل المزيد"),
                        (t.onclick = () => {
                            ((t.disabled = !0),
                                (t.textContent = "جاري التحميل..."),
                                this.loadPublicPosts(!1));
                        }),
                        e.appendChild(t));
                }
                processPostContent(e) {
                    if (!e) return "";
                    const t = document.createElement("div");
                    return (
                        (t.textContent = e),
                        t.innerHTML.replace(
                            /(https?:\/\/[^\s]+)/g,
                            (e) =>
                                /* html */ `<a href="${e}" target="_blank" rel="noopener noreferrer" style="color:#216fdb;">${e}</a>`,
                        )
                    );
                }
createPublicPostElement(e, t) {
    const o = document.createElement("div");
    o.className = "public-post-item";
    o.dataset.postId = t;
    o._postData = e;

    const n = e.timestamp?.toDate ? this.formatDate(e.timestamp.toDate()) : "الآن";
    let i = "";
    e.imageUrl
        ? (i = /* html */ `
            <div class="public-post-media">
                <img src="${e.imageUrl}" alt="صورة" onclick="viewImage('${e.imageUrl}', '${e.userName}')" loading="lazy">
            </div>
        `)
        : e.videoData &&
          (i = /* html */ `
            <div class="public-post-media">
                ${window.createPublicVideoEmbed(e.videoData)}
            </div>
        `);

    // ✅ استخراج linkPreview من بيانات المنشور أو من المحتوى (نفس منطق createPostElement)
    let linkPreview = e.linkPreview;
    if (!linkPreview || !linkPreview.url) {
        const urlMatch = (e.content || '').match(/https?:\/\/[^\s"'<>]+/);
        if (urlMatch) {
            linkPreview = {
                url: urlMatch[0],
                domain: (() => { try { return new URL(urlMatch[0]).hostname.replace(/^www\./,''); } catch { return ''; } })(),
                title: '',
                description: '',
                image: ''
            };
        }
    }

    // ✅ بناء حاوية OG — نفس منطق createPostElement
    const ogHtml = linkPreview && linkPreview.url
        ? `<div class="post-og-container" data-og-state="success" style="margin:10px 0; position:relative; z-index:1;">
             ${window.buildOgContainerHTML({
                 ...linkPreview,
                 domain: linkPreview.domain || (() => { try { return new URL(linkPreview.url).hostname.replace(/^www\./,''); } catch { return ''; } })()
             })}
           </div>`
        : '<div class="post-og-container" style="margin:10px 0;"></div>';

    const s = window.authSystem?.currentUser?.uid === e.userId,
        r = e.likes?.includes(window.authSystem?.currentUser?.uid),
        a = this.processPostContent(e.content),
        l = Array.isArray(e.viewedBy) ? e.viewedBy.length : e.views || 0,
        d = e.likes?.length || 0,
        c = e.comments?.length || 0,
        u = e.shares || 0,
        p = s
            ? /* html */ `
                <a class="public-post-options-item edit" onclick="editPublicPost('${t}')">
                    <img src="svg-bank/write-content-icon.svg" width="15" alt="" style="filter: invert(53%) sepia(72%) saturate(2680%) hue-rotate(326deg) brightness(101%) contrast(96%);">
                    <span>تعديل</span>
                </a>
                <a class="public-post-options-item delete" onclick="confirmDeletePublicPost('${t}')">
                    <img src="trash-FABRICA.svg" alt="" width="15" height="15" style="filter: invert(53%) sepia(72%) saturate(2680%) hue-rotate(326deg) brightness(101%) contrast(96%);">
                    <span>حذف</span>
                </a>
            `
            : /* html */ `
                <a class="public-post-options-item" onclick="reportPublicPost('${t}')">
                    <img src="svg-bank/flag-2-svgrepo-com.svg" alt="" width="15" height="15">
                    إبلاغ
                </a>
            `;

    o.innerHTML = /* html */ `
        <div class="public-post-user">
            <img src="${e.userPhoto || "user.svg"}" onclick="viewUserProfile('${e.userId}')" style="cursor:pointer; width:40px; height:40px; border-radius:50%; object-fit:cover;">
            <div style="flex:1; display:flex; flex-direction:column;">
                <div class="public-post-username" style="font-weight:bold; color:#050505;">${e.userName}</div>
                <div class="public-post-time" style="font-size:12px; color:#65676b;">${n}</div>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
                <span>🌍 عام</span>
                <div class="post-options-wrapper" style="position:relative;">
                    <button class="public-post-options-btn" onclick="togglePublicPostMenu('${t}', event)">
                        <img src="3-dots.svg" width="14" alt="" style="vertical-align: middle;">
                    </button>
                    <div class="public-post-options-menu" id="publicPostMenu-${t}">
                        ${p}
                    </div>
                </div>
            </div>
        </div>

        <div class="public-post-content" style="margin-bottom: 10px;">${a}</div>

        ${i}
        ${ogHtml}

        <div class="public-post-actions">
            <button class="public-post-action-btn ${r ? "liked" : ""}" data-like-btn="${t}" onclick="window.toggleUnifiedLike('${t}', this)">
                <img src="svg-bank/like-icon.svg" width="14" height="14" alt="" style="${r ? "filter: invert(39%) sepia(93%) saturate(1850%) hue-rotate(199deg) brightness(96%) contrast(94%); opacity: 1;" : "opacity: 0.7;"} vertical-align: middle; margin-left: 6px;">
                <span>(<bdi data-like-count="${t}">${d}</bdi>)</span>
            </button>
            <button class="public-post-action-btn" onclick="window.focusUnifiedComment('${t}')">
                <img src="svg-bank/comment-icon.svg" width="14" height="14" alt="" style="opacity: 0.7; vertical-align: middle; margin-left: 6px;">
                <span>(<bdi data-comment-count="${t}">${c}</bdi>)</span>
            </button>
            <button class="public-post-action-btn" onclick="window.shareUnifiedPost('${t}')">
                <img src="svg-bank/share-icon.svg" width="14" height="14" alt="" style="opacity: 0.7; vertical-align: middle; margin-left: 6px;">
                <span>(<bdi data-share-count="${t}">${u}</bdi>)</span>
            </button>
            <span class="public-post-action-btn post-views" style="cursor:default;">
                <img src="svg-bank/view-icon.svg" width="14" height="14" alt="" style="opacity: 0.7; vertical-align: middle; margin-left: 6px;">
                <span>(<bdi data-view-count="${t}">${l}</bdi>)</span>
            </span>
        </div>

        ${"function" == typeof renderPostCommentsSection ? renderPostCommentsSection(e, t) : ""}
    `;

    window.postViewObserver?.observe(o);
    return o;
}
                formatDate(e) {
                    const t = new Date(),
                        o = Math.floor((t - e) / 6e4);
                    if (o < 1) return "الآن";
                    if (o < 60) return `قبل ${o} دقيقة`;
                    const n = Math.floor(o / 60);
                    if (n < 24) return `قبل ${n} ساعة`;
                    const i = Math.floor(n / 24);
                    return i < 7
                        ? `قبل ${i} يوم`
                        : e.toLocaleDateString("ar-LB", {
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                          });
                }
                showMessage(e, t) {
                    const o = document.createElement("div");
                    ((o.className = `upload-status ${t}`),
                        (o.textContent = e),
                        document.body.appendChild(o),
                        setTimeout(() => o.remove(), 3e3));
                }
            }

            function openForgotPasswordModal() {
                const e = document.getElementById("loginEmail").value;
                e && (document.getElementById("resetEmail").value = e);
                document.getElementById("forgotPasswordModal").style.display = "flex";
                const t = document.getElementById("resetMessage");
                ((t.style.display = "none"),
                    (t.innerHTML = ""),
                    setTimeout(() => {
                        document.getElementById("resetEmail").focus();
                    }, 100));
            }

            function closeForgotPasswordModal() {
                ((document.getElementById("forgotPasswordModal").style.display = "none"),
                    (document.getElementById("resetEmail").value = ""));
            }
            async function sendPasswordReset() {
                const e = document.getElementById("resetEmail").value.trim(),
                    t = document.getElementById("resetMessage");
                if (((t.style.display = "none"), (t.innerHTML = ""), e))
                    if (validateEmail(e))
                        try {
                            const t = document.getElementById("sendResetBtn"),
                                o = t.innerHTML;
                            ((t.innerHTML =
                                '<img src="svg-bank/spinner.svg" alt="Loading" class="custom-spin" style="width: 16px; height: 16px; vertical-align: middle; margin-left: 6px;" /> جاري الإرسال...'),
                                (t.disabled = !0),
                                await firebase.auth().sendPasswordResetEmail(e),
                                showResetMessage(
                                    "تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني. يرجى التحقق من صندوق الوارد.",
                                    "success",
                                ),
                                (t.innerHTML = '<i class="fas fa-check"></i> تم الإرسال'),
                                setTimeout(() => {
                                    (closeForgotPasswordModal(),
                                        (t.innerHTML = o),
                                        (t.disabled = !1));
                                }, 3e3));
                        } catch (e) {
                            console.error("خطأ في إعادة تعيين كلمة المرور:", e);
                            const t = document.getElementById("sendResetBtn");
                            ((t.innerHTML =
                                '<img src="Fox-plane-icon.svg" width="16" alt="" style="filter: brightness(0) invert(1); vertical-align: middle;">'),
                                (t.disabled = !1));
                            let o = "حدث خطأ أثناء إرسال رابط إعادة التعيين";
                            switch (e.code) {
                                case "auth/user-not-found":
                                    o = "لا يوجد حساب مرتبط بهذا البريد الإلكتروني";
                                    break;
                                case "auth/invalid-email":
                                    o = "البريد الإلكتروني غير صالح";
                                    break;
                                case "auth/too-many-requests":
                                    o =
                                        "تم طلب العديد من محاولات إعادة التعيين. يرجى المحاولة لاحقاً";
                                    break;
                                case "auth/network-request-failed":
                                    o = "خطأ في الاتصال بالشبكة. يرجى التحقق من اتصالك بالإنترنت";
                            }
                            showResetMessage(o, "error");
                        }
                    else showResetMessage("البريد الإلكتروني غير صالح", "error");
                else showResetMessage("يرجى إدخال البريد الإلكتروني", "error");
            }

           function showResetMessage(e, t = "info") {
                const o = document.getElementById("resetMessage");
                ((o.innerHTML = `<div style="display: flex; align-items: center; gap: 10px;"><i class="fas ${"success" === t ? "fa-check-circle" : "fa-exclamation-circle"}" style="color: ${"success" === t ? "#2e7d32" : "#d32f2f"}"></i><span>${e}</span></div>`),
                    (o.style.display = "block"),
                    (o.style.background = "success" === t ? "#e8f5e9" : "#ffeaea"),
                    (o.style.color = "success" === t ? "#2e7d32" : "#d32f2f"),
                    (o.style.borderColor = "success" === t ? "#c8e6c9" : "#ffcdd2"));
            }


            function validateEmail(e) {
                return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
            }

            function setupForgotPasswordListeners() {
                const e = document.getElementById("forgotPasswordLink");
                e &&
                    e.addEventListener("click", function (e) {
                        (e.preventDefault(), openForgotPasswordModal());
                    });
                const t = document.getElementById("closeForgotPassword");
                t && t.addEventListener("click", closeForgotPasswordModal);
                const o = document.getElementById("cancelResetBtn");
                o && o.addEventListener("click", closeForgotPasswordModal);
                const n = document.getElementById("sendResetBtn");
                n && n.addEventListener("click", sendPasswordReset);
                const i = document.getElementById("resetEmail");
                (i &&
                    i.addEventListener("keypress", function (e) {
                        "Enter" === e.key && sendPasswordReset();
                    }),
                    document.addEventListener("keydown", function (e) {
                        "Escape" === e.key && closeForgotPasswordModal();
                    }));
                const s = document.getElementById("forgotPasswordModal");
                s &&
                    s.addEventListener("click", function (e) {
                        e.target === s && closeForgotPasswordModal();
                    });
            }

            function initializePasswordResetSystem() {
                setupForgotPasswordListeners();
            }

            function ytCardInner(e, t) {
                const o = t || "";
                return `\n    ${
                    o
                        ? /* html */ `
      <div class="video-title"
           style="position:absolute;top:0;left:0;right:0;z-index:2;padding:10px 14px;
                  font-size:15px;font-weight:600;color:#fff;
                  background:linear-gradient(to bottom, rgba(0,0,0,0.75), transparent);">
        ${o}
      </div>`: ""
}
<div style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:54px; height:38px;">
    <svg viewBox="0 0 68 48" style="width:100%; height:100%; display:block; filter:drop-shadow(0 3px 10px rgba(0,0,0,0.45));">
        <path fill="#ff0000" d="M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55 C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19 C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z"></path>
        <path fill="#ffffff" d="M 45,24 27,14 27,34"></path>
    </svg>
</div>
`;
}


            function stopAllActiveVideos(e) {
                (document.querySelectorAll("video").forEach((t) => {
                    t === e || t.paused || t.pause();
                }),
                    document.querySelectorAll('.yt-box[data-active="1"]').forEach((t) => {
                        if (e && t.contains(e)) return;
                        const o = t.getAttribute("data-id") || "",
                            n = t.getAttribute("data-title") || "";
                        (t.removeAttribute("data-active"),
                            (t.style.backgroundImage = o
                                ? `url('https://img.youtube.com/vi/${o}/hqdefault.jpg')`
                                : ""),
                            (t.innerHTML = ytCardInner(o, n)));
                    }));
            }

            function startYouTubeVideo(e) {
                if ("1" === e.getAttribute("data-active")) return;
                stopAllActiveVideos(null);
                const t = (e.getAttribute("data-id") || "").trim();
                if (!t) return;
                (e.setAttribute("data-active", "1"), (e.innerHTML = ""));
                const o = document.createElement("iframe");
                ((o.src = `https://www.youtube.com/embed/${t}?autoplay=1&rel=0`),
                    o.setAttribute("referrerpolicy", "strict-origin-when-cross-origin"),
                    (o.style.cssText =
                        "position:absolute;top:0;left:0;width:100%;height:100%;border:0;"),
                    (o.allow =
                        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"),
                    (o.allowFullscreen = !0),
                    e.appendChild(o));
            }
            ((window.createPublicPost = () => window.publicPostsManager?.createPublicPost()),
                (window.removePublicPostImage = () =>
                    window.publicPostsManager?.removePublicPostImage()),
                (window.previewPublicPostImage = (e) =>
                    window.publicPostsManager?.previewPublicPostImage(e)),
              (window.createPublicVideoEmbed = function (e) {
    if (!e) return "";

    // 1. الفيديو المرفوع مباشرة
    if ("direct_video" === e.type && e.url) {
        return `
            <div style="margin:15px 0; border-radius:12px; overflow:hidden; background:#000;">
                <video controls preload="metadata" playsinline style="width:100%; max-height:480px; display:block; border-radius:12px;">
                    <source src="${e.url}" type="video/mp4">
                </video>
            </div>
        `;
    }

    // 2. فيديوهات و Reels فيسبوك
    if ("facebook" === e.type && e.url) {
        const fbPlayerUrl = new URL("https://facebook.com");
        fbPlayerUrl.pathname = "/plugins/video.php";
        fbPlayerUrl.searchParams.set("href", e.url);
        fbPlayerUrl.searchParams.set("show_text", "false");
        fbPlayerUrl.searchParams.set("width", "560");
        fbPlayerUrl.searchParams.set("height", "315");

        return `
            <div class="fb-video-box" style="margin:15px 0; border-radius:12px; overflow:hidden; background:#000;">
                <div style="position:relative; padding-bottom:56.25%; height:0; overflow:hidden;">
                    <iframe src="${fbPlayerUrl.toString()}"
                            style="position:absolute; top:0; left:0; width:100%; height:100%; border:0;"
                            scrolling="no" frameborder="0" allowfullscreen="true"
                            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                            loading="lazy"></iframe>
                </div>
            </div>
        `;
    }

    // 3. فيديوهات YouTube و YouTube Shorts
    if ("youtube" === e.type && e.id) {
        return `
            <div class="yt-box" data-id="${e.id}" onclick="startYouTubeVideo(this)" style="margin:15px 0; position:relative; padding-bottom:56.25%; border-radius:12px; overflow:hidden; background:#18191a; cursor:pointer; background-image:url('https://img.youtube.com/vi/${e.id}/hqdefault.jpg'); background-size:cover; background-position:center;">
                <div style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:68px; height:48px; display:flex; align-items:center; justify-content:center;">
                    <svg viewBox="0 0 68 48" style="width: 100%; height: 100%; display: block; filter: drop-shadow(0 3px 10px rgba(0,0,0,0.45));">
                        <path fill="#ff0000" d="M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55 C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19 C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z"></path>
                        <path fill="#ffffff" d="M 45,24 27,14 27,34"></path>
                    </svg>
                </div>
            </div>
        `;
    }

    // 4. رابط فيديو نصي مباشر
    if ("string" == typeof e) {
        return `
            <div style="margin:15px 0; border-radius:12px; overflow:hidden; background:#000;">
                <video controls preload="metadata" style="width:100%; max-height:480px; display:block;">
                    <source src="${e}" type="video/mp4">
                </video>
            </div>
        `;
    }

    return "";
}),

(window.openVideoOptions = function (e) {
    const t = document.getElementById("video-options-modal");
    t && t.remove();
    const o = document.createElement("div");
    ((o.id = "video-options-modal"),
        (o.style.cssText =
            "position:fixed; inset:0; background:rgba(0,0,0,0.55); display:flex; align-items:center; justify-content:center; z-index:999999; direction:rtl;"),
        (o.onclick = (e) => {
            e.target === o && o.remove();
        }),
        (o.innerHTML = `
            <div style="background:#fff; border-radius:14px; padding:20px; width:90%; max-width:380px;">
                <h3 style="margin:0 0 16px; text-align:center; font-size:18px;">إضافة فيديو</h3>
                <button onclick="window.chooseVideoFile('${e}')" style="width:100%; padding:14px; margin-bottom:10px; border:none; border-radius:10px; background:#1877f2; color:#fff; font-size:15px; cursor:pointer;">
                    <i class="fas fa-upload"></i> رفع فيديو من الجهاز
                </button>
                <button onclick="window.chooseVideoLink('${e}')" style="width:100%; padding:14px; border:none; border-radius:10px; background:#e4e6eb; font-size:15px; cursor:pointer;">
                    <i class="fas fa-link"></i> إدخال رابط فيديو
                </button>
                <button onclick="document.getElementById('video-options-modal').remove()" style="width:100%; margin-top:10px; padding:8px; border:none; background:none; color:#65676b; cursor:pointer;">
                    إلغاء
                </button>
            </div>
        `),
        document.body.appendChild(o));
}),
(window.chooseVideoFile = function (e) {
    (document.getElementById("video-options-modal")?.remove(),
        document
            .getElementById(
                "public" === e ? "publicVideoFileInput" : "videoFileInput",
            )
            ?.click());
}),
(window.chooseVideoLink = function (e) {
    if ((document.getElementById("video-options-modal")?.remove(), "public" === e))
        window.publicPostsManager?.showVideoLinkInput();
    else {
        const e = document.getElementById("videoLinkContainer");
        e &&
            ((e.style.display = "block"),
            document.getElementById("videoLinkInput")?.focus());
    }
}),
(window.previewPostImage = function (e) {
    window.postManager?.previewPostImage && window.postManager.previewPostImage(e);
}),
(window.postManager = new PostManager()),
(window.commentOnPublicPost = async function (e) {
    const t = prompt("اكتب تعليقك:");
    if (!t || !t.trim()) return;
    const o = window.authSystem?.currentUser;
    if (o)
        try {
            const n = window.authSystem.getUserData(),
                i = {
                    userId: o.uid,
                    userName: n?.name || "مستخدم",
                    userPhoto: n?.profilePicture || "user.svg",
                    text: t,
                    createdAt: new Date().toISOString(),
                };
            (await db
                .collection("posts")
                .doc(e)
                .update({
                    comments: firebase.firestore.FieldValue.arrayUnion(i),
                }),
                window.publicPostsManager &&
                    window.publicPostsManager.showMessage(
                        "تم إضافة تعليقك",
                        "success",
                    ));
        } catch (e) {
            console.error("Error adding comment:", e);
        }
    else alert("يجب تسجيل الدخول أولاً");
}),

(window.sharePublicPost = async function (e) {
    if (confirm("هل تريد مشاركة هذا المنشور؟"))
        try {
            (await db
                .collection("posts")
                .doc(e)
                .update({
                    shares: firebase.firestore.FieldValue.increment(1),
                }),
                window.publicPostsManager &&
                    window.publicPostsManager.showMessage(
                        "تمت المشاركة بنجاح!",
                        "success",
                    ));
        } catch (e) {
            console.error("Error sharing post:", e);
        }
}),
(window.togglePublicPostMenu = function (e) {
    const t = document.getElementById(`publicPostMenu-${e}`);
    t &&
        (t.classList.toggle("active"),
        document.querySelectorAll(".public-post-options-menu").forEach((t) => {
            t.id !== `publicPostMenu-${e}` && t.classList.remove("active");
        }));
}),
document.addEventListener("click", (e) => {
    e.target.closest(".public-post-options-btn") ||
        e.target.closest(".public-post-options-menu") ||
        document.querySelectorAll(".public-post-options-menu").forEach((e) => {
            e.classList.remove("active");
        });
}),
window.addEventListener("scroll", () => {
    document.querySelectorAll(".public-post-options-menu").forEach((e) => {
        e.classList.remove("active");
    });
}),
document.addEventListener("DOMContentLoaded", function () {
    setTimeout(() => {
        initializePasswordResetSystem();
    }, 1e3);
}),
window.addEventListener("beforeunload", () => stopAllActiveVideos(null)),
document.addEventListener(
    "play",
    (e) => {
        e.target && "VIDEO" === e.target.tagName && stopAllActiveVideos(e.target);
    },
    !0,
),
document.addEventListener(
    "click",
    (e) => {
        e.target.closest(
            ".nav-item, .tab-btn, .friend-tab, [data-page], [data-tab]",
        ) && stopAllActiveVideos(null);
    },
    !0,
),
document.addEventListener("visibilitychange", () => {
    document.hidden && stopAllActiveVideos(null);
}),
(window.toggleCommentsVisibility = function (e, t = !1) {
    document.querySelectorAll(`#comments-list-${e}`).forEach((o) => {
        const n = "true" === o.getAttribute("data-open"),
            i = !!t || !n;
        ((o.style.display = i ? "block" : "none"),
            o.setAttribute("data-open", i ? "true" : "false"));
        const s = o.querySelectorAll(".unified-comment-item").length;
        document.querySelectorAll(`[data-toggle-comments="${e}"]`).forEach((e) => {
            if (s > 0) {
                e.style.display = "flex";
                const t = e.querySelector("span");
                t && (t.textContent = i ? "إخفاء التعليقات" : `إظهار الكل (${s})`);
            }
        });
    });
}),
(window.toggleCommentMenu = function (e, t) {
    e.stopPropagation();
    const o = e.currentTarget,
        n =
            o?.parentElement?.querySelector(".comment-options-dropdown") ||
            document.getElementById(t);
    if (
        (document.querySelectorAll(".comment-options-dropdown").forEach((e) => {
            e !== n &&
                ((e.style.display = "none"),
                e.parentElement?.classList.remove("active"));
        }),
        n)
    ) {
        const e = "block" !== n.style.display;
        ((n.style.display = e ? "block" : "none"),
            n.parentElement?.classList.toggle("active", e));
    }
}),
document.addEventListener("click", () => {
    document.querySelectorAll(".comment-options-dropdown").forEach((e) => {
        ((e.style.display = "none"), e.parentElement?.classList.remove("active"));
    });
}),
(window.editUnifiedComment = async function (e, t, o = "") {
    try {
        const n = firebase.auth().currentUser;
        if (!n) return;
        const i = t ? `[data-comment-id="${t}"]` : `[data-comment-time="${o}"]`,
            s = document.querySelector(i),
            r = s ? s.querySelector(".comment-text-body") : null,
            a = r ? r.textContent : "",
            l = prompt("تعديل التعليق:", a);
        if (null === l || "" === l.trim() || l.trim() === a) return;
        const d = l.trim(),
            c = db.collection("posts").doc(e),
            u = await c.get();
        if (!u.exists) return;
        const p = u.data().comments || [],
            m = p.findIndex((e) => (t && e.id === t) || (o && e.createdAt === o));
        if (-1 === m) return;
        if (p[m].userId !== n.uid)
            return void alert("لا تملك صلاحية تعديل هذا التعليق");
        ((p[m].text = d),
            (p[m].edited = !0),
            await c.update({
                comments: p,
            }),
            document.querySelectorAll(i).forEach((e) => {
                const t = e.querySelector(".comment-text-body");
                t && (t.textContent = d);
                const o = e.querySelector(".comment-edited-badge");
                o && (o.style.display = "inline");
            }));
    } catch (e) {
        (console.error("Error editing comment:", e), alert("تعذر تعديل التعليق"));
    }
}),
(window.renderPostCommentsSection = function (e, t) {
    const o = Array.isArray(e.comments) ? e.comments : [],
        n =
            "function" == typeof generateAvatarSVG
                ? generateAvatarSVG("م", 32)
                : "user.svg",
        i = firebase.auth().currentUser ? firebase.auth().currentUser.uid : null,
        s = o
            .map((o, s) => {
                const r = o.userName || "مستخدم",
                    a =
                        o.userPhoto ||
                        ("function" == typeof generateAvatarSVG
                            ? generateAvatarSVG(r, 32)
                            : n),
                    l = (o.text || "")
                        .replace(/&/g, "&amp;")
                        .replace(/</g, "&lt;")
                        .replace(/>/g, "&gt;");
                let d = "";
                if (o.timestamp && o.timestamp.toDate)
                    d = o.timestamp.toDate().toLocaleTimeString("ar-LB", {
                        hour: "2-digit",
                        minute: "2-digit",
                    });
                else if (o.createdAt) {
                    const e = new Date(o.createdAt);
                    isNaN(e.getTime()) ||
                        (d = e.toLocaleTimeString("ar-LB", {
                            hour: "2-digit",
                            minute: "2-digit",
                        }));
                }
                const c = o.id || "",
                    u = o.createdAt || "",
                    p = `comment-menu-${c || `old-${s}-${t}`}`,
                    m = i && o.userId === i,
                    g = i && (o.userId === i || e.userId === i),
                    h = m || g;
         return `
    <div class="unified-comment-item" data-comment-id="${c}" data-comment-time="${u}" style="display:flex; gap:10px; align-items:flex-start; margin-bottom:10px; position:relative;">
        <img src="${a}" alt="${r}" onclick="window.viewFriendProfile && window.viewFriendProfile('${o.userId}')"
             style="width:32px; height:32px; border-radius:50%; object-fit:cover; cursor:pointer; flex-shrink:0;"
             onerror="this.onerror=null; this.src='${n}';">

        <div style="background:#f0f2f5; padding:8px 14px; border-radius:16px; max-width:80%; word-break:break-word;">
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:2px;">
                <strong style="font-size:13px; color:#050505; cursor:pointer;" onclick="window.viewFriendProfile && window.viewFriendProfile('${o.userId}')">${r}</strong>
                ${d ? `<span style="font-size:11px; color:#65676b;">${d}</span>` : ""}
                <span class="comment-edited-badge" style="font-size:10px; color:#65676b; display:${o.edited ? "inline" : "none"};">(معدّل)</span>
            </div>
            <p class="comment-text-body" style="margin:0; font-size:14px; color:#1c1e21; line-height:1.4;">${l}</p>
        </div>

        ${
            h
                ? `
                    <div class="comment-menu-wrapper" style="position:relative; align-self:center;">
                        <button type="button" onclick="window.toggleCommentMenu(event, '${p}')"
                                style="background:none; border:none; cursor:pointer; width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center;"
                                title="خيارات">
                            <img src="3-dots.svg" width="13" alt="" style="opacity: 0.7;">
                        </button>

                        <div id="${p}" class="comment-options-dropdown"
                             style="display:none; position:absolute; bottom:32px; left:0; background:#fff; border:1px solid #ddd; border-radius:8px; box-shadow:0 4px 12px rgba(0,0,0,0.18); z-index:9999; min-width:140px; white-space:nowrap;">
                            ${
                                m
                                    ? `
                                        <button type="button" onclick="window.editUnifiedComment('${t}', '${c}', '${u}')"
                                                style="width:100%; text-align:right; padding:8px 12px; border:none; background:none; cursor:pointer; font-size:13px; color:#1c1e21; display:flex; align-items:center; gap:8px;">
                                            <img src="svg-bank/write-content-icon.svg"
                                                 alt="Edit"
                                                 style="width:16px; height:16px; flex-shrink:0; filter: invert(22%) sepia(87%) saturate(4756%) hue-rotate(341deg) brightness(93%) contrast(93%);" />
                                            تعديل التعليق
                                        </button>
                                    `
                                    : ""
                            }

                            ${
                                g
                                    ? `
                                        <button type="button" onclick="window.deleteUnifiedComment('${t}', '${c}', '${u}')"
                                                style="width:100%; text-align:right; padding:8px 12px; border:none; border-top:1px solid #f0f2f5; background:none; cursor:pointer; font-size:13px; color:#e41e3f; display:flex; align-items:center; gap:8px;">
                                            <img src="trash-FABRICA.svg"
                                                 alt="Delete"
                                                 style="width:16px; height:16px; flex-shrink:0; filter: invert(22%) sepia(87%) saturate(4756%) hue-rotate(341deg) brightness(93%) contrast(93%);" />
                                            حذف التعليق
                                        </button>
                                    `
                                    : ""
                            }
                        </div>
                    </div>
                `
                : ""
        }
    </div>
`;
})
.join(""),
r =
    o.length > 0
        ? `
            <button type="button" class="toggle-comments-btn" data-toggle-comments="${t}" onclick="window.toggleCommentsVisibility('${t}')"
                    style="background:none; border:none; color:#65676b; font-size:13px; font-weight:600; cursor:pointer; padding:4px 0 8px; display:flex; align-items:center; gap:6px;">
                <img src="svg-bank/comment-icon.svg"
                     alt="Comments"
                     style="width: 16px; height: 16px; vertical-align: middle; flex-shrink: 0;" />
                <span>إظهار الكل (${o.length})</span>
            </button>
        `
        : `
            <button type="button" class="toggle-comments-btn" data-toggle-comments="${t}" onclick="window.toggleCommentsVisibility('${t}')"
                    style="display:none; background:none; border:none; color:#65676b; font-size:13px; font-weight:600; cursor:pointer; padding:4px 0 8px; align-items:center; gap:6px;">
                <img src="svg-bank/comment-icon.svg"
                     alt="Comments"
                     style="width: 16px; height: 16px; vertical-align: middle; flex-shrink: 0;" />
                <span>إخفاء التعليقات</span>
            </button>
        `;
return `
    <div class="unified-comments-wrapper" id="comments-wrapper-${t}" style="margin-top:10px; padding-top:10px; border-top:1px solid #e4e6eb;">
        ${r}
        <div class="unified-comments-list" id="comments-list-${t}" data-open="false" style="display:none; overflow:visible; margin-bottom:10px;">
            ${s}
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
            <input type="text" id="comment-input-${t}" placeholder="اكتب تعليقاً..."
                   onkeypress="if(event.key==='Enter') window.submitUnifiedComment('${t}')"
                   style="flex:1; padding:9px 15px; border:1px solid #ccd0d5; border-radius:20px; font-size:14px; background:#f0f2f5; outline:none;">
            <button type="button" class="submit-comment-btn" onclick="window.submitUnifiedComment('${t}')">
                <span></span>
                <img src="Fox-plane-icon.svg" width="16" alt="" style="filter: brightness(0) invert(1); vertical-align: middle;">
            </button>
        </div>
    </div>
`;
}),



                (window.submitUnifiedComment = async function (e) {
                    const t = firebase.auth().currentUser;
                    if (!t) return void alert("يجب تسجيل الدخول لإضافة تعليق");
                    const o = document.querySelectorAll(`#comment-input-${e}`);
                    let n = null,
                        i = "";
                    if (
                        (o.forEach((e) => {
                            e.value.trim() && ((n = e), (i = e.value.trim()));
                        }),
                        i)
                    )
                        try {
                            n && (n.disabled = !0);
                            const o = window.authSystem?.getUserData() || {},
                                s = o.name || t.displayName || "مستخدم",
                                r =
                                    o.profilePicture ||
                                    t.photoURL ||
                                    ("function" == typeof generateAvatarSVG
                                        ? generateAvatarSVG(s, 32)
                                        : ""),
                                a = Date.now().toString(),
                                l = new Date().toISOString(),
                                d = {
                                    id: a,
                                    userId: t.uid,
                                    userName: s,
                                    userPhoto: r,
                                    text: i,
                                    createdAt: l,
                                };
                            await db
                                .collection("posts")
                                .doc(e)
                                .update({
                                    comments: firebase.firestore.FieldValue.arrayUnion(d),
                                });
                            const c = i
                                    .replace(/&/g, "&amp;")
                                    .replace(/</g, "&lt;")
                                    .replace(/>/g, "&gt;"),
                                u = new Date().toLocaleTimeString("ar-LB", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                }),
                                p = `comment-menu-${a}`;
                          (document.querySelectorAll(`#comments-list-${e}`).forEach((t) => {
    const o = /* html */ `
        <div class="unified-comment-item" data-comment-id="${a}" data-comment-time="${l}" style="display:flex; gap:10px; align-items:flex-start; margin-bottom:10px; position:relative;">
            <img src="${r}" alt="${s}" style="width:32px; height:32px; border-radius:50%; object-fit:cover; flex-shrink:0;">
            <div style="background:#f0f2f5; padding:8px 14px; border-radius:16px; max-width:80%; word-break:break-word;">
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:2px;">
                    <strong style="font-size:13px; color:#050505;">${s}</strong>
                    <span style="font-size:11px; color:#65676b;">${u}</span>
                    <span class="comment-edited-badge" style="font-size:10px; color:#65676b; display:none;">(معدّل)</span>
                </div>
                <p class="comment-text-body" style="margin:0; font-size:14px; color:#1c1e21; line-height:1.4;">${c}</p>
            </div>
            <div class="comment-menu-wrapper" style="position:relative; align-self:center;">
                <button type="button" onclick="window.toggleCommentMenu(event, '${p}')"
                        style="background:none; border:none; cursor:pointer; width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center;"
                        title="خيارات">
                    <img src="3-dots.svg" width="13" alt="" style="opacity: 0.7;">
                </button>

                <div id="${p}" class="comment-options-dropdown"
                     style="display:none; position:absolute; bottom:32px; left:0; background:#fff; border:1px solid #ddd; border-radius:8px; box-shadow:0 4px 12px rgba(0,0,0,0.18); z-index:9999; min-width:140px; white-space:nowrap;">
                    <button type="button" onclick="window.editUnifiedComment('${e}', '${a}', '${l}')"
                            style="width:100%; text-align:right; padding:8px 12px; border:none; background:none; cursor:pointer; font-size:13px; color:#1c1e21; display:flex; align-items:center; gap:8px;">
                        <i class="fas fa-edit" style="color:#1877f2;"></i> تعديل التعليق
                    </button>
                    <button type="button" onclick="window.deleteUnifiedComment('${e}', '${a}', '${l}')"
                            style="width:100%; text-align:right; padding:8px 12px; border:none; border-top:1px solid #f0f2f5; background:none; cursor:pointer; font-size:13px; color:#e41e3f; display:flex; align-items:center; gap:8px;">
                        <i class="fas fa-trash-alt"></i> حذف التعليق
                    </button>
                </div>
            </div>
        </div>
    `;
    (t.insertAdjacentHTML("beforeend", o),
        (t.scrollTop = t.scrollHeight));
}),

                                "function" == typeof window.toggleCommentsVisibility &&
                                    window.toggleCommentsVisibility(e, !0),
                                document
                                    .querySelectorAll(`[data-comment-count="${e}"]`)
                                    .forEach((e) => {
                                        const t = parseInt(e.textContent) || 0;
                                        e.textContent = t + 1;
                                    }),
                                n && ((n.value = ""), (n.disabled = !1), n.focus()));
                        } catch (e) {
                            (console.error("Error adding comment:", e),
                                n && (n.disabled = !1),
                                alert("تعذر إرسال التعليق"));
                        }
                }),
                (window.deleteUnifiedComment = async function (e, t, o = "") {
                    if (confirm("هل أنت متأكد من حذف هذا التعليق؟"))
                        try {
                            const n = firebase.auth().currentUser;
                            if (!n) return;
                            const i = db.collection("posts").doc(e),
                                s = await i.get();
                            if (!s.exists) return;
                            const r = s.data(),
                                a = r.comments || [],
                                l = a.find((e) => (t && e.id === t) || (o && e.createdAt === o));
                            if (!l) return;
                            if (l.userId !== n.uid && r.userId !== n.uid)
                                return void alert("لا تملك صلاحية حذف هذا التعليق");
                            const d = a.filter((e) => e !== l);
                            await i.update({
                                comments: d,
                            });
                            const c = t ? `[data-comment-id="${t}"]` : `[data-comment-time="${o}"]`;
                            (document.querySelectorAll(c).forEach((e) => e.remove()),
                                document
                                    .querySelectorAll(`[data-comment-count="${e}"]`)
                                    .forEach((e) => {
                                        const t = parseInt(e.textContent) || 0;
                                        e.textContent = Math.max(0, t - 1);
                                    }),
                                document
                                    .querySelectorAll(`[data-toggle-comments="${e}"]`)
                                    .forEach((t) => {
                                        if (0 === d.length) t.style.display = "none";
                                        else {
                                            const o = document.getElementById(`comments-list-${e}`),
                                                n = o && "true" === o.getAttribute("data-open");
                                            t.querySelector("span").textContent = n
                                                ? "إخفاء التعليقات"
                                                : `إظهار الكل (${d.length})`;
                                        }
                                    }));
                        } catch (e) {
                            (console.error("Error deleting comment:", e),
                                alert("تعذر حذف التعليق"));
                        }
                }),
                (window.toggleUnifiedLike = async function (e, t) {
                    const o = firebase.auth().currentUser;
                    if (o)
                        try {
                            const t = db.collection("posts").doc(e),
                                n = await t.get();
                            if (!n.exists) return;
                            const i = Array.isArray(n.data().likes) ? n.data().likes : [],
                                s = i.includes(o.uid);
                            s
                                ? await t.update({
                                      likes: firebase.firestore.FieldValue.arrayRemove(o.uid),
                                  })
                                : await t.update({
                                      likes: firebase.firestore.FieldValue.arrayUnion(o.uid),
                                  });
                            const r = s ? Math.max(0, i.length - 1) : i.length + 1,
                                a = !s;
                            (document.querySelectorAll(`[data-like-btn="${e}"]`).forEach((e) => {
                                (e.classList.toggle("liked", a),
                                    (e.style.color = a ? "#1877f2" : ""));
                                const t = e.querySelector("i");
                                t &&
                                    t &&
                                    (a
                                        ? ((t.style.filter =
                                              "invert(39%) sepia(93%) saturate(1850%) hue-rotate(199deg) brightness(96%) contrast(94%)"),
                                          (t.style.opacity = "1"))
                                        : ((t.style.filter = "none"), (t.style.opacity = "0.7")));
                            }),
                                document
                                    .querySelectorAll(`[data-like-count="${e}"]`)
                                    .forEach((e) => {
                                        e.textContent = r;
                                    }));
                        } catch (e) {
                            console.error("❌ خطأ في الإعجاب:", e);
                        }
                    else alert("يجب تسجيل الدخول أولاً");
                }),
                (window.executeShareAction = async function (e) {
                    const t = window._currentShareData;
                    if (!t) return;
                    const { postId: o, postUrl: n, shareText: i } = t;
                    try {
                        if ("copy" === e) {
                            if (navigator.clipboard && window.isSecureContext)
                                await navigator.clipboard.writeText(n);
                            else {
                                const e = document.getElementById("share-url-input");
                                e && (e.select(), document.execCommand("copy"));
                            }
                            window.authSystem &&
                                window.authSystem.showMessage("تم نسخ الرابط!", "success");
                        } else
                            "whatsapp" === e
                                ? window.open(
                                      "https://whatsapp.com{encodeURIComponent(shareText + '\n' + postUrl)}",
                                      "_blank",
                                      "noopener,noreferrer",
                                  )
                                : "twitter" === e
                                  ? window.open(
                                        `https://twitter.com/intent/tweet?text=${encodeURIComponent(i)}&url=${encodeURIComponent(n)}`,
                                        "_blank",
                                        "noopener,noreferrer",
                                    )
                                  : "facebook" === e
                                    ? window.open(
                                          `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(n)}`,
                                          "_blank",
                                          "noopener,noreferrer",
                                      )
                                    : "repost" === e &&
                                      window.authSystem &&
                                      window.authSystem.showMessage(
                                          "تمت إعادة نشر المنشور في صفحتك!",
                                          "success",
                                      );
                        (await db
                            .collection("posts")
                            .doc(o)
                            .update({
                                shares: firebase.firestore.FieldValue.increment(1),
                            }),
                            document.querySelectorAll(`[data-share-count="${o}"]`).forEach((e) => {
                                e.textContent = (parseInt(e.textContent, 10) || 0) + 1;
                            }));
                        const t = document.getElementById("custom-share-modal");
                        t && t.remove();
                    } catch (e) {
                        console.error("❌ خطأ في المشاركة:", e);
                    }
                }),
                (window.focusUnifiedComment = function (e) {
                    window.toggleCommentsVisibility(e, !0);
                    const t = document.querySelectorAll(`#comment-input-${e}`);
                    for (const e of t)
                        if (null !== e.offsetParent) {
                            e.focus();
                            break;
                        }
                }),
                (window.shareUnifiedPost = async function (e) {
                    try {
                        const t = `${"https://fragrant-limit-666c.lifenasser85.workers.dev/"}/?post=${e}`;
                        let o = "شاهد هذا المنشور على leb-book:";
                        try {
                            const t = await db.collection("posts").doc(e).get();
                            if (t.exists) {
                                const e = t.data(),
                                    n = e.content || e.text || e.title || "";
                                if (n) {
                                    o = `${n.substring(0, 80)}...\nشاهد المنشور كاملاً على LEB-BOOK:`;
                                }
                            }
                        } catch (e) {}
                        window.openCustomShareModal(e, t, o);
                    } catch (e) {
                        console.error("❌ خطأ في مشاركة المنشور:", e);
                    }
                }),
             (window.openCustomShareModal = function (e, t, o) {
    if (!document.getElementById("leb-book-share-styles")) {
        const e = document.createElement("style");
        ((e.id = "leb-book-share-styles"),
            (e.textContent = /* css */ `
                .share-modal-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(0, 0, 0, 0.65);
                    backdrop-filter: blur(4px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 999999;
                    direction: rtl;
                }
                .share-modal-box {
                    background: #fff;
                    width: 92%;
                    max-width: 420px;
                    border-radius: 16px;
                    padding: 20px;
                    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
                    font-family: system-ui, sans-serif;
                }
                .share-modal-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    border-bottom: 1px solid #eee;
                    padding-bottom: 12px;
                    margin-bottom: 16px;
                }
                .share-modal-header h3 {
                    margin: 0;
                    font-size: 18px;
                    color: #1c1e21;
                }
                .close-btn {
                    background: #f0f2f5;
                    border: none;
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    font-size: 20px;
                    cursor: pointer;
                }
                .share-options-grid {
                    display: grid;
                    grid-template-columns: repeat(4, 1fr);
                    gap: 10px;
                    margin-bottom: 18px;
                }
                .share-option-btn {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 6px;
                    background: none;
                    border: none;
                    cursor: pointer;
                    padding: 8px 4px;
                    border-radius: 12px;
                    font-size: 13px;
                    color: #333;
                    text-decoration: none;
                }
                .share-option-btn:hover {
                    background: #f0f2f5;
                }
                .share-option-btn:disabled {
                    opacity: 0.5;
                    cursor: not-allowed;
                }
                .share-option-btn .icon {
                    font-size: 22px;
                    background: #f0f2f5;
                    width: 50px;
                    height: 50px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 50%;
                }
                .share-link-box {
                    display: flex;
                    background: #f0f2f5;
                    padding: 6px;
                    border-radius: 10px;
                    gap: 8px;
                }
                .share-link-box input {
                    flex: 1;
                    border: none;
                    background: transparent;
                    padding: 6px;
                    font-size: 13px;
                    color: #555;
                    outline: none;
                    direction: ltr;
                }
                .share-link-box button {
                    background: #1877f2;
                    color: white;
                    border: none;
                    padding: 8px 16px;
                    border-radius: 8px;
                    cursor: pointer;
                    font-weight: bold;
                }
            `),

                            document.head.appendChild(e));
                    }
                    const n = document.getElementById("custom-share-modal");
                    n && n.remove();
                    const i = encodeURIComponent(t),
                        s = encodeURIComponent(o),
                        r = "https://wa.me/?text=" + encodeURIComponent(o + " " + t),
                        a = "https://x.com/intent/tweet?text=" + s + "&url=" + i,
                        l = "https://www.facebook.com/sharer/sharer.php?u=" + i,
                        d = document.createElement("div");
                    ((d.id = "custom-share-modal"),
                        (d.className = "share-modal-overlay"),
                        (d.onclick = function (e) {
                            e.target === d && d.remove();
                        }),
                        (d.innerHTML =
                            '<div class="share-modal-box"><div class="share-modal-header"><h3>مشاركة المنشور</h3><button type="button" class="close-btn" id="close-share-modal">&times;</button></div><div class="share-options-grid"><button type="button" class="share-option-btn" id="btn-share-repost"><span class="icon">🔁</span><span>إعادة نشر</span></button><a href="' +
                            r +
                            '" target="_blank" rel="noopener" class="share-option-btn" id="btn-share-wa"><span class="icon">💬</span><span>واتساب</span></a><a href="' +
                            a +
                            '" target="_blank" rel="noopener" class="share-option-btn" id="btn-share-x"><span class="icon">𝕏</span><span>منصة X</span></a><a href="' +
                            l +
                            '" target="_blank" rel="noopener" class="share-option-btn" id="btn-share-fb"><span class="icon">📘</span><span>فيسبوك</span></a></div><div class="share-link-box"><input type="text" value="' +
                            (String(t)
                                .replace(/&/g, "&amp;")
                                .replace(/"/g, "&quot;")
                                .replace(/</g, "&lt;") +
                                '" readonly><button type="button" id="btn-share-copy">نسخ</button></div></div>')),
                        document.body.appendChild(d),
                        (window.openRepostModal = async function (e, t) {
                            let o;
                            try {
                                const t = await db.collection("posts").doc(e).get();
                                if (!t.exists) throw new Error("المنشور غير موجود");
                                o = t.data();
                            } catch (e) {
                                return (
                                    console.error(e),
                                    void window.authSystem?.showMessage?.(
                                        "تعذر تحميل المنشور",
                                        "error",
                                    )
                                );
                            }
                            const n = o.content || o.text || o.body || "",
                                i = o.userName || o.authorName || "مستخدم",
                                s = o.imageUrl || "",
                                r = o.videoData || null;
                            if (!document.getElementById("leb-repost-styles")) {
                                const e = document.createElement("style");
                                ((e.id = "leb-repost-styles"),
                                  (e.textContent = /* css */ `
    .repost-overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.65);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 999999;
        direction: rtl;
    }
    .repost-box {
        background: #fff;
        width: 92%;
        max-width: 480px;
        border-radius: 16px;
        padding: 20px;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
        font-family: system-ui, sans-serif;
        max-height: 90vh;
        overflow-y: auto;
    }
    .repost-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid #eee;
        padding-bottom: 12px;
        margin-bottom: 14px;
    }
    .repost-header h3 {
        margin: 0;
        font-size: 18px;
        color: #1c1e21;
    }
    .repost-close {
        background: #f0f2f5;
        border: none;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        font-size: 20px;
        cursor: pointer;
    }
    .repost-original {
        background: #f7f8fa;
        border-right: 3px solid #1877f2;
        padding: 10px 12px;
        border-radius: 8px;
        margin-bottom: 12px;
        font-size: 13px;
        color: #555;
        max-height: 100px;
        overflow-y: auto;
    }
    .repost-original .author {
        font-weight: bold;
        color: #1c1e21;
        display: block;
        margin-bottom: 4px;
    }
    .repost-media-preview img {
        max-width: 100%;
        border-radius: 10px;
        display: block;
    }
    .repost-media-preview iframe {
        width: 100%;
        border-radius: 10px;
        border: none;
    }
    .repost-textarea {
        width: 100%;
        min-height: 120px;
        max-height: 300px;
        border: 1px solid #ddd;
        border-radius: 10px;
        padding: 12px;
        font-size: 14px;
        font-family: inherit;
        resize: none;
        outline: none;
        box-sizing: border-box;
        overflow-y: auto;
    }
    .repost-textarea:focus {
        border-color: #1877f2;
    }
    .repost-link {
        display: flex;
        background: #f0f2f5;
        padding: 6px;
        border-radius: 8px;
        gap: 8px;
        margin-top: 10px;
    }
    .repost-link input {
        flex: 1;
        border: none;
        background: transparent;
        padding: 6px;
        font-size: 12px;
        color: #555;
        outline: none;
        direction: ltr;
    }
    .repost-link button {
        background: #1877f2;
        color: white;
        border: none;
        padding: 6px 12px;
        border-radius: 6px;
        cursor: pointer;
        font-size: 12px;
    }
    .repost-footer {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 16px;
    }
    .repost-btn {
        padding: 10px 20px;
        border-radius: 8px;
        border: none;
        cursor: pointer;
        font-weight: bold;
        font-size: 14px;
    }
    .repost-btn-cancel {
        background: #f0f2f5;
        color: #333;
    }
    .repost-btn-publish {
        background: #1877f2;
        color: #fff;
    }
    .repost-btn-publish:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }
`),
document.head.appendChild(e));
}
const a = document.createElement("div");
((a.id = "repost-modal"),
(a.className = "repost-overlay"),
(a.onclick = function (e) {
    e.target === a && a.remove();
}),
(a.innerHTML = /* html */ `
    <div class="repost-box">
        <div class="repost-header">
            <div style="display:flex; align-items:center; gap:10px;">
                <h3>إعادة النشر</h3>
                <select id="repost-privacy" style="border: 1px solid #ddd; border-radius: 6px; background: #f0f2f5; color: #333; font-size: 13px; padding: 4px 8px; outline: none; cursor: pointer;">
                    <option value="public" selected>🌍 عام للجميع</option>
                    <option value="friends">👥 الأصدقاء فقط</option>
                    <option value="private">🔒 خاص بي فقط</option>
                </select>
            </div>
            <button type="button" class="repost-close" id="repost-close">&times;</button>
        </div>
        <div class="repost-box">
            <div class="repost-header">
                <h3>إعادة النشر</h3>
                <button type="button" class="repost-close" id="repost-close">&times;</button>
            </div>
            <div class="repost-original">
                <span class="author">${m(i)}</span>
                ${m(n.slice(0, 200))}${n.length > 200 ? "…" : ""}
            </div>
            <div class="repost-media-preview" id="repost-media-preview" style="display:none; margin-bottom:12px;"></div>
            <textarea class="repost-textarea" id="repost-textarea" placeholder="عدّل المحتوى قبل النشر..."></textarea>
            <div class="repost-link">
                <input type="text" id="repost-link-input" readonly>
                <button type="button" id="repost-link-copy">نسخ</button>
            </div>
            <div class="repost-footer">
                <button type="button" class="repost-btn repost-btn-cancel" id="repost-cancel">إلغاء</button>
                <button type="button" class="repost-btn repost-btn-publish" id="repost-publish">نشر إعادة النشر</button>
            </div>
        </div>
    </div>
`),

                                document.body.appendChild(a));
                            const l = document.getElementById("repost-textarea");
                            ((l.value = n),
                                p(l),
                                l.addEventListener("input", () => p(l)),
                                l.focus(),
                                (document.getElementById("repost-link-input").value = t || ""));
                            const d = document.getElementById("repost-media-preview");
                            if (s)
                                ((d.style.display = "block"),
                                    (d.innerHTML = '<img src="' + g(s) + '" alt="صورة المنشور">'));
                            else if (r) {
                                d.style.display = "block";
                                const e = "string" == typeof r ? r : r.url || r.src || "",
                                    t = e.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/);
                                d.innerHTML = t
                                    ? '<iframe height="200" src="https://www.youtube.com/embed/' +
                                      t[1] +
                                      '" allowfullscreen></iframe>'
                                    : e
                                      ? '<a href="' +
                                        g(e) +
                                        '" target="_blank" style="display:block;padding:10px;background:#f0f2f5;border-radius:8px;color:#1877f2;">🔗 ' +
                                        m(e) +
                                        "</a>"
                                      : '<div style="padding:10px;background:#f0f2f5;border-radius:8px;">📹 فيديو مرفق</div>';
                            }
                            const c = () => a.remove();
                            ((document.getElementById("repost-close").onclick = c),
                                (document.getElementById("repost-cancel").onclick = c),
                                (document.getElementById("repost-link-copy").onclick =
                                    async function () {
                                        try {
                                            (await navigator.clipboard.writeText(t || ""),
                                                window.authSystem?.showMessage?.(
                                                    "تم نسخ الرابط",
                                                    "success",
                                                ));
                                        } catch (e) {}
                                    }));
                            const u = document.getElementById("repost-publish");

                            function p(e) {
                                ((e.style.height = "auto"),
                                    (e.style.height = Math.min(e.scrollHeight, 300) + "px"));
                            }

                            function m(e) {
                                return String(e)
                                    .replace(/&/g, "&amp;")
                                    .replace(/</g, "&lt;")
                                    .replace(/>/g, "&gt;");
                            }

                            function g(e) {
                                return String(e)
                                    .replace(/&/g, "&amp;")
                                    .replace(/"/g, "&quot;")
                                    .replace(/</g, "&lt;");
                            }
                            u.onclick = async function () {
                                const t = firebase.auth().currentUser;
                                if (!t)
                                    return void window.authSystem?.showMessage?.(
                                        "يجب تسجيل الدخول أولاً",
                                        "error",
                                    );
                                const o = l.value.trim();
                                if (!o && !s && !r)
                                    return void window.authSystem?.showMessage?.(
                                        "المحتوى فارغ",
                                        "error",
                                    );
                                u.disabled = !0;
                                const n = u.textContent;
                                u.textContent = "جارٍ النشر...";
                                try {
                                    let n =
                                            window.authSystem?.currentUser?.photoURL ||
                                            t.photoURL ||
                                            "",
                                        a =
                                            window.authSystem?.currentUser?.displayName ||
                                            t.displayName ||
                                            "";
                                    if (!n || !a)
                                        try {
                                            const e = await db.collection("users").doc(t.uid).get();
                                            if (e.exists) {
                                                const t = e.data();
                                                ((n = n || t.photoURL || t.photo || t.avatar || ""),
                                                    (a =
                                                        a ||
                                                        t.name ||
                                                        t.displayName ||
                                                        t.username ||
                                                        ""));
                                            }
                                        } catch (e) {
                                            console.warn(e);
                                        }
                                    a || (a = t.email?.split("@")[0] || "مستخدم");
                                    const l = {
                                            content: o,
                                            text: o,
                                            privacy:
                                                document.getElementById("repost-privacy")?.value ||
                                                "public",
                                            userId: t.uid,
                                            userName: a,
                                            userPhoto: n,
                                            authorPhoto: n,
                                            photoURL: n,
                                            imageUrl: s,
                                            videoData: r,
                                            timestamp:
                                                firebase.firestore.FieldValue.serverTimestamp(),
                                            likes: [],
                                            likedBy: [],
                                            likesCount: 0,
                                            comments: [],
                                            commentsCount: 0,
                                            shares: 0,
                                            reposts: 0,
                                            repostOf: e,
                                            repostOfAuthor: i,
                                        },
                                        d = await db.collection("posts").add(l);
                                    try {
                                        (await db
                                            .collection("posts")
                                            .doc(e)
                                            .update({
                                                reposts: firebase.firestore.FieldValue.increment(1),
                                            }),
                                            document
                                                .querySelectorAll('[data-repost-count="' + e + '"]')
                                                .forEach((e) => {
                                                    e.textContent =
                                                        (parseInt(e.textContent) || 0) + 1;
                                                }));
                                    } catch (e) {
                                        console.warn(e);
                                    }
                                    const u = {
                                            ...l,
                                            timestamp: firebase.firestore.Timestamp.now(),
                                        },
                                        p = document.getElementById("postsFeed");
                                    let m = !1;
                                    if (
                                        p &&
                                        window.postManager &&
                                        "function" == typeof window.postManager.createPostElement
                                    )
                                        try {
                                            const e = window.postManager.createPostElement(u, d.id);
                                            e &&
                                                (p.insertBefore(e, p.firstChild),
                                                (m = !0),
                                                window.lazyLoadInstance &&
                                                "function" == typeof window.lazyLoadInstance.update
                                                    ? window.lazyLoadInstance.update()
                                                    : e.querySelectorAll("img").forEach((e) => {
                                                          const t = e.getAttribute("data-src");
                                                          (t && !e.src && (e.src = t),
                                                              e.classList.add("lazyloaded"));
                                                      }),
                                                e.querySelectorAll("img").forEach((e) => {
                                                    e.addEventListener(
                                                        "error",
                                                        function () {
                                                            this.src =
                                                                "https://ui-avatars.com/api/?name=" +
                                                                encodeURIComponent(a) +
                                                                "&background=1877f2&color=fff&size=100";
                                                        },
                                                        {
                                                            once: !0,
                                                        },
                                                    );
                                                }));
                                        } catch (e) {
                                            console.warn("prepend failed:", e);
                                        }
                                    if (!m)
                                        try {
                                            window.postManager?.loadPosts &&
                                                (await window.postManager.loadPosts());
                                        } catch (e) {
                                            console.warn(e);
                                        }
                                    (window.authSystem?.showMessage?.(
                                        "تمت إعادة النشر بنجاح",
                                        "success",
                                    ),
                                        c());
                                } catch (e) {
                                    (console.error(e),
                                        window.authSystem?.showMessage?.(
                                            "تعذر النشر، حاول مجدداً",
                                            "error",
                                        ),
                                        (u.disabled = !1),
                                        (u.textContent = n));
                                }
                            };
                        }));
                    const c = async function () {
                        try {
                            (await db
                                .collection("posts")
                                .doc(e)
                                .update({
                                    shares: firebase.firestore.FieldValue.increment(1),
                                }),
                                document
                                    .querySelectorAll('[data-share-count="' + e + '"]')
                                    .forEach(function (e) {
                                        e.textContent = (parseInt(e.textContent) || 0) + 1;
                                    }));
                        } catch (e) {
                            console.error("share counter:", e);
                        }
                        d.remove();
                    };
                    ((document.getElementById("close-share-modal").onclick = function () {
                        d.remove();
                    }),
                        (document.getElementById("btn-share-wa").onclick = c),
                        (document.getElementById("btn-share-x").onclick = c),
                        (document.getElementById("btn-share-fb").onclick = c),
                        (document.getElementById("btn-share-repost").onclick = function () {
                            (d.remove(), window.openRepostModal(e, t));
                        }),
                        (document.getElementById("btn-share-copy").onclick = async function () {
                            try {
                                (await navigator.clipboard.writeText(t),
                                    window.authSystem?.showMessage?.(
                                        "تم نسخ رابط المنشور!",
                                        "success",
                                    ));
                            } catch (e) {
                                return (
                                    console.error("copy:", e),
                                    void window.authSystem?.showMessage?.(
                                        "تعذر النسخ، انسخه يدوياً",
                                        "error",
                                    )
                                );
                            }
                            c();
                        }));
                              }),
                (window.executeInstantDelete = async function (e) {
                    if (e && confirm("هل أنت متأكد من حذف هذا المنشور نهائياً؟")) {
                        try {
                            const t = document.getElementById("confirmModal");
                            if (t) t.classList.remove("active");

                            document
                                .querySelectorAll(".post-options-menu, .public-post-menu, .dropdown-menu")
                                .forEach((menu) => {
                                    menu.style.display = "none";
                                    menu.classList.remove("show", "active");
                                });

                            const postRef = db.collection("posts").doc(e);
                            const postSnap = await postRef.get();

                            if (postSnap.exists && typeof window.deleteFromCloudinary === "function") {
                                const postData = postSnap.data();
                                const mediaUrl = postData.videoUrl || postData.imageUrl || postData.mediaUrl || postData.media || postData.url || "";
                                const publicId = postData.publicId || postData.cloudinaryPublicId || "";
                                const deleteToken = postData.deleteToken || "";

                                if (deleteToken) {
                                    await window.deleteFromCloudinary(deleteToken);
                                } else if (publicId || (typeof mediaUrl === "string" && mediaUrl.includes("cloudinary.com"))) {
                                    await window.deleteFromCloudinary({
                                        url: mediaUrl,
                                        publicId: publicId
                                    });
                                }
                            }

                            await postRef.delete();

                            try {
                                const publicSnap = await db
                                    .collection("publicPosts")
                                    .where("originalPostId", "==", e)
                                    .limit(1)
                                    .get();
                                if (!publicSnap.empty) {
                                    await publicSnap.docs[0].ref.delete();
                                }
                            } catch (err) {}

                            document
                                .querySelectorAll(`[data-post-id="${e}"], #post-${e}, #public-post-${e}`)
                                .forEach((el) => {
                                    el.style.transition = "opacity 0.25s ease, transform 0.25s ease";
                                    el.style.opacity = "0";
                                    el.style.transform = "scale(0.95)";
                                    setTimeout(() => el.remove(), 250);
                                });

                            if (window.authSystem && typeof window.authSystem.showMessage === "function") {
                                window.authSystem.showMessage("تم حذف المنشور بنجاح", "success");
                            }
                        } catch (err) {
                            console.error("❌ خطأ في حذف المنشور:", err);
                            alert("تعذر حذف المنشور: " + err.message);
                        }
                    }
                }),
                (window.confirmDeletePost = window.executeInstantDelete),
                (window.confirmDeletePublicPost = window.executeInstantDelete),
                (window.deletePost = window.executeInstantDelete),
                (window.deletePublicPost = window.executeInstantDelete));

                    
            function buildOgImageSrc(e) {
                const t = String(e || "").trim();
                if (!t)
                    return {
                        primary: "",
                        fallback: "",
                    };
                if (/^data:/i.test(t))
                    return {
                        primary: t,
                        fallback: "",
                    };
                if (/images\.weserv\.nl/i.test(t))
                    return {
                        primary: t,
                        fallback: "",
                    };
                const o = t.replace(/^https?:\/\//i, "").replace(/^\/\//, "");
                return o
                    ? {
                          primary: "https://images.weserv.nl/?url=" + encodeURIComponent(o),
                          fallback: t,
                      }
                    : {
                          primary: t,
                          fallback: "",
                      };
            }

            function extractFirstUrl(e) {
                const t = String(e || "").match(/https?:\/\/[^\s"'<>]+/);
                return t && t[0] ? t[0] : "";
            }

            function isYouTube(e) {
                return /youtube\.com|youtu\.be/i.test(e);
            }

            function isTemplateUrl(e) {
                return /\{[^}]+\}/.test(e);
            }
            async function renderOgInto(e, t, o) {
                if (!e || !t) return !1;
                if (e.dataset.ogUrl === t && "success" === e.dataset.ogState) return !0;
                if (e.dataset.ogUrl === t && "loading" === e.dataset.ogState) return !1;
                const n = window.__ogFailedUrls.get(t);
                if (n && Date.now() - n < 3e5)
                    return (
                        (e.dataset.ogUrl = t),
                        (e.dataset.ogState = "failed"),
                        (e.style.display = "none"),
                        (e.innerHTML = ""),
                        !1
                    );
                ((e.dataset.ogUrl = t),
                    (e.dataset.ogState = "loading"),
                    (e.style.display = "block"),
                    (e.innerHTML =
                        '<div style="padding:10px;text-align:center;color:#1877f2;font-size:13px;background:#f0f2f5;border-radius:10px;"><i class="fas fa-spinner fa-spin"></i> جاري جلب معاينة الرابط...</div>'));
                try {
                    const n = await window.fetchOgFromUrl(t);
                    return (
                        e.dataset.ogUrl === t &&
                        (o && !o()
                            ? ((e.dataset.ogState = "failed"), !1)
                            : n && (n.image || n.title)
                              ? ((e.innerHTML = window.buildOgContainerHTML(n)),
                                (e.dataset.ogState = "success"),
                                window.bindOgImageErrors(e),
                                !0)
                              : ((e.innerHTML = ""),
                                (e.style.display = "none"),
                                (e.dataset.ogState = "failed"),
                                !1))
                    );
                } catch (o) {
                    return (
                        e.dataset.ogUrl === t &&
                            ((e.innerHTML = ""),
                            (e.style.display = "none"),
                            (e.dataset.ogState = "failed")),
                        !1
                    );
                }
            }

            function syncComposerOg(e, t) {
                const o = document.getElementById(e);
                if (!o) return;
                let n = document.getElementById(t);
                n ||
                    ((n = document.createElement("div")),
                    (n.id = t),
                    (n.style.cssText = "display:none;margin:10px 0;"),
                    o.insertAdjacentElement("afterend", n));
                const i = extractFirstUrl((o.value || "").trim());
                if (!i || isYouTube(i) || isTemplateUrl(i))
                    return (
                        (n.style.display = "none"),
                        (n.innerHTML = ""),
                        delete n.dataset.ogUrl,
                        void delete n.dataset.ogState
                    );
                renderOgInto(n, i, () => (o.value || "").includes(i));
            }

            function ensureComposerListeners() {
                [
                    ["postContent", "mainOgPreviewContainer"],
                    ["publicPostContent", "publicOgPreviewContainer"],
                ].forEach(([e, t]) => {
                    const o = document.getElementById(e);
                    if (!o || o.dataset.ogListener) return;
                    o.dataset.ogListener = "1";
                    const n = () => {
                        (clearTimeout(o._ogTimer),
                            (o._ogTimer = setTimeout(() => syncComposerOg(e, t), 450)));
                    };
                    (o.addEventListener("input", n),
                        o.addEventListener("paste", () => setTimeout(n, 100)));
                });
            }

            function findPostUrl(e) {
                const t =
                        e.querySelector(
                            ".posts, .public, .post-content, .public-post-content, .post-text, .post-body, .post-caption, .post-description, .public-post-text, .public-post-body, .public-post-caption, .public-post-description",
                        ) || e,
                    o = t.querySelectorAll('a[href^="http"]');
                for (const e of o) {
                    if (
                        e.closest(
                            ".post-menu, .public-post-options-menu, .post-actions, .public-post-actions",
                        )
                    )
                        continue;
                    if (e.closest(".post-og-container")) continue;
                    const t = e.getAttribute("href") || "";
                    if (t && !isYouTube(t) && !isTemplateUrl(t)) return t;
                }
                const n =
                    (t.innerText || t.textContent || "").match(/https?:\/\/[^\s"'<>]+/g) || [];
                for (const e of n) if (!isYouTube(e) && !isTemplateUrl(e)) return e;
                return "";
            }
 function processPostCard(e) {
    if (!e || "true" === e.dataset.ogDone) return;
    if ("true" === e.dataset.ogProcessing) return;

    let t = e.querySelector(":scope > .post-og-container");
    if (t && "success" === t.dataset.ogState) return void (e.dataset.ogDone = "true");

    // ✅ أولاً: linkPreview من بيانات المنشور
    const postData = e._postData;
    if (postData && postData.linkPreview && postData.linkPreview.url) {
        if (!t) {
            t = document.createElement("div");
            t.className = "post-og-container";
            t.style.margin = "10px 0";
            const actions = e.querySelector(".post-actions, .public-post-actions");
            actions ? actions.insertAdjacentElement("beforebegin", t) : e.appendChild(t);
        }
        t.innerHTML = window.buildOgContainerHTML(postData.linkPreview);
        t.dataset.ogState = "success";
        window.bindOgImageErrors(t);
        e.dataset.ogDone = "true";
        return;
    }

    // ثانياً: fallback — ابحث عن رابط في النص
    const o = findPostUrl(e);
    if (o) {
        if ((e.dataset.ogProcessing = "true"), !t) {
            t = document.createElement("div");
            t.className = "post-og-container";
            t.style.margin = "10px 0";
            const actions = e.querySelector(".post-actions, .public-post-actions");
            actions ? actions.insertAdjacentElement("beforebegin", t) : e.appendChild(t);
        }
        renderOgInto(t, o, () => e.isConnected)
            .then((ok) => {
                e.dataset.ogProcessing = "false";
                if (ok) e.dataset.ogDone = "true";
            })
            .catch(() => { e.dataset.ogProcessing = "false"; });
    } else {
        e.dataset.ogDone = "true";
    }
}
 ((window.fetchOgFromUrl = async function (e) {
                const t = String(e || "").trim();
                if (!t || !/^https?:\/\//i.test(t)) return null;
                const o = window.__ogFailedUrls.get(t);
                if (o && Date.now() - o < 3e5) return null;
                if (window.ogCache[t]) return window.ogCache[t];
                try {
                    const e = localStorage.getItem("og_cache_" + t);
                    if (e) {
                        const o = JSON.parse(e);
                        if (o.ts && Date.now() - o.ts < 36e5)
                            return ((window.ogCache[t] = o.data), o.data);
                    }
                } catch (e) {}
                let n = t;
                try {
                    n = new URL(t).hostname.replace(/^www\./, "");
                } catch (e) {}
                const i = {
                    url: t,
                    domain: n,
                    title: n,
                    description: "",
                    image: "",
                };
                try {
                    const e = await fetch(`${OG_PROXY_URL}/?url=${encodeURIComponent(t)}`);
                    if (!e.ok) throw new Error("Proxy HTTP " + e.status);
                    const o = await e.json();
                    if (!o || "success" !== o.status || !o.data)
                        return (window.__ogFailedUrls.set(t, Date.now()), null);
                    {
                        ((i.title = o.data.title || n), (i.description = o.data.description || ""));
                        const e = o.data.image;
                        i.image =
                            (e && (e.url || ("string" == typeof e ? e : ""))) ||
                            (o.data.logo && o.data.logo.url) ||
                            "";
                    }
                } catch (e) {
                    return (
                        console.warn("OG proxy fail:", e.message),
                        window.__ogFailedUrls.set(t, Date.now()),
                        null
                    );
                }
                window.ogCache[t] = i;
                try {
                    localStorage.setItem(
                        "og_cache_" + t,
                        JSON.stringify({
                            ts: Date.now(),
                            data: i,
                        }),
                    );
                } catch (e) {}
                return i;
            }),
  (window.buildOgContainerHTML = function (e) {
                    if (!e) return "";
                    const t = (e) =>
                            String(e || "")
                                .replace(/&/g, "&amp;")
                                .replace(/</g, "&lt;")
                                .replace(/>/g, "&gt;")
                                .replace(/"/g, "&quot;")
                                .replace(/'/g, "&#39;"),
                        o = (e.domain || "?").trim().charAt(0).toUpperCase();
                    let n = "";
if (e.image) {
    const o = buildOgImageSrc(e.image);
    n = /* html */ `
       <div class="og-img-holder" style="width:100%; max-width:100%; box-sizing:border-box; height:210px; overflow:hidden; background:linear-gradient(135deg,#f0f2f5,#e4e6eb); display:flex; align-items:center; justify-content:center; position:relative;">

            <img class="og-thumb" src="${t(o.primary)}" alt=""
                 data-original="${t(o.fallback)}"
                 referrerpolicy="no-referrer" loading="lazy"
                 onerror="window.__ogImgFail && window.__ogImgFail(this)"
                 style="max-width:100%;max-height:100%;width:auto;height:auto;
                        object-fit:contain;display:block;margin:0 auto;">
        </div>
    `;
}
return /* html */ `
    <a href="${t(e.url)}" target="_blank" rel="noopener noreferrer"
       class="og-card"
       style="display:block;position:relative;border:1px solid #e4e6eb;border-radius:14px;
              overflow:hidden;background:#fff;text-decoration:none;color:inherit;
              margin-top:10px;box-shadow:0 1px 2px rgba(0,0,0,0.04);
              transition:box-shadow .25s,transform .25s,border-color .25s;"
       onmouseover="this.style.boxShadow='0 8px 24px rgba(0,0,0,0.12)';this.style.transform='translateY(-2px)';this.style.borderColor='#d0d3d8';"
       onmouseout="this.style.boxShadow='0 1px 2px rgba(0,0,0,0.04)';this.style.transform='translateY(0)';this.style.borderColor='#e4e6eb';">
        ${n}
        <div style="padding:14px 16px;display:flex;align-items:flex-start;gap:12px;text-align:right;direction:rtl;">
            <div style="width:40px;height:40px;flex-shrink:0;border-radius:10px;
                        background:linear-gradient(135deg,#e7f3ff,#cfe4ff);color:#1877f2;
                        display:flex;align-items:center;justify-content:center;
                        font-weight:800;font-size:15px;
                        box-shadow:inset 0 0 0 1px rgba(24,119,242,0.12);">
                ${t(o)}
            </div>
            <div style="flex:1;min-width:0;">
                <div style="font-size:11px;color:#8a8d91;font-weight:700;text-transform:uppercase;
                            letter-spacing:.6px;margin-bottom:5px;">${t(e.domain)}</div>
                <div style="font-size:15px;font-weight:700;color:#0f1419;line-height:1.35;
                            margin-bottom:4px;display:-webkit-box;-webkit-line-clamp:2;
                            -webkit-box-orient:vertical;overflow:hidden;">${t(e.title)}</div>
                ${
                    e.description
                        ? /* html */ `
                            <div style="font-size:13px;color:#5f6368;line-height:1.5;
                                        display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;
                                        overflow:hidden;">${t(e.description)}</div>
                        `
                        : ""
                }
            </div>
        </div>
        <div style="padding:9px 16px;border-top:1px solid #f0f2f5;background:#fafbfc;
                    display:flex;align-items:center;justify-content:space-between;
                    font-size:12px;color:#8a8d91;">
            <span style="display:flex;align-items:center;gap:6px;">
                <i class="fas fa-link" style="font-size:11px;opacity:.7;"></i>
                <span style="max-width:220px;overflow:hidden;text-overflow:ellipsis;
                             white-space:nowrap;direction:ltr;text-align:left;">${t(e.domain)}</span>
            </span>
            <span style="display:flex;align-items:center;gap:5px;color:#1877f2;font-weight:600;">
                <span>فتح الرابط</span>
                <i class="fas fa-arrow-up-right-from-square" style="font-size:10px;"></i>
            </span>
        </div>
    </a>
`;
}),
(window.__ogImgFail = function (e) {
    if (!e || "done" === e.dataset.ogFail) return;
    const t = e.dataset.original || "";
    if (t && !e.dataset.triedOriginal)
        return (
            (e.dataset.triedOriginal = "1"),
            (e.onerror = null),
            (e.src = t),
            void (e.onerror = () => window.__ogImgFail(e))
        );
    ((e.dataset.ogFail = "done"), (e.onerror = null));
    const o = e.parentElement;
    o &&

                        (o.innerHTML =
                            '<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#e7f3ff;color:#1877f2;font-size:34px;"><i class="fas fa-image"></i></div>');
                }),
                (window.bindOgImageErrors = function (e) {
                    (e || document)
                        .querySelectorAll("img.og-thumb:not([data-bound])")
                        .forEach((e) => {
                            ((e.dataset.bound = "1"),
                                e.complete && 0 === e.naturalWidth
                                    ? window.__ogImgFail(e)
                                    : e.addEventListener("error", function () {
                                          window.__ogImgFail(this);
                                      }));
                        });
                }));
            const POST_SEL =
                ".post-card, .public-post-card, .post, .feed-post, .post-item, .public-post-item, .public-post, .post-container";

            function scanAllPosts(e) {
                (e || document).querySelectorAll(POST_SEL).forEach(processPostCard);
            }
            const ogObserver = new MutationObserver((e) => {
                for (const t of e)
                    for (const e of t.addedNodes)
                        1 === e.nodeType &&
                            (e.matches && e.matches(POST_SEL) && processPostCard(e),
                            e.querySelectorAll &&
                                e.querySelectorAll(POST_SEL).forEach(processPostCard));
            });
            async function syncBirthdayEverywhere() {
                const e = window.authSystem?.currentUser?.uid;
                if (!e) return;
                let t = window.authSystem?.getUserData()?.birthday;
                if (!t)
                    try {
                        const o = window.db || firebase.firestore(),
                            n = await o.collection("users").doc(e).get();
                        n.exists &&
                            n.data().birthday &&
                            ((t = n.data().birthday),
                            window.authSystem.userData &&
                                (window.authSystem.userData.birthday = t));
                    } catch (e) {
                        console.error("خطأ في جلب تاريخ الميلاد:", e);
                    }
                const o = document.getElementById("aboutBirthday");
                (o && t && (o.textContent = t),
                    "function" == typeof renderBirthdaysSection && renderBirthdaysSection());
            }
            (document.body
                ? ogObserver.observe(document.body, {
                      childList: !0,
                      subtree: !0,
                  })
                : document.addEventListener("DOMContentLoaded", () => {
                      ogObserver.observe(document.body, {
                          childList: !0,
                          subtree: !0,
                      });
                  }),
                document.querySelectorAll("[data-page]").forEach((e) => {
                    e.addEventListener("click", () => {
                        (document.querySelectorAll(".post-og-container").forEach((e) => e.remove()),
                            document
                                .querySelectorAll("[data-og-done], [data-og-processing]")
                                .forEach((e) => {
                                    (delete e.dataset.ogDone, delete e.dataset.ogProcessing);
                                }),
                            setTimeout(() => scanAllPosts(document), 400));
                    });
                }),
                setInterval(() => {
                    try {
                        ensureComposerListeners();
                    } catch (e) {}
                    try {
                        syncComposerOg("postContent", "mainOgPreviewContainer");
                    } catch (e) {}
                    try {
                        syncComposerOg("publicPostContent", "publicOgPreviewContainer");
                    } catch (e) {}
                    try {
                        scanAllPosts(document);
                    } catch (e) {}
                    try {
                        window.bindOgImageErrors(document);
                    } catch (e) {}
                }, 3e3),
                document.addEventListener("DOMContentLoaded", () => {
                    (setTimeout(syncBirthdayEverywhere, 1e3),
                        setTimeout(syncBirthdayEverywhere, 2500));
                }));
            const aboutPageObserver = new MutationObserver(() => {
                    const e = document.getElementById("aboutBirthday"),
                        t = window.authSystem?.getUserData()?.birthday;
                    e && t && "لم يتم التحديد" === e.textContent && (e.textContent = t);
                }),
                aboutContainer = document.getElementById("aboutPage");
            aboutContainer &&
                aboutPageObserver.observe(aboutContainer, {
                    childList: !0,
                    subtree: !0,
                    characterData: !0,
                });
            const olfixConfig = {
                apiKey: "AIzaSyAAJt-prWUmY_SG6bN5i_lzvBxCS4Ytfrs",
                authDomain: "leb-olfix.firebaseapp.com",
                projectId: "leb-olfix",
                storageBucket: "leb-olfix.firebasestorage.app",
                messagingSenderId: "574795410470",
                appId: "1:574795410470:web:2f70d10935964729340ae7",
                measurementId: "G-91JPJVSWW6",
            };
            let olfixApp;
            olfixApp = firebase.apps.some((e) => "olfixStore" === e.name)
                ? firebase.app("olfixStore")
                : firebase.initializeApp(olfixConfig, "olfixStore");
            const olfixDb = olfixApp.firestore();
            async function loadRandomStoreProducts() {
                const e = document.getElementById("miniProductsContainer");
                if (e)
                    try {
                        const t = await olfixDb
                            .collection("products")
                            .where("status", "==", "active")
                            .limit(15)
                            .get();
                        let o = [];
                        if (
                            (t.forEach((e) => {
                                o.push({
                                    id: e.id,
                                    ...e.data(),
                                });
                            }),
                            0 === o.length)
                        )
                            return void (e.innerHTML =
                                '<p style="font-size:13px; color:#65676b; text-align:center;">لا توجد منتجات متاحة حالياً</p>');
                        const n = o.sort(() => 0.5 - Math.random()).slice(0, 2);
                        e.innerHTML = n
                            .map(
                                (e) => /* html */ `
                <a href="https://leb-tube.github.io/OLFIX/" target="_blank" class="mini-product-card">
                    <img src="${Array.isArray(e.imageUrls) && e.imageUrls.length > 0 ? e.imageUrls[0] : "https://placeholder.com"}" alt="${e.name || "منتج"}" class="mini-product-img">
                    <div class="mini-product-info">
                        <h5 class="mini-product-title">${e.name || "منتج مميز"}</h5>
                        <span class="mini-product-price">${e.price ? e.price + " $" : "تواصل للسعر"}</span>
                        <span class="mini-product-cta">اطلب من المتجر <i class="fas fa-arrow-left"></i></span>
                    </div>
                </a>
            `,
                            )
                            .join("");
                    } catch (e) {
                        console.error("خطأ في جلب منتجات OLFIX:", e);
                    }
            }
            document.addEventListener("DOMContentLoaded", loadRandomStoreProducts);
            const postTextarea = document.getElementById("postContent");
            postTextarea.addEventListener("input", function () {
                ((this.style.height = "auto"), (this.style.height = this.scrollHeight + "px"));
            });
            const maktabtiConfig = {
                apiKey: "AIzaSyC923h6jFhkIglu3k19g4ooKKgxyDEro6o",
                authDomain: "books-aa9b5.firebaseapp.com",
                databaseURL: "https://books-aa9b5-default-rtdb.europe-west1.firebasedatabase.app",
                projectId: "books-aa9b5",
                storageBucket: "books-aa9b5.firebasestorage.app",
                messagingSenderId: "792168538715",
                appId: "1:792168538715:web:eb30aa39872afa27b5d57e",
                measurementId: "G-GQGCQH442N",
            };
            let maktabtiApp;
            maktabtiApp = firebase.apps.some((e) => "maktabtiStore" === e.name)
                ? firebase.app("maktabtiStore")
                : firebase.initializeApp(maktabtiConfig, "maktabtiStore");
            const maktabtiDb = maktabtiApp.firestore();
            let autoSlideInterval;

            function scrollBooksList(e) {
                const t = document.getElementById("miniBooksContainer");
                if (!t) return;
                const o = t.clientWidth,
                    n = t.scrollWidth - o;
                "rtl" === getComputedStyle(t).direction
                    ? e < 0 && Math.abs(t.scrollLeft) >= n - 5
                        ? t.scrollTo({
                              left: 0,
                              behavior: "smooth",
                          })
                        : t.scrollBy({
                              left: e > 0 ? o : -o,
                              behavior: "smooth",
                          })
                    : e > 0 && t.scrollLeft >= n - 5
                      ? t.scrollTo({
                            left: 0,
                            behavior: "smooth",
                        })
                      : t.scrollBy({
                            left: e > 0 ? o : -o,
                            behavior: "smooth",
                        });
            }

            function startAutoBookFlip() {
                const e = document.getElementById("miniBooksContainer");
                e &&
                    (clearInterval(autoSlideInterval),
                    (autoSlideInterval = setInterval(() => {
                        scrollBooksList(-130);
                    }, 3500)),
                    (e.onmouseenter = () => clearInterval(autoSlideInterval)),
                    (e.onmouseleave = () => {
                        (clearInterval(autoSlideInterval),
                            (autoSlideInterval = setInterval(() => scrollBooksList(-130), 3500)));
                    }));
            }
            async function loadRandomBooks() {
                const e = document.getElementById("miniBooksContainer");
                if (e)
                    try {
                        const t = await maktabtiDb.collection("Books").limit(15).get();
                        let o = [];
                        if (
                            (t.forEach((e) => {
                                o.push({
                                    id: e.id,
                                    ...e.data(),
                                });
                            }),
                            0 === o.length)
                        )
                            return void (e.innerHTML =
                                '<p style="font-size:12px; color:#65676b; text-align:center; width:100%;">لا توجد كتب متاحة حالياً</p>');
                        const n = o.sort(() => 0.5 - Math.random()).slice(0, 8);
                        ((e.innerHTML = n
                            .map((e) => {
                                const t = e.title || e.name || "كتاب مميز",
                                    o = e.price ? e.price + " $" : "تصفح";
                                let n =
                                    e.cover ||
                                    e.image ||
                                    e.imageUrl ||
                                    e.coverUrl ||
                                    e.img ||
                                    e.photo ||
                                    e.thumbnail;
                                return (
                                    !n &&
                                        Array.isArray(e.images) &&
                                        e.images.length > 0 &&
                                        (n = e.images[0]),
                                    !n &&
                                        Array.isArray(e.imageUrls) &&
                                        e.imageUrls.length > 0 &&
                                        (n = e.imageUrls[0]),
                                    n || (n = "https://placeholder.com"),
                                    /* html */ `
                        <a href="https://leb-tube.github.io/maktabti-market-of-books/" target="_blank" class="leb-book-card" title="${t}">
                            <img src="${n}" alt="${t}" class="leb-book-cover" onerror="this.src='https://placeholder.com'">
                            <div class="leb-book-info">
                                <span class="leb-book-price">${o}</span>
                                <span class="leb-book-cta">اطلب الكتاب</span>
                            </div>
                        </a>
                    `
                                );
                            })
                            .join("")),
                            n.length > 1 && startAutoBookFlip());
                    } catch (t) {
                        (console.error("خطأ في جلب الكتب:", t),
                            (e.innerHTML =
                                '<p style="font-size:12px; color:#ef4444; text-align:center; width:100%;">تعذر تحميل الكتب</p>'));
                    }
            }

            function openPhotoPicker(e) {
                window.activePhotoTarget = e;
                const t = document.getElementById("coverOptionsModal");
                t
                    ? ((t.style.display = "flex"),
                      window.photoManager?.loadSavedPhotosForPicker &&
                          window.photoManager.loadSavedPhotosForPicker(e))
                    : console.warn("coverOptionsModal غير موجود");
            }
// دالة مساعدة: تتحقق من وجود الصورة، وإن لم توجد ترجع الأفاتار الافتراضي
function resolveAvatar(url, name) {
    const fallback = getFriendAvatar(name);
    if (!url || typeof url !== "string" || !url.trim()) return Promise.resolve(fallback);
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(url);
        img.onerror = () => resolve(fallback);
        img.src = url;
    });
}
      // ✅ الأفاتار الافتراضي: SVG المحلي (وليس ui-avatars)
function getFriendAvatar(name) {
    return "svg-bank/user-profile.svg";
}

// ✅ التحقق من وجود الصورة قبل عرضها — إن كانت محذوفة نرجع SVG
function resolveAvatar(url, name) {
    const fallback = getFriendAvatar(name);
    if (!url || typeof url !== "string" || !url.trim()) {
        return Promise.resolve(fallback);
    }
    return new Promise((resolve) => {
        const img = new Image();
        img.onload  = () => resolve(url);
        img.onerror = () => resolve(fallback); // الرابط محذوف → SVG
        img.src = url;
    });
}

async function loadFriendsDirectlyFromDB(userId) {
    const grid    = document.getElementById("userFriendsGrid");
    const countEl = document.getElementById("friendsTotalCount");
    if (!grid || !countEl) return;

    try {
        const snap = await db
            .collection("chats")
            .where("participants", "array-contains", userId)
            .get();

        const friendIds = [];
        snap.forEach((doc) => {
            const data = doc.data();
            if (data.status === "accepted" || data.accepted === true) {
                const other = (data.participants || []).find((p) => p !== userId);
                if (other && !friendIds.includes(other)) friendIds.push(other);
            }
        });

        countEl.textContent = `(${friendIds.length})`;

        if (friendIds.length === 0) {
            grid.innerHTML =
                '<p style="grid-column: 1/-1; font-size: 13px; color: #65676b; text-align: center; padding: 12px 0;">لا يوجد أصدقاء حالياً</p>';
            return;
        }

        const friends = await Promise.all(
            friendIds.slice(0, 9).map(async (fid) => {
                const userDoc  = await db.collection("users").doc(fid).get();
                const userData = userDoc.exists ? userDoc.data() : {};
                const name     = userData.name || "مستخدم";
                // ✅ نتحقق من الرابط: إن كان محذوفاً → user-profile.svg
                const photoURL = await resolveAvatar(userData.profilePicture, name);
                return { userId: fid, name, photoURL };
            })
        );

        grid.innerHTML = friends.map((f) => /* html */ `
            <a href="index.html?uid=${f.userId}" class="friend-item">
                <img src="${f.photoURL}"
                     alt="${f.name}"
                     loading="lazy"
                     style="background:#e4e6eb;"
                     onerror="this.onerror=null; this.src='svg-bank/user-profile.svg';" />
                <span class="friend-name">${f.name}</span>
            </a>
        `).join("");
    } catch (e) {
        console.error("خطأ في جلب الأصدقاء:", e);
    }
}      


            (document.addEventListener("DOMContentLoaded", loadRandomBooks),
                (window.previewPostVideoFile = function (e) {
                    const t = e.target.files[0];
                    if (!t) return;
                    if (t.size > 104857600)
                        return (
                            alert("حجم الفيديو يتجاوز 100 ميجابايت"),
                            void (e.target.value = "")
                        );
                    let o = document.getElementById("postVideoPreview");
                    if (!o) {
                        ((o = document.createElement("div")),
                            (o.id = "postVideoPreview"),
                            (o.style.cssText =
                                "margin:10px 0; border-radius:12px; overflow:hidden; background:#000; position:relative;"));
                        const e = document.getElementById("videoFileInput");
                        e && e.insertAdjacentElement("afterend", o);
                    }
                    const n = URL.createObjectURL(t);
                    ((o.innerHTML = /* html */ `
        <video src="${n}" controls style="width:100%; max-height:300px; display:block;"></video>
        <button type="button" onclick="window.removePostVideoPreview()"
                style="position:absolute; top:8px; right:8px; background:rgba(0,0,0,0.7); color:#fff; border:none; width:32px; height:32px; border-radius:50%; cursor:pointer; font-size:16px;">✕</button>
        <div style="padding:8px 12px; background:#f0f2f5; font-size:13px; color:#65676b;">
            <i class="fas fa-check-circle" style="color:#42b72a;"></i> ${t.name} (${(t.size / 1024 / 1024).toFixed(1)} MB)
        </div>
    `),
                        (o.style.display = "block"));
                }),
                (window.removePostVideoPreview = function () {
                    const e = document.getElementById("postVideoPreview");
                    if (e) {
                        const t = e.querySelector("video");
                        (t && t.src && URL.revokeObjectURL(t.src), e.remove());
                    }
                    const t = document.getElementById("videoFileInput");
                    t && (t.value = "");
                }),
                (window.previewPublicVideoFile = function (e) {
                    const t = e.target.files[0];
                    if (!t) return;
                    if (t.size > 104857600)
                        return (
                            alert("حجم الفيديو يتجاوز 100 ميجابايت"),
                            void (e.target.value = "")
                        );
                    window.publicPostsManager && (window.publicPostsManager.publicVideoFile = t);
                    let o = document.getElementById("publicVideoPreview");
                    if (!o) {
                        ((o = document.createElement("div")),
                            (o.id = "publicVideoPreview"),
                            (o.style.cssText =
                                "margin:10px 0; border-radius:12px; overflow:hidden; background:#000; position:relative;"));
                        const e = document.getElementById("publicVideoFileInput");
                        e && e.insertAdjacentElement("afterend", o);
                    }
                    const n = URL.createObjectURL(t);
                    ((o.innerHTML = /* html */ `
        <video src="${n}" controls style="width:100%; max-height:300px; display:block;"></video>
        <button type="button" onclick="window.removePublicVideoPreview()"
                style="position:absolute; top:8px; right:8px; background:rgba(0,0,0,0.7); color:#fff; border:none; width:32px; height:32px; border-radius:50%; cursor:pointer; font-size:16px;">✕</button>
        <div style="padding:8px 12px; background:#f0f2f5; font-size:13px; color:#65676b;">
            <i class="fas fa-check-circle" style="color:#42b72a;"></i> ${t.name} (${(t.size / 1024 / 1024).toFixed(1)} MB)
        </div>
    `),
                        (o.style.display = "block"));
                }),
                (window.removePublicVideoPreview = function () {
                    const e = document.getElementById("publicVideoPreview");
                    if (e) {
                        const t = e.querySelector("video");
                        (t && t.src && URL.revokeObjectURL(t.src), e.remove());
                    }
                    const t = document.getElementById("publicVideoFileInput");
                    (t && (t.value = ""),
                        window.publicPostsManager &&
                            (window.publicPostsManager.publicVideoFile = null));
                }),
                (PostManager.prototype.uploadToCloudinary = uploadToCloudinaryGlobal),
                "undefined" != typeof AuthManager &&
                    (AuthManager.prototype.uploadToCloudinary = uploadToCloudinaryGlobal),
                document.addEventListener("DOMContentLoaded", () => {
                    const e = document.getElementById("coverMenuBtn"),
                        t = document.getElementById("coverDropdown"),
                        o =
                            (document.getElementById("changeCoverBtnMain"),
                            document.getElementById("removeCoverBtn")),
                        n = document.getElementById("coverPhoto"),
                        i = document.createElement("input");
                    ((i.type = "file"),
                        (i.accept = "image/*"),
                        (i.style.display = "none"),
                        document.body.appendChild(i),
                        e.addEventListener("click", (o) => {
                            o.stopPropagation();
                            const n = t.classList.toggle("show");
                            e.setAttribute("aria-expanded", n);
                        }),
                        document.addEventListener("click", (o) => {
                            t.contains(o.target) ||
                                o.target === e ||
                                (t.classList.remove("show"),
                                e.setAttribute("aria-expanded", "true"));
                        }),
                        document
                            .getElementById("changeCoverBtnMain")
                            .addEventListener("click", (e) => {
                                e.stopPropagation();
                                const t = document.getElementById("coverDropdown");
                                (t && t.classList.remove("show"),
                                    (document.getElementById("coverOptionsModal").style.display =
                                        "flex"));
                            }),
                        i.addEventListener("change", (e) => {
                            const t = e.target.files[0];
                            if (t) {
                                const e = new FileReader();
                                ((e.onload = (e) => {
                                    ((n.style.backgroundImage = `url('${e.target.result}')`),
                                        (n.style.backgroundSize = "cover"),
                                        (n.style.backgroundPosition = "center"),
                                        (o.style.display = "flex"));
                                }),
                                    e.readAsDataURL(t));
                            }
                        }),
                        o.addEventListener("click", () => {
                            ((n.style.backgroundImage = ""),
                                (o.style.display = "none"),
                                t.classList.remove("show"),
                                (i.value = ""));
                        }));
                }),
                (function () {
                    const e = new URLSearchParams(window.location.search),
                        t = e.get("post") || e.get("p");
                    if (!t) return;
                    let o = !1;

                    function n() {
                        if (o) return;
                        const e = document.querySelectorAll("button, a, div, span, li");
                        for (const t of e) {
                            if (t.children.length > 2) continue;
                            const e = (t.textContent || "").trim(),
                                n = t.getAttribute("onclick") || "",
                                i =
                                    t.getAttribute("data-tab") ||
                                    t.getAttribute("data-target") ||
                                    "";
                            if (
                                "عامة" === e ||
                                "الصفحة العامة" === e ||
                                n.includes("public") ||
                                i.includes("public")
                            )
                                return (t.click(), void (o = !0));
                        }
                        const t = document.querySelector(
                            "#public-posts, #public-feed, .public-posts, [id*='public']",
                        );
                        t && null === t.offsetParent && (t.style.display = "block");
                    }
                    const i = () => {
                        n();
                        let e = 0;
                        const i = setInterval(() => {
                            (e++,
                                o || n(),
                                ((function () {
                                    const e = [
                                        `[data-post-id="${t}"]`,
                                        `[data-id="${t}"]`,
                                        `#post-${t}`,
                                        `#${t}`,
                                        `[onclick*="${t}"]`,
                                    ];
                                    for (const t of e) {
                                        const e = document.querySelector(t);
                                        if (e) {
                                            const t =
                                                e.closest(".post-card, .post, .card, article") || e;
                                            if (null !== t.offsetParent)
                                                return (
                                                    t.scrollIntoView({
                                                        behavior: "smooth",
                                                        block: "center",
                                                    }),
                                                    (t.style.transition =
                                                        "box-shadow 0.4s ease, outline 0.4s ease"),
                                                    (t.style.outline = "2.5px solid #ff2b56"),
                                                    (t.style.boxShadow =
                                                        "0 0 24px rgba(255, 43, 86, 0.45)"),
                                                    setTimeout(() => {
                                                        ((t.style.outline = "none"),
                                                            (t.style.boxShadow = ""));
                                                    }, 4500),
                                                    !0
                                                );
                                        }
                                    }
                                    return !1;
                                })() ||
                                    e >= 25) &&
                                    clearInterval(i));
                        }, 400);
                    };
                    "loading" === document.readyState
                        ? document.addEventListener("DOMContentLoaded", i)
                        : i();
                })(),
                document.getElementById("changeCoverBtnMain")?.addEventListener("click", (e) => {
                    (e.preventDefault(),
                        e.stopPropagation(),
                        document.getElementById("coverDropdown")?.classList.remove("show"),
                        openPhotoPicker("cover"));
                }),
                document
                    .getElementById("changeCoverBtnDropdown")
                    ?.addEventListener("click", (e) => {
                        (e.preventDefault(), openPhotoPicker("cover"));
                    }),
                document.getElementById("changeProfileBtn")?.addEventListener("click", (e) => {
                    (e.preventDefault(), openPhotoPicker("profile"));
                }),
                document.getElementById("uploadNewCoverBtn")?.addEventListener("click", () => {
                    const e =
                        "profile" === (window.activePhotoTarget || "cover")
                            ? "profileUploadInput"
                            : "coverUploadInput";
                    document.getElementById(e)?.click();
                }),
                document.getElementById("closeCoverModal")?.addEventListener("click", () => {
                    const e = document.getElementById("coverOptionsModal");
                    e && (e.style.display = "none");
                }),
                document.getElementById("coverOptionsModal")?.addEventListener("click", (e) => {
                    "coverOptionsModal" === e.target.id && (e.target.style.display = "none");
                }));
            let unsubscribeActivity = null;

            function watchAccountActivity(e, t, o = !1) {
                if (!e || !t) return;
                unsubscribeActivity && unsubscribeActivity();
                let n = e.collection("posts").where("userId", "==", t);
                (o && (n = n.where("privacy", "==", "public")),
                    (unsubscribeActivity = n.onSnapshot(
                        (e) => {
                            updateAccountActivity(e.docs.map((e) => e.data()));
                        },
                        (e) => {
                            console.error("خطأ في جلب إحصائيات الحساب:", e);
                        },
                    )));
            }

            function updateAccountActivity(e) {
                if (!Array.isArray(e)) return;
                const t = e.length,
                    o = /(youtube\.com|youtu\.be|vimeo\.com|\.mp4|\.webm|\.mov)/i,
                    n = e.filter((e) => {
                        const t = Boolean(
                                e.videoData || e.video || e.videoUrl || "video" === e.type,
                            ),
                            n = `${e.content || e.text || ""} ${e.link || ""}`;
                        return t || o.test(n);
                    }).length,
                    i = document.getElementById("posts-count"),
                    s = document.getElementById("flashes-count"),
                    r = document.getElementById("user-rank");
                if (i) {
                    const e = 0 === t ? "منشور" : t >= 3 && t <= 10 ? "منشورات" : "منشوراً";
                    i.textContent = `${t} ${e}`;
                }
                if (s) {
                    const e = 0 === n ? "فلاشة" : n >= 3 && n <= 10 ? "فلاشات" : "فلاشة";
                    s.textContent = `${n} ${e}`;
                }
                if (r) {
                    const e = t + n;
                    r.textContent =
                        e >= 50 ? "عضو متفاعل جداً 🔥" : e >= 15 ? "عضو نشط" : "عضو جديد";
                }
            }
            ((window.incrementUnifiedViews = async function (e, t = "posts") {
                try {
                    const o = firebase.firestore().collection(t).doc(e);
                    (await o.update({
                        views: firebase.firestore.FieldValue.increment(1),
                    }),
                        document.querySelectorAll(`[data-view-count="${e}"]`).forEach((e) => {
                            const t = parseInt(e.textContent, 10) || 0;
                            e.textContent = t + 1;
                        }));
                } catch (e) {
                    console.warn("incrementUnifiedViews error:", e);
                }
            }),
                (window.recordPostView = function (e, t) {
                    const o = `viewed_${t}_${e}`;
                    sessionStorage.getItem(o) ||
                        (sessionStorage.setItem(o, "1"), window.incrementUnifiedViews(e, t));
                }),
                (window.recordPostView = async function (e, t = "posts") {
                    const o = window.authSystem?.currentUser?.uid;
                    if (!o) return;
                    const n = `viewed_${t}_${e}`;
                    if (!sessionStorage.getItem(n))
                        try {
                            (await firebase
                                .firestore()
                                .collection(t)
                                .doc(e)
                                .update({
                                    viewedBy: firebase.firestore.FieldValue.arrayUnion(o),
                                }),
                                sessionStorage.setItem(n, "1"));
                        } catch (e) {
                            console.warn("recordPostView:", e.code, e.message);
                        }
                }),
                (window.postViewObserver = new IntersectionObserver(
                    (e) => {
                        e.forEach((e) => {
                            const t = e.target;
                            e.isIntersecting
                                ? (t._viewTimer = setTimeout(() => {
                                      const e = t.dataset.postId;
                                      (e &&
                                          window.recordPostView(e, t.dataset.collection || "posts"),
                                          window.postViewObserver.unobserve(t));
                                  }, 1e3))
                                : t._viewTimer &&
                                  (clearTimeout(t._viewTimer), (t._viewTimer = null));
                        });
                    },
                    {
                        threshold: 0.5,
                    },
                )));

//*******************************googletranslation*************************//
            const rtlLangs = ["ar", "he", "iw", "fa", "ur", "ps", "sd", "ug", "yi", "ckb", "dv"];
            let googleSelectElement = null;

            function getSavedLanguage() {
                const e = document.cookie.match(/(?:^|;\s*)googtrans=\/ar\/([^;]+)/);
                return e ? e[1] : "ar";
            }
            const initialLang = getSavedLanguage();

            function googleTranslateElementInit() {
                new google.translate.TranslateElement(
                    {
                        pageLanguage: "ar",
                        autoDisplay: !1,
                    },
                    "google_translate_element",
                );
                const e = setInterval(() => {
                    const t = document.querySelector("select.goog-te-combo");
                    t &&
                        t.options.length > 1 &&
                        (clearInterval(e), (googleSelectElement = t), populateCustomSelect(t));
                }, 200);
            }

            function populateCustomSelect(e) {
                const t = document.getElementById("custom-lang-select");
                if (!t) return;
                Array.from(e.options).forEach((e) => {
                    if (e.value && "ar" !== e.value) {
                        const o = document.createElement("option");
                        ((o.value = e.value), (o.textContent = e.textContent), t.appendChild(o));
                    }
                });
                const o = getSavedLanguage();
                ((t.value = o),
                    (document.documentElement.dir = rtlLangs.includes(o) ? "rtl" : "ltr"));
            }

            function changeLanguage(e) {
                if (
                    ((document.documentElement.dir = rtlLangs.includes(e) ? "rtl" : "ltr"),
                    "ar" === e)
                ) {
                    const e = location.hostname,
                        t = e.split(".").slice(-2).join(".");
                    return (
                        [
                            "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;",
                            `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${e};`,
                            `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.${e};`,
                            `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.${t};`,
                        ].forEach((e) => (document.cookie = e)),
                        void location.reload()
                    );
                }
                googleSelectElement &&
                    ((googleSelectElement.value = e),
                    googleSelectElement.dispatchEvent(
                        new Event("change", {
                            bubbles: !0,
                        }),
                    ));
            }
            ((document.documentElement.dir = rtlLangs.includes(initialLang) ? "rtl" : "ltr"),
                (function () {
                    const e = document.createElement("script");
                    ((e.src =
                        "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit"),
                        (e.async = !0),
                        document.body.appendChild(e));
                })());
 
 

    
      
