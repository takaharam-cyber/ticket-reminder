/* ========================================
   チケット予約リマインダー - メインスクリプト
   ======================================== */

// ----------------------------------------
// localStorage のキー定数
// ----------------------------------------
const STORAGE_KEYS = {
  SETTINGS:        'ticket_settings',       // 設定値（駅名・人数など）
  PURCHASE_STATE:  'ticket_purchase_state', // 購入状態（対象日付き）
};

// ----------------------------------------
// デフォルト設定値
// ----------------------------------------
const DEFAULT_SETTINGS = {
  // 新幹線
  skOutFrom:   '豊橋',
  skOutTo:     '名古屋',
  skOutTime:   '',
  skRetFrom:   '名古屋',
  skRetTo:     '豊橋',
  skRetTime:   '',
  skSeat:      '自由席',
  skPassengers: '1',
  skMemo:      '',
  // 近鉄特急
  ktFrom:      '桑名',
  ktTo:        '名古屋',
  ktTime:      '7:27',
  ktPassengers: '1',
  ktType:      '特急券',
  ktMemo:      '',
  // 共通
  commonMemo:  '',
  reserveMemo: '',
  notifyMemo:  '',
  // 予約URL（将来差し替え可能）
  urlShinkansen: 'https://www.jrcentral.co.jp/reservation/',
  urlKintetsu:   'https://ticket.kintetsu.co.jp/',
};

// ----------------------------------------
// 「次の木曜日」を計算する関数
//   今日が木曜なら「来週の木曜」ではなく「今日」を返す
//   今日が木曜を過ぎていれば次の木曜を返す
// ----------------------------------------
function getNextThursday() {
  // 日本時間で今日の日付を取得
  const now = new Date();
  const jstOffset = 9 * 60; // JST = UTC+9
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const jst = new Date(utc + jstOffset * 60000);

  const today = new Date(jst.getFullYear(), jst.getMonth(), jst.getDate());
  const dayOfWeek = today.getDay(); // 0=日, 1=月 ... 4=木 ... 6=土

  // 木曜日 = 4
  let daysUntilThursday = (4 - dayOfWeek + 7) % 7;

  // 今日が木曜なら今日を対象日にする（0のまま）
  // 木曜を過ぎていれば次の木曜にする（1〜6 → そのまま）
  // 月〜水なら今週の木曜にする

  const thursday = new Date(today);
  thursday.setDate(today.getDate() + daysUntilThursday);
  return thursday;
}

// ----------------------------------------
// 日付を "YYYY-MM-DD" 形式の文字列に変換
// ----------------------------------------
function dateToKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ----------------------------------------
// 日付を日本語表示用文字列に変換
//   例: "5月22日（木）"
// ----------------------------------------
function dateToJapanese(date) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const dayNames = ['日', '月', '火', '水', '木', '金', '土'];
  const day = dayNames[date.getDay()];
  return `${m}月${d}日（${day}）`;
}

// ----------------------------------------
// 設定をlocalStorageから読み込む
// ----------------------------------------
function loadSettings() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (saved) {
      return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(saved));
    }
  } catch (e) {
    console.warn('設定の読み込みに失敗しました:', e);
  }
  return Object.assign({}, DEFAULT_SETTINGS);
}

// ----------------------------------------
// 設定をlocalStorageに保存する
// ----------------------------------------
function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch (e) {
    console.warn('設定の保存に失敗しました:', e);
  }
}

// ----------------------------------------
// 購入状態をlocalStorageから読み込む
//   形式: { targetDate: "YYYY-MM-DD", purchased: bool }
//   対象日が変わっていたら自動リセット
// ----------------------------------------
function loadPurchaseState(targetDateKey) {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.PURCHASE_STATE);
    if (saved) {
      const state = JSON.parse(saved);
      // 対象日が一致するときだけ購入状態を返す（週が変わればリセット）
      if (state.targetDate === targetDateKey) {
        return state.purchased === true;
      }
    }
  } catch (e) {
    console.warn('購入状態の読み込みに失敗しました:', e);
  }
  return false; // デフォルトは未購入
}

// ----------------------------------------
// 購入状態をlocalStorageに保存する
// ----------------------------------------
function savePurchaseState(targetDateKey, purchased) {
  try {
    const state = { targetDate: targetDateKey, purchased: purchased };
    localStorage.setItem(STORAGE_KEYS.PURCHASE_STATE, JSON.stringify(state));
  } catch (e) {
    console.warn('購入状態の保存に失敗しました:', e);
  }
}

// ----------------------------------------
// 予約ページを開く
//   将来的に ?open=shinkansen などのURLパラメータや
//   ショートカットアプリとの連携に使いやすくするため関数化
// ----------------------------------------
function openReservationPage(type) {
  const settings = loadSettings();
  let url = '';
  if (type === 'shinkansen') {
    url = settings.urlShinkansen || DEFAULT_SETTINGS.urlShinkansen;
  } else if (type === 'kintetsu') {
    url = settings.urlKintetsu || DEFAULT_SETTINGS.urlKintetsu;
  }
  if (url) {
    window.open(url, '_blank', 'noopener');
  }
}

