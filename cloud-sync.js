(() => {
  const config = window.RAFIQ_SUPABASE || {};
  if (!config.url || !config.publishableKey || config.publishableKey.startsWith('REPLACE_')) return;

  const client = window.supabase?.createClient?.(config.url, config.publishableKey);
  const keyBase = 'rafiq-shop-data-v1';
  const state = { enabled: true, ready: false, applyingRemote: false, user: null, storageKey: null, updatedAt: null, timer: null, lastEdit: 0 };
  window.RafiqCloud = {
    enabled: true,
    get ready() { return state.ready; },
    get storageKey() { return state.storageKey; },
    queueSave
  };

  const style = document.createElement('style');
  style.textContent = `
    body.rafiq-cloud-mode:not(.rafiq-cloud-ready) .shell,body.rafiq-cloud-mode:not(.rafiq-cloud-ready) .mobile-nav,body.rafiq-cloud-mode:not(.rafiq-cloud-ready) .cloud-user-bar{display:none!important}
    .cloud-auth{position:fixed;inset:0;z-index:1000;background:#f6f7f4;display:none;place-items:center;padding:20px;font-family:'IBM Plex Sans Arabic',sans-serif;color:#182b27}
    body.rafiq-cloud-mode:not(.rafiq-cloud-ready) .cloud-auth{display:grid}
    .cloud-box{width:min(430px,100%);background:white;border:1px solid #e9eeea;border-radius:22px;padding:28px;box-shadow:0 18px 60px #18362a12}
    .cloud-mark{width:48px;height:48px;border-radius:15px;background:#236b57;color:white;display:grid;place-items:center;font-size:23px;font-weight:700;margin-bottom:16px}
    .cloud-box h1{font-size:22px;margin:0 0 6px}.cloud-box p{color:#788781;line-height:1.8;margin:0 0 18px;font-size:13px}
    .cloud-field{display:grid;gap:6px;margin:13px 0}.cloud-field label{font-size:12px;color:#53645c}.cloud-field input{border:1px solid #e9eeea;border-radius:10px;padding:12px;outline:none;font:inherit;direction:ltr;text-align:left}
    .cloud-actions{display:flex;gap:9px;margin-top:18px}.cloud-actions button{flex:1}.cloud-link{border:0;background:none;color:#236b57;margin-top:14px;padding:5px;font:inherit;cursor:pointer}
    .cloud-message{font-size:12px;min-height:20px;margin-top:13px;color:#a66b18}.cloud-user-bar{position:sticky;top:0;z-index:6;background:#e7f2ed;border-bottom:1px solid #d9e9e0;padding:8px 18px;display:none;align-items:center;gap:10px;font:12px 'IBM Plex Sans Arabic',sans-serif;color:#236b57}.cloud-user-bar button{margin-right:auto;border:1px solid #cfe0d6;background:white;border-radius:8px;padding:6px 10px;color:#236b57}
    .cloud-choice{position:fixed;inset:0;z-index:999;background:#14231f66;display:none;place-items:center;padding:18px}.cloud-choice.open{display:grid}.cloud-choice-box{width:min(470px,100%);background:#fff;border-radius:18px;padding:24px;box-shadow:0 20px 70px #10251e30}.cloud-choice-box h2{margin:0 0 7px;font-size:19px}.cloud-choice-box p{color:#788781;font-size:13px;line-height:1.8}.cloud-choice-box button{margin:5px 4px 0 0}
  `;
  document.head.append(style);
  document.body.classList.add('rafiq-cloud-mode');
  document.body.insertAdjacentHTML('beforeend', `
    <div class="cloud-auth" id="cloudAuth"><section class="cloud-box"><div class="cloud-mark">ر</div><h1>رفيق، بيانات محلك معاك</h1><p>سجّل الدخول لفتح بيانات محلك ومزامنتها بين أجهزتك.</p>
      <div class="cloud-field"><label for="cloudEmail">البريد الإلكتروني</label><input id="cloudEmail" type="email" autocomplete="email" placeholder="name@example.com"></div>
      <div class="cloud-field"><label for="cloudPassword">كلمة المرور</label><input id="cloudPassword" type="password" autocomplete="current-password" placeholder="٨ أحرف على الأقل"></div>
      <div class="cloud-actions"><button class="primary" id="cloudSubmit">تسجيل الدخول</button></div>
      <button class="cloud-link" id="cloudMode">إنشاء حساب جديد للمحل</button><div class="cloud-message" id="cloudMessage" role="status"></div>
    </section></div>
    <div class="cloud-user-bar" id="cloudUserBar"><span>☁️ مزامنة المحل مفعّلة</span><span id="cloudAccountLabel"></span><button id="cloudSignOut">تسجيل الخروج</button></div>
    <div class="cloud-choice" id="cloudChoice"><section class="cloud-choice-box"><h2>بيانات محفوظة على هذا الجهاز</h2><p>وجدت بيانات قديمة في رفيق. اختَر استيرادها إلى حسابك السحابي إذا كانت تخص هذا المحل. بيانات العرض التجريبية لن تُرفع.</p><button class="primary" id="cloudImport">استيراد بيانات المحل</button><button class="secondary" id="cloudStartFresh">البدء بدون استيراد</button></section></div>
  `);

  const authBox = document.getElementById('cloudAuth');
  const message = document.getElementById('cloudMessage');
  const submit = document.getElementById('cloudSubmit');
  let mode = 'signin';
  const localSnapshot = (() => { try { return JSON.parse(localStorage.getItem(keyBase) || 'null'); } catch { return null; } })();
  const arrays = x => ['products','sales','debts','payments'].every(k => Array.isArray(x?.[k]));
  const isDemo = x => {
    try { return arrays(x) && JSON.stringify(x.products) === JSON.stringify(sample.products) && JSON.stringify(x.sales) === JSON.stringify(sample.sales) && JSON.stringify(x.debts) === JSON.stringify(sample.debts) && JSON.stringify(x.payments) === JSON.stringify(sample.payments); }
    catch { return false; }
  };
  const realLegacy = arrays(localSnapshot) && !isDemo(localSnapshot);
  const setMessage = text => { message.textContent = text || ''; };
  const setMode = next => {
    mode = next;
    submit.textContent = mode === 'signin' ? 'تسجيل الدخول' : 'إنشاء حساب للمحل';
    document.getElementById('cloudMode').textContent = mode === 'signin' ? 'إنشاء حساب جديد للمحل' : 'عندي حساب بالفعل';
    document.getElementById('cloudPassword').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
    setMessage('');
  };
  document.getElementById('cloudMode').onclick = () => setMode(mode === 'signin' ? 'signup' : 'signin');
  if (!client) { setMessage('تعذّر تحميل خدمة المزامنة. حدّث الصفحة أو حاول لاحقًا.'); return; }

  function unlock(email) {
    document.body.classList.add('rafiq-cloud-ready');
    document.getElementById('cloudUserBar').style.display = 'flex';
    document.getElementById('cloudAccountLabel').textContent = email || '';
  }
  function lock() {
    state.ready = false; state.user = null; state.storageKey = null; state.updatedAt = null;
    document.body.classList.remove('rafiq-cloud-ready');
    document.getElementById('cloudUserBar').style.display = 'none';
    products = []; sales = []; debts = []; payments = [];
    renderAll();
  }
  async function fetchRow() {
    const { data, error } = await client.from('rafiq_shop_data').select('payload,updated_at').eq('user_id', state.user.id).maybeSingle();
    if (error) throw error;
    return data;
  }
  function applyPayload(payload) {
    products = Array.isArray(payload?.products) ? payload.products : [];
    sales = Array.isArray(payload?.sales) ? payload.sales : [];
    debts = Array.isArray(payload?.debts) ? payload.debts : [];
    payments = Array.isArray(payload?.payments) ? payload.payments : [];
  }
  function userCache() {
    try { const v = JSON.parse(localStorage.getItem(state.storageKey) || 'null'); return arrays(v) ? v : null; } catch { return null; }
  }
  async function saveNow() {
    if (!state.ready || !state.user || state.applyingRemote) return;
    const updatedAt = new Date().toISOString();
    const payload = {version:1,products,sales,debts,payments};
    const {data,error} = await client.from('rafiq_shop_data').upsert({user_id:state.user.id,payload,updated_at:updatedAt},{onConflict:'user_id'}).select('updated_at').single();
    if (error) { toast('تعذّرت المزامنة الآن؛ بيانات الجهاز محفوظة.'); console.error('Rafiq cloud sync:',error.message); return; }
    state.updatedAt = data.updated_at;
  }
  function queueSave() {
    if (!state.ready || state.applyingRemote) return;
    state.lastEdit = Date.now();
    clearTimeout(state.timer);
    state.timer = setTimeout(saveNow, 650);
  }
  async function chooseLocalImport() {
    state.storageKey = `${keyBase}:${state.user.id}`;
    const personalCache = userCache();
    const importData = personalCache || (realLegacy ? localSnapshot : null);
    if (importData) {
      document.getElementById('cloudChoice').classList.add('open');
      document.getElementById('cloudImport').onclick = async () => {
        applyPayload(importData); document.getElementById('cloudChoice').classList.remove('open');
        state.ready = true; state.applyingRemote = true; renderAll(); state.applyingRemote = false; unlock(state.user.email); await saveNow();
      };
      document.getElementById('cloudStartFresh').onclick = async () => {
        applyPayload({}); document.getElementById('cloudChoice').classList.remove('open');
        state.ready = true; state.applyingRemote = true; renderAll(); state.applyingRemote = false; unlock(state.user.email); await saveNow();
      };
    } else {
      applyPayload({}); state.ready = true; state.applyingRemote = true; renderAll(); state.applyingRemote = false; unlock(state.user.email); await saveNow();
    }
  }
  async function openSession(session) {
    if (!session?.user) { lock(); authBox.style.display = 'grid'; return; }
    state.user = session.user; state.storageKey = `${keyBase}:${session.user.id}`;
    setMessage('جارٍ تحميل بيانات المحل…');
    try {
      const row = await fetchRow();
      if (row?.payload && arrays(row.payload)) {
        state.applyingRemote = true; applyPayload(row.payload); state.updatedAt = row.updated_at; renderAll(); state.applyingRemote = false;
        state.ready = true; authBox.style.display = 'none'; unlock(session.user.email);
      } else {
        authBox.style.display = 'none'; await chooseLocalImport();
      }
      setInterval(refreshRemote, 15000);
    } catch (error) {
      state.applyingRemote = false; setMessage('تعذّر الوصول لقاعدة البيانات. تأكد من إعداد جدول رفيق ثم أعد المحاولة.');
      console.error('Rafiq cloud load:',error.message);
    }
  }
  async function refreshRemote() {
    if (!state.ready || !state.user || Date.now() - state.lastEdit < 15000) return;
    try {
      const row = await fetchRow();
      if (row?.payload && row.updated_at !== state.updatedAt && arrays(row.payload)) {
        state.applyingRemote = true; applyPayload(row.payload); state.updatedAt = row.updated_at; renderAll(); state.applyingRemote = false;
      }
    } catch (error) { console.error('Rafiq refresh:',error.message); }
  }
  submit.onclick = async () => {
    const email = document.getElementById('cloudEmail').value.trim();
    const password = document.getElementById('cloudPassword').value;
    if (!email || password.length < 8) { setMessage('اكتب بريدك وكلمة مرور من ٨ أحرف على الأقل.'); return; }
    submit.disabled = true; setMessage(mode === 'signin' ? 'جارٍ تسجيل الدخول…' : 'جارٍ إنشاء الحساب…');
    try {
      if (mode === 'signin') {
        const {error} = await client.auth.signInWithPassword({email,password});
        if (error) throw error;
      } else {
        const {data,error} = await client.auth.signUp({email,password,options:{emailRedirectTo:location.href.split('#')[0]}});
        if (error) throw error;
        if (!data.session) setMessage('اتعمل الحساب. افتح رسالة التأكيد في بريدك، وبعدها ارجع وسجّل الدخول.');
      }
    } catch (error) { setMessage(error.message || 'تعذّر إكمال العملية. راجع البريد وكلمة المرور.'); }
    finally { submit.disabled = false; }
  };
  document.getElementById('cloudSignOut').onclick = async () => { await client.auth.signOut(); lock(); authBox.style.display = 'grid'; setMode('signin'); };
  client.auth.onAuthStateChange((event,session) => { if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') openSession(session); if (event === 'SIGNED_OUT') { lock(); authBox.style.display = 'grid'; } });
  client.auth.getSession().then(({data}) => { if (!data.session) { authBox.style.display='grid'; setMessage(''); } });
})();
