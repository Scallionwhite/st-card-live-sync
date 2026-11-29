// 角色卡遠端即時更新器 (Card Live Sync) — SillyTavern 第三方擴充插件
// 支援從 GitHub Raw / jsDelivr / 任意 JSON URL 一鍵拉取最新 V2/V3 角色卡，
// 自動覆蓋更新既有角色卡本體與同名世界書，不刪除聊天紀錄、不產生重複世界書。

(function () {
  const EXT_KEY = 'st_card_live_sync';
  const MENU_BTN_ID = 'scls-wand-sync-btn';

  function getCtx() {
    if (window.SillyTavern && typeof window.SillyTavern.getContext === 'function') {
      return window.SillyTavern.getContext();
    }
    return null;
  }

  function getSettings() {
    const ctx = getCtx();
    if (!ctx || !ctx.extensionSettings) {
      return { useMirror: false, githubToken: '', cards: [] };
    }
    if (!ctx.extensionSettings[EXT_KEY]) {
      ctx.extensionSettings[EXT_KEY] = { useMirror: false, githubToken: '', cards: [] };
    }
    const st = ctx.extensionSettings[EXT_KEY];
    if (!Array.isArray(st.cards)) st.cards = [];
    if (typeof st.githubToken !== 'string') st.githubToken = '';
    return st;
  }

  function saveSettings() {
    const ctx = getCtx();
    if (ctx && typeof ctx.saveSettingsDebounced === 'function') {
      ctx.saveSettingsDebounced();
    }
  }

  function notify(type, msg) {
    if (window.toastr && typeof window.toastr[type] === 'function') {
      window.toastr[type](msg, '角色卡即時更新');
    } else {
      console.log('[CardLiveSync][' + type + ']', msg);
    }
  }

  function appendLog(line) {
    const el = document.getElementById('scls-log');
    if (!el) return;
    const now = new Date().toLocaleTimeString('zh-Hant', { hour12: false });
    el.textContent = `[${now}] ${line}\n` + el.textContent;
  }

  // 解析 GitHub 網址（支援 blob 與 raw），並依是否填寫私人 Token 決定走官方 API 或公開線路
  function buildFetchTarget(rawUrl, useMirror, githubToken) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return { url: '', headers: {} };

    const token = String(githubToken || '').trim();
    let gh = null;
    const blobMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i);
    const rawMatch = trimmed.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i);
    if (blobMatch) {
      gh = { owner: blobMatch[1], repo: blobMatch[2], branch: blobMatch[3], filePath: blobMatch[4] };
    } else if (rawMatch) {
      gh = { owner: rawMatch[1], repo: rawMatch[2], branch: rawMatch[3], filePath: rawMatch[4] };
    }

    if (gh && token) {
      // 私人倉庫安全模式：透過 GitHub REST API + Bearer Token 直接拉取原始檔，不需公開倉庫
      const encodedPath = gh.filePath.split('/').map(encodeURIComponent).join('/');
      const apiUrl = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/${encodedPath}?ref=${encodeURIComponent(gh.branch)}`;
      return {
        url: withCacheBust(apiUrl),
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github.raw',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        isPrivate: true,
      };
    }

    if (gh) {
      const publicUrl = useMirror
        ? `https://testingcf.jsdelivr.net/gh/${gh.owner}/${gh.repo}@${gh.branch}/${gh.filePath}`
        : `https://raw.githubusercontent.com/${gh.owner}/${gh.repo}/${gh.branch}/${gh.filePath}`;
      return { url: withCacheBust(publicUrl), headers: {}, isPrivate: false };
    }

    return { url: withCacheBust(trimmed), headers: {}, isPrivate: false };
  }

  function withCacheBust(url) {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}_t=${Date.now()}`;
  }

  function getAuthHeaders(extra) {
    const ctx = getCtx();
    let base = {};
    if (ctx && typeof ctx.getRequestHeaders === 'function') {
      base = ctx.getRequestHeaders() || {};
    }
    return Object.assign({}, base, extra || {});
  }

  // 將 V2/V3 character_book.entries 陣列轉為 SillyTavern 世界書物件格式
  function convertCharacterBookToWorldInfo(book) {
    const entriesObj = {};
    const list = Array.isArray(book && book.entries) ? book.entries : [];
    list.forEach((e, idx) => {
      const uid = typeof e.id === 'number' ? e.id : idx;
      const ext = e.extensions || {};
      entriesObj[String(uid)] = {
        uid,
        key: Array.isArray(e.keys) ? e.keys : [],
        keysecondary: Array.isArray(e.secondary_keys) ? e.secondary_keys : [],
        comment: e.comment || '',
        content: e.content || '',
        constant: Boolean(e.constant),
        vectorized: Boolean(ext.vectorized),
        selective: e.selective !== undefined ? Boolean(e.selective) : true,
        selectiveLogic: ext.selectiveLogic !== undefined ? ext.selectiveLogic : 0,
        addMemo: true,
        order: e.insertion_order !== undefined ? e.insertion_order : 100,
        position: ext.position !== undefined ? ext.position : (e.position === 'before_char' ? 0 : 1),
        disable: e.enabled === false,
        excludeRecursion: Boolean(ext.exclude_recursion),
        preventRecursion: Boolean(ext.prevent_recursion),
        delayUntilRecursion: Boolean(ext.delay_until_recursion),
        probability: ext.probability !== undefined ? ext.probability : 100,
        useProbability: ext.useProbability !== undefined ? Boolean(ext.useProbability) : true,
        depth: ext.depth !== undefined ? ext.depth : 4,
        group: ext.group || '',
        groupOverride: Boolean(ext.group_override),
        groupWeight: ext.group_weight !== undefined ? ext.group_weight : 100,
        scanDepth: ext.scan_depth !== undefined ? ext.scan_depth : null,
        caseSensitive: ext.case_sensitive !== undefined ? ext.case_sensitive : null,
        matchWholeWords: ext.match_whole_words !== undefined ? ext.match_whole_words : null,
        useGroupScoring: Boolean(ext.use_group_scoring),
        automationId: ext.automation_id || '',
        role: ext.role !== undefined ? ext.role : 0,
        sticky: ext.sticky !== undefined ? ext.sticky : 0,
        cooldown: ext.cooldown !== undefined ? ext.cooldown : 0,
        delay: ext.delay !== undefined ? ext.delay : 0,
        displayIndex: ext.display_index !== undefined ? ext.display_index : idx,
      };
    });
    return { entries: entriesObj };
  }

  async function overwriteWorldbook(book) {
    const name = book && book.name ? String(book.name).trim() : '';
    if (!name) return { updated: false, reason: '無世界書名稱' };

    const wiData = convertCharacterBookToWorldInfo(book);
    const res = await fetch('/api/worldinfo/edit', {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name, data: wiData }),
    });
    if (!res.ok) {
      throw new Error(`更新世界書失敗 (HTTP ${res.status})`);
    }
    return { updated: true, name, count: Object.keys(wiData.entries).length };
  }

  async function upsertCharacterCard(cardJson, filename) {
    const ctx = getCtx();
    if (!ctx) throw new Error('無法取得 SillyTavern Context');

    const data = cardJson.data || cardJson;
    const cardName = String(data.name || cardJson.name || '').trim();
    if (!cardName) throw new Error('JSON 缺少角色名稱 (data.name)');

    const chars = Array.isArray(ctx.characters) ? ctx.characters : [];
    const existing = chars.find((c) => c && c.name === cardName);

    if (existing && existing.avatar) {
      // 覆蓋更新既有角色卡（保留頭像與所有聊天紀錄）
      const payload = {
        avatar: existing.avatar,
        name: cardName,
        description: data.description !== undefined ? data.description : '',
        personality: data.personality !== undefined ? data.personality : '',
        scenario: data.scenario !== undefined ? data.scenario : '',
        first_mes: data.first_mes !== undefined ? data.first_mes : '',
        mes_example: data.mes_example !== undefined ? data.mes_example : '',
        creatorcomment: data.creator_notes !== undefined ? data.creator_notes : (cardJson.creatorcomment || ''),
        tags: Array.isArray(data.tags) ? data.tags : [],
        data: {
          name: cardName,
          description: data.description !== undefined ? data.description : '',
          personality: data.personality !== undefined ? data.personality : '',
          scenario: data.scenario !== undefined ? data.scenario : '',
          first_mes: data.first_mes !== undefined ? data.first_mes : '',
          mes_example: data.mes_example !== undefined ? data.mes_example : '',
          creator_notes: data.creator_notes !== undefined ? data.creator_notes : '',
          system_prompt: data.system_prompt !== undefined ? data.system_prompt : '',
          post_history_instructions: data.post_history_instructions !== undefined ? data.post_history_instructions : '',
          alternate_greetings: Array.isArray(data.alternate_greetings) ? data.alternate_greetings : [],
          tags: Array.isArray(data.tags) ? data.tags : [],
          creator: data.creator || '',
          character_version: data.character_version || '',
          extensions: data.extensions || {},
          character_book: data.character_book || undefined,
        },
      };

      const res = await fetch('/api/characters/merge-attributes', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(`覆蓋更新角色卡失敗 (HTTP ${res.status})`);
      }
      return { mode: 'updated', name: cardName };
    }

    // 尚未存在同名角色：改走標準首次匯入 API
    const formData = new FormData();
    const blob = new Blob([JSON.stringify(cardJson)], { type: 'application/json' });
    formData.append('avatar', blob, filename || `${cardName}.json`);
    formData.append('file_type', 'json');

    const headers = getAuthHeaders();
    delete headers['Content-Type']; // 讓瀏覽器自動設定 multipart boundary

    const res = await fetch('/api/characters/import', {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) {
      throw new Error(`首次匯入角色卡失敗 (HTTP ${res.status})`);
    }
    return { mode: 'imported', name: cardName };
  }

  async function syncOneCard(entry) {
    const settings = getSettings();
    const target = buildFetchTarget(entry.url, settings.useMirror, settings.githubToken);
    if (!target.url) throw new Error('請先填入有效的 JSON 網址');

    appendLog(`開始拉取（${target.isPrivate ? '私人倉庫 API 模式' : '公開線路'}）：${entry.url}`);
    const res = await fetch(target.url, { cache: 'no-store', headers: target.headers });
    if (!res.ok) {
      const hint = target.isPrivate
        ? '請確認私人倉庫 Token 未過期且具備該倉庫 Contents: Read-only 權限'
        : '若為私人倉庫，請於上方填入 GitHub 唯讀 Token';
      throw new Error(`下載失敗 (HTTP ${res.status})，${hint}`);
    }

    const cardJson = await res.json();
    const data = cardJson.data || cardJson;
    const cardName = String(data.name || cardJson.name || entry.name || '未命名角色').trim();

    const charResult = await upsertCharacterCard(cardJson, `${cardName}.json`);
    let wbMsg = '無內嵌世界書';
    if (data.character_book && Array.isArray(data.character_book.entries) && data.character_book.entries.length > 0) {
      const wbRes = await overwriteWorldbook(data.character_book);
      if (wbRes.updated) {
        wbMsg = `世界書「${wbRes.name}」已覆蓋（${wbRes.count} 條）`;
      }
    }

    // 刷新 SillyTavern 角色與世界書快取
    const ctx = getCtx();
    try {
      if (ctx && typeof ctx.getCharacters === 'function') await ctx.getCharacters();
      if (ctx && typeof ctx.updateWorldInfoList === 'function') await ctx.updateWorldInfoList();
    } catch (e) {}

    entry.name = cardName;
    entry.lastSync = new Date().toLocaleString('zh-Hant', { hour12: false });
    saveSettings();
    renderList();

    const actionText = charResult.mode === 'updated' ? '已覆蓋更新' : '已首次匯入';
    const summary = `「${cardName}」${actionText}；${wbMsg}。若更新了前端／腳本，請重新整理網頁套用。`;
    appendLog(`✓ ${summary}`);
    notify('success', summary);
  }

  async function syncAllCards() {
    const settings = getSettings();
    if (!settings.cards.length) {
      notify('warning', '尚未新增任何遠端角色卡網址，請先到擴充設定中新增。');
      return;
    }
    for (let i = 0; i < settings.cards.length; i++) {
      try {
        await syncOneCard(settings.cards[i]);
      } catch (err) {
        const msg = `「${settings.cards[i].name || settings.cards[i].url}」失敗：${err.message}`;
        appendLog(`✗ ${msg}`);
        notify('error', msg);
      }
    }
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderList() {
    const listEl = document.getElementById('scls-list');
    if (!listEl) return;
    const settings = getSettings();
    if (!settings.cards.length) {
      listEl.innerHTML = '<div class="scls-desc">尚未訂閱任何遠端角色卡。在上方貼上 GitHub JSON 網址並點擊「新增訂閱」即可。</div>';
      return;
    }
    listEl.innerHTML = settings.cards.map((c, idx) => `
      <div class="scls-item" data-idx="${idx}">
        <div class="scls-item-head">
          <span class="scls-item-name">${esc(c.name || '待首次同步取得名稱')}</span>
          <div class="scls-row">
            <button type="button" class="scls-btn" data-sync-one="${idx}">↻ 立即覆蓋更新</button>
            <button type="button" class="scls-btn danger" data-del-one="${idx}">移除</button>
          </div>
        </div>
        <div class="scls-item-url">${esc(c.url)}</div>
        <div class="scls-item-meta">上次同步：${esc(c.lastSync || '尚未同步')}</div>
      </div>
    `).join('');
  }

  function mountSettingsUI() {
    if (document.getElementById('scls-settings-root')) return;
    const container = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!container) return;

    const settings = getSettings();
    const wrap = document.createElement('div');
    wrap.id = 'scls-settings-root';
    wrap.className = 'inline-drawer';
    wrap.innerHTML = `
      <div class="inline-drawer-toggle inline-drawer-header">
        <b>角色卡遠端即時更新器 (Card Live Sync)</b>
        <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
      </div>
      <div class="inline-drawer-content">
        <div class="scls-box">
          <p class="scls-desc">
            貼上 GitHub 檔案網址（支援 <b>Private 私人倉庫</b>防外流），手機上點一下即可自動拉取最新角色卡，覆蓋原角色本體與同名世界書，保留既有聊天紀錄。
          </p>
          <div class="scls-row">
            <input type="password" class="scls-input" id="scls-gh-token" value="${esc(settings.githubToken || '')}" placeholder="GitHub 私人倉庫唯讀 Token（選填，僅存本機酒館設定；填寫後自動走私人倉庫安全拉取）">
          </div>
          <label class="scls-check">
            <input type="checkbox" id="scls-mirror" ${settings.useMirror ? 'checked' : ''}>
            <span>公開倉庫啟用 jsDelivr 加速線路（私人倉庫填入 Token 後會自動走 GitHub 官方 API）</span>
          </label>
          <div class="scls-row">
            <input type="text" class="scls-input" id="scls-new-name" placeholder="備註名稱（可留空，自動讀取卡名）" style="flex:0 1 160px;">
            <input type="url" class="scls-input" id="scls-new-url" placeholder="貼上 GitHub JSON 網址（支援 blob 或 raw 網址）">
            <button type="button" class="scls-btn" id="scls-add-btn">＋ 新增訂閱</button>
          </div>
          <div class="scls-row">
            <button type="button" class="scls-btn" id="scls-sync-all">⚡ 一鍵更新全部角色卡</button>
            <button type="button" class="scls-btn secondary" id="scls-reload-page">🔄 重新整理酒館頁面</button>
          </div>
          <div class="scls-list" id="scls-list"></div>
          <div class="scls-log" id="scls-log">就緒。</div>
        </div>
      </div>
    `;
    container.appendChild(wrap);

    wrap.querySelector('#scls-gh-token').addEventListener('input', (e) => {
      const st = getSettings();
      st.githubToken = e.target.value.trim();
      saveSettings();
    });

    wrap.querySelector('#scls-mirror').addEventListener('change', (e) => {
      const st = getSettings();
      st.useMirror = Boolean(e.target.checked);
      saveSettings();
    });

    wrap.querySelector('#scls-add-btn').addEventListener('click', () => {
      const nameInput = wrap.querySelector('#scls-new-name');
      const urlInput = wrap.querySelector('#scls-new-url');
      const url = urlInput.value.trim();
      if (!url) {
        notify('warning', '請輸入角色卡 JSON 網址');
        return;
      }
      const st = getSettings();
      st.cards.push({
        name: nameInput.value.trim() || '',
        url,
        lastSync: '',
      });
      nameInput.value = '';
      urlInput.value = '';
      saveSettings();
      renderList();
      appendLog(`已新增訂閱：${url}`);
    });

    wrap.querySelector('#scls-sync-all').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '⏳ 同步中…';
      try {
        await syncAllCards();
      } finally {
        btn.disabled = false;
        btn.textContent = '⚡ 一鍵更新全部角色卡';
      }
    });

    wrap.querySelector('#scls-reload-page').addEventListener('click', () => {
      window.location.reload();
    });

    wrap.querySelector('#scls-list').addEventListener('click', async (e) => {
      const syncBtn = e.target.closest('[data-sync-one]');
      if (syncBtn) {
        const idx = Number(syncBtn.getAttribute('data-sync-one'));
        const st = getSettings();
        const item = st.cards[idx];
        if (!item) return;
        syncBtn.disabled = true;
        syncBtn.textContent = '⏳ 更新中…';
        try {
          await syncOneCard(item);
        } catch (err) {
          appendLog(`✗ ${err.message}`);
          notify('error', err.message);
        } finally {
          syncBtn.disabled = false;
          syncBtn.textContent = '↻ 立即覆蓋更新';
        }
        return;
      }

      const delBtn = e.target.closest('[data-del-one]');
      if (delBtn) {
        const idx = Number(delBtn.getAttribute('data-del-one'));
        const st = getSettings();
        st.cards.splice(idx, 1);
        saveSettings();
        renderList();
      }
    });

    renderList();
  }

  // 在魔棒選單 (#extensionsMenu) 放一顆手機快捷按鈕
  function mountWandMenuButton() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById(MENU_BTN_ID)) return;
    const item = document.createElement('div');
    item.id = MENU_BTN_ID;
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.style.cursor = 'pointer';
    item.innerHTML = '<div class="fa-solid fa-cloud-arrow-down extensionsMenuExtensionButton"></div><span>一鍵更新訂閱角色卡</span>';
    item.addEventListener('click', () => {
      syncAllCards();
    });
    menu.appendChild(item);
  }

  function boot() {
    mountSettingsUI();
    mountWandMenuButton();
    setInterval(mountWandMenuButton, 4000);
  }

  if (window.jQuery) {
    window.jQuery(() => setTimeout(boot, 500));
  } else {
    window.addEventListener('DOMContentLoaded', () => setTimeout(boot, 500));
  }
})();
