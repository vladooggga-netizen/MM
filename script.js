// НАЛАШТУВАННЯ БАЗИ ДАНИХ
const firebaseConfig = {
    databaseURL: "https://mm-messenger-default-rtdb.europe-west1.firebasedatabase.app/"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// ДАНІ ТА МОВНІ ПАКЕТИ
let currentUser = "";
let activeChatPartner = "";
let currentLang = "uk";

const langPack = {
    uk: {
        title: "Вхід або Реєстрація", login: "Увійти", reg: "Зареєструватись",
        search: "Пошук за @username...", nameErr: "Нікнейм має містити лише букви та цифри без пробілів!",
        passErr: "Введіть пароль!", userExists: "Цей @username вже зайнятий!",
        wrongPass: "Невірний пароль!", welcome: "Оберіть або знайдіть чат ліворуч",
        placeholder: "Напишіть повідомлення...", send: "Надіслати"
    },
    en: {
        title: "Login or Register", login: "Login", reg: "Register",
        search: "Search by @username...", nameErr: "Username must be alphanumeric, no spaces!",
        passErr: "Enter password!", userExists: "This @username is taken!",
        wrongPass: "Wrong password!", welcome: "Select or search a chat on the left",
        placeholder: "Type a message...", send: "Send"
    }
};

// Зміна мови
function setLanguage(lang) {
    currentLang = lang;
    document.getElementById('authTitle').innerText = langPack[lang].title;
    document.getElementById('btnLogin').innerText = langPack[lang].login;
    document.getElementById('btnRegister').innerText = langPack[lang].reg;
    document.getElementById('userSearchInput').placeholder = langPack[lang].search;
    document.getElementById('messageInput').placeholder = langPack[lang].placeholder;
    document.getElementById('sendBtn').innerText = langPack[lang].send;
    if(document.getElementById('currentChatPartner').hasAttribute('data-placeholder')) {
        document.getElementById('currentChatPartner').innerText = langPack[lang].welcome;
    }
}
function toggleLanguage() { setLanguage(currentLang === "uk" ? "en" : "uk"); }

// АВТЕНТИФІКАЦІЯ (РЕЄСТРАЦІЯ / ВХІД)
function handleAuth(type) {
    const username = document.getElementById('authUsername').value.trim().toLowerCase().replace('@', '');
    const password = document.getElementById('authPassword').value;
    const errorEl = document.getElementById('authError');
    errorEl.innerText = "";

    if (!/^[a-zA-Z0-9]+$/.test(username)) { errorEl.innerText = langPack[currentLang].nameErr; return; }
    if (!password) { errorEl.innerText = langPack[currentLang].passErr; return; }

    db.ref('users/' + username).once('value', (snapshot) => {
        const userData = snapshot.val();
        if (type === 'register') {
            if (userData) { errorEl.innerText = langPack[currentLang].userExists; } 
            else {
                db.ref('users/' + username).set({ password: password }, () => {
                    loginUser(username);
                });
            }
        } else if (type === 'login') {
            if (userData && userData.password === password) { loginUser(username); } 
            else { errorEl.innerText = langPack[currentLang].wrongPass; }
        }
    });
}

function loginUser(username) {
    currentUser = username;
    document.getElementById('authModal').classList.add('hidden');
    document.getElementById('messengerApp').classList.remove('hidden');
    document.getElementById('myUsernameDisplay').innerText = "@" + currentUser;
    setLanguage(currentLang);
    loadMyChats();
}

// СТВОРЕННЯ НОВОГО ЧАТУ
function startNewChat() {
    const partner = document.getElementById('userSearchInput').value.trim().toLowerCase().replace('@', '');
    if (!partner || partner === currentUser) return;

    db.ref('users/' + partner).once('value', (snapshot) => {
        if (snapshot.exists()) {
            openChatRoom(partner);
            document.getElementById('userSearchInput').value = "";
        } else {
            alert("User @" + partner + " not found!");
        }
    });
}

// ЗАВАНТАЖЕННЯ СПИСКУ ЧАТІВ
function loadMyChats() {
    db.ref('users/' + currentUser + '/my_dialogs').on('value', (snapshot) => {
        const listEl = document.getElementById('chatsList');
        listEl.innerHTML = "";
        if (!snapshot.exists()) return;

        snapshot.forEach((child) => {
            const partner = child.key;
            const chatItem = document.createElement('div');
            chatItem.className = `chat-item ${partner === activeChatPartner ? 'active' : ''}`;
            chatItem.onclick = () => openChatRoom(partner);
            chatItem.innerHTML = `
                <div class="chat-item-avatar">${partner.substring(0,2).toUpperCase()}</div>
                <div class="chat-name">@${partner}</div>
            `;
            listEl.appendChild(chatItem);
        });
    });
}

// ВІДКРИТТЯ КОНКРЕТНОЇ КІМНАТИ
let msgListener = null;
function openChatRoom(partner) {
    activeChatPartner = partner;
    
    // Візуальний апдейт заголовків
    const headerName = document.getElementById('currentChatPartner');
    headerName.innerText = "@" + partner;
    headerName.removeAttribute('data-placeholder');
    
    document.getElementById('inputArea').classList.remove('hidden');
    loadMyChats(); // Оновити фокус у списку

    // Додаємо чат в історію обом юзерам (щоб з'явився у списку)
    db.ref('users/' + currentUser + '/my_dialogs/' + partner).set(true);
    db.ref('users/' + partner + '/my_dialogs/' + currentUser).set(true);

    // Генеруємо унікальний ID для спільної кімнати (сортуємо ніки за алфавітом)
    const chatRoomId = currentUser < partner ? `${currentUser}_${partner}` : `${partner}_${currentUser}`;

    // Знімаємо старий слухач якщо був
    if (msgListener) db.ref('messages/' + chatRoomId).off('value', msgListener);

    // Завантажуємо повідомлення в реальному часі
    const box = document.getElementById('messagesBox');
    box.innerHTML = "";

    msgListener = db.ref('messages/' + chatRoomId).on('value', (snapshot) => {
        box.innerHTML = "";
        if(snapshot.exists()){
            snapshot.forEach((child) => {
                const msgData = child.val();
                const msgDiv = document.createElement('div');
                msgDiv.className = `message ${msgData.sender === currentUser ? 'outgoing' : 'incoming'}`;
                msgDiv.innerHTML = `
                    <div class="message-text">${msgData.text}</div>
                    <div class="message-time">${msgData.time}</div>
                `;
                box.appendChild(msgDiv);
            });
            box.scrollTop = box.scrollHeight;
        }
    });
}

// ВІДПРАВКА ПОВІДОМЛЕННЯ
function sendMessage() {
    const input = document.getElementById('messageInput');
    const text = input.value.trim();
    if (!text || !activeChatPartner) return;

    const chatRoomId = currentUser < activeChatPartner ? `${currentUser}_${activeChatPartner}` : `${activeChatPartner}_${currentUser}`;
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    db.ref('messages/' + chatRoomId).push({
        sender: currentUser,
        text: text,
        time: time
    });

    input.value = "";
}

function handleKeyPress(e) { if (e.key === 'Enter') sendMessage(); }