// ----------------------------------------
// URLパラメータを解析する
//   将来拡張用: ?open=shinkansen や ?open=kintetsu
//   例: https://yourapp.github.io/?open=shinkansen
// ----------------------------------------
function handleUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const open = params.get('open');
  if (open === 'shinkansen' || open === 'kintetsu') {
    // 将来実装: 指定された予約ページを自動で開く
    // openReservationPage(open);
    console.log('URLパラメータ open:', open);
  }
}

// ----------------------------------------
// ショートカット連携パネルの表示を更新する
//
// 【仕組みの概要】
//   購入済みにしたとき、「ショートカットに記録する」ボタンを表示する。
//   ボタンをタップすると shortcuts://run-shortcut?name=購入済みを記録&input=YYYY-MM-DD
//   というURLが開き、iPhoneショートカットアプリの「購入済みを記録」が実行される。
//   そのショートカットは対象日をiCloud Driveのファイルに保存する。
//   毎朝の通知ショートカットはそのファイルを読み、今週の対象日と一致すれば通知を止める。
// ----------------------------------------
function updateShortcutPanel(purchased, targetDateKey) {
  const panel = document.getElementById('shortcutPanel');
  const btn   = document.getElementById('btnShortcut');

  if (purchased) {
    panel.classList.add('visible');
    // shortcuts:// URLスキームで「購入済みを記録」ショートカットを呼び出す
    // input に対象日（YYYY-MM-DD）を渡す → ショートカット側でファイルに保存する
    const shortcutUrl =
      'shortcuts://run-shortcut?name=' +
      encodeURIComponent('購入済みを記録') +
      '&input=' + encodeURIComponent(targetDateKey);
    btn.href = shortcutUrl;
  } else {
    panel.classList.remove('visible');
  }
}

// ----------------------------------------
// ホーム画面の表示を更新する
// ----------------------------------------
function updateHomeView(settings, purchased, targetDate, targetDateKey) {
  // ショートカット連携パネルの表示切り替え
  updateShortcutPanel(purchased, targetDateKey);
  // 対象日の表示
  document.getElementById('targetDateDisplay').textContent = dateToJapanese(targetDate);

  // 購入状態バッジ（全体）
  const badge = document.getElementById('purchaseStatusBadge');
  if (purchased) {
    badge.textContent = '購入済み ✓';
    badge.classList.add('purchased');
  } else {
    badge.textContent = '未購入';
    badge.classList.remove('purchased');
  }

  // 各カードのバッジも同期（拡張時に個別管理できるよう分けてある）
  const skBadge = document.getElementById('shinkansenBadge');
  const ktBadge = document.getElementById('kintetsuBadge');
  [skBadge, ktBadge].forEach(b => {
    if (purchased) {
      b.textContent = '購入済み';
      b.classList.add('purchased');
    } else {
      b.textContent = '未購入';
      b.classList.remove('purchased');
    }
  });

  // 新幹線カード内容
  setText('disp-sk-out-from', settings.skOutFrom);
  setText('disp-sk-out-to', settings.skOutTo);
  setText('disp-sk-ret-from', settings.skRetFrom);
  setText('disp-sk-ret-to', settings.skRetTo);
  setText('disp-sk-seat', settings.skSeat);
  setText('disp-sk-passengers', settings.skPassengers + '名');
  setText('disp-sk-out-time',
    settings.skOutTime ? '時間帯: ' + settings.skOutTime : '時間帯: 指定なし');
  setText('disp-sk-ret-time',
    settings.skRetTime ? '時間帯: ' + settings.skRetTime : '時間帯: 指定なし');
  setText('disp-sk-memo', settings.skMemo);

  // 近鉄特急カード内容
  setText('disp-kt-from', settings.ktFrom);
  setText('disp-kt-to', settings.ktTo);
  setText('disp-kt-time', '発車: ' + settings.ktTime);
  setText('disp-kt-type', settings.ktType);
  setText('disp-kt-passengers', settings.ktPassengers + '名');
  setText('disp-kt-memo', settings.ktMemo);

  // 共通メモ
  const commonMemo = document.getElementById('disp-common-memo');
  commonMemo.textContent = settings.commonMemo || '（なし）';

  const notifyMemo = document.getElementById('disp-notify-memo');
  notifyMemo.textContent = settings.notifyMemo || '';
}

// テキスト設定ヘルパー
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text || '';
}

// ----------------------------------------
// 設定フォームに値をセットする
// ----------------------------------------
function populateSettingsForm(settings) {
  setVal('sk-out-from',   settings.skOutFrom);
  setVal('sk-out-to',     settings.skOutTo);
  setVal('sk-out-time',   settings.skOutTime);
  setVal('sk-ret-from',   settings.skRetFrom);
  setVal('sk-ret-to',     settings.skRetTo);
  setVal('sk-ret-time',   settings.skRetTime);
  setVal('sk-seat',       settings.skSeat);
  setVal('sk-passengers', settings.skPassengers);
  setVal('sk-memo',       settings.skMemo);

  setVal('kt-from',       settings.ktFrom);
  setVal('kt-to',         settings.ktTo);
  setVal('kt-time',       settings.ktTime);
  setVal('kt-passengers', settings.ktPassengers);
  setVal('kt-type',       settings.ktType);
  setVal('kt-memo',       settings.ktMemo);

  setVal('common-memo',   settings.commonMemo);
  setVal('reserve-memo',  settings.reserveMemo);
  setVal('notify-memo',   settings.notifyMemo);
  setVal('url-shinkansen', settings.urlShinkansen);
  setVal('url-kintetsu',   settings.urlKintetsu);
}

// 値設定ヘルパー
function setVal(id, value) {
  const el = document.getElementById(id);
  if (el) el.value = value || '';
}

// ----------------------------------------
// 設定フォームから値を読み取る
// ----------------------------------------
function collectSettingsFromForm() {
  return {
    skOutFrom:    getVal('sk-out-from'),
    skOutTo:      getVal('sk-out-to'),
    skOutTime:    getVal('sk-out-time'),
    skRetFrom:    getVal('sk-ret-from'),
    skRetTo:      getVal('sk-ret-to'),
    skRetTime:    getVal('sk-ret-time'),
    skSeat:       getVal('sk-seat'),
    skPassengers: getVal('sk-passengers'),
    skMemo:       getVal('sk-memo'),

    ktFrom:       getVal('kt-from'),
    ktTo:         getVal('kt-to'),
    ktTime:       getVal('kt-time'),
    ktPassengers: getVal('kt-passengers'),
    ktType:       getVal('kt-type'),
    ktMemo:       getVal('kt-memo'),

    commonMemo:   getVal('common-memo'),
    reserveMemo:  getVal('reserve-memo'),
    notifyMemo:   getVal('notify-memo'),
    urlShinkansen: getVal('url-shinkansen'),
    urlKintetsu:   getVal('url-kintetsu'),
  };
}

// 値取得ヘルパー
function getVal(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

// ----------------------------------------
// トースト通知を表示する
// ----------------------------------------
function showToast(message, duration = 2500) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), duration);
}

// ----------------------------------------
// タブ切り替え
// ----------------------------------------
function initTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;

      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      document.getElementById('tab-' + target).classList.add('active');
    });
  });
}

// ----------------------------------------
// メイン初期化処理
// ----------------------------------------
function init() {
  // URLパラメータの処理（将来拡張用）
  handleUrlParams();

  // 次の木曜日を計算
  const targetDate = getNextThursday();
  const targetDateKey = dateToKey(targetDate);

  // 設定・購入状態の読み込み
  let settings = loadSettings();
  let purchased = loadPurchaseState(targetDateKey);

  // 初期表示
  updateHomeView(settings, purchased, targetDate, targetDateKey);
  populateSettingsForm(settings);

  // タブ切り替え初期化
  initTabs();

  // ----------------------------------------
  // ボタンイベント
  // ----------------------------------------

  // 購入済みにするボタン
  document.getElementById('btnMarkPurchased').addEventListener('click', () => {
    purchased = true;
    savePurchaseState(targetDateKey, true);
    updateHomeView(settings, purchased, targetDate, targetDateKey);
    showToast('購入済みとして記録しました ✓');
  });

  // 未購入に戻すボタン
  document.getElementById('btnMarkUnpurchased').addEventListener('click', () => {
    purchased = false;
    savePurchaseState(targetDateKey, false);
    updateHomeView(settings, purchased, targetDate, targetDateKey);
    showToast('未購入に戻しました');
  });

  // 設定を保存するボタン
  document.getElementById('btnSaveSettings').addEventListener('click', () => {
    settings = collectSettingsFromForm();
    saveSettings(settings);
    updateHomeView(settings, purchased, targetDate, targetDateKey);
    showToast('設定を保存しました');
  });

  // 初期値に戻すボタン
  document.getElementById('btnResetSettings').addEventListener('click', () => {
    if (confirm('入力内容をすべて初期値に戻しますか？')) {
      settings = Object.assign({}, DEFAULT_SETTINGS);
      saveSettings(settings);
      populateSettingsForm(settings);
      updateHomeView(settings, purchased, targetDate, targetDateKey);
      showToast('初期値に戻しました');
    }
  });
}

// ページ読み込み完了後に初期化
document.addEventListener('DOMContentLoaded', init);
