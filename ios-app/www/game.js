// ---------------------------------------------------------------------------
// Drip Lab — Luminous Alchemy Liquid-Sort + Catalyst Vials Controller & Canvas
// ---------------------------------------------------------------------------

import {
  ELIXIRS,
  TOTAL_CAMPAIGN_LEVELS,
  VIAL_CAPACITY,
  applyPour,
  canPour,
  cloneVials,
  getCampaignLevel,
  getDailyKey,
  getDailyLevel,
  getHintMove,
  hasAnyLegalMove,
  isSolved,
  isVialComplete,
  topColor,
} from './puzzle.js';
import { AudioFX } from './audio.js';
import { Ads } from './ads.js';
import {
  BUNDLE_ID,
  ECONOMY_COSTS,
  IAP,
  IAP_CATALOG,
  addCoins,
  canClaimFreeShopCoins,
  claimFreeShopCoins,
  consumeExtraVial,
  consumeHint,
  consumeSurge,
  getDisplayPrice,
  getEconomyState,
  isOwned,
  spendCoins,
  subscribeEconomy,
} from './iap.js';

const PROGRESS_KEY = 'driplab_progress_v1';
const GLYPHS_KEY = 'driplab_glyphs_v1';

function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { unlockedLevel: 1, streak: 0, purifiedVials: 0, dailyClearedKey: '' };
    return { unlockedLevel: 1, streak: 0, purifiedVials: 0, dailyClearedKey: '', ...JSON.parse(raw) };
  } catch {
    return { unlockedLevel: 1, streak: 0, purifiedVials: 0, dailyClearedKey: '' };
  }
}

let progress = loadProgress();
let showGlyphs = true;
try {
  const g = localStorage.getItem(GLYPHS_KEY);
  if (g !== null) showGlyphs = g === '1';
} catch {}

function saveProgress() {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch {}
}

// ---------------------------------------------------------------------------
// DOM Refs
// ---------------------------------------------------------------------------
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const homeScreen = document.getElementById('home-screen');
const gameScreen = document.getElementById('game-screen');
const toastEl = document.getElementById('toast');

const playBtn = document.getElementById('play-btn');
const playBtnLabel = document.getElementById('play-btn-label');
const dailyBtn = document.getElementById('daily-btn');
const dailyStatusSub = document.getElementById('daily-status-sub');
const levelsBtn = document.getElementById('levels-btn');

const homeLevelVal = document.getElementById('home-level-val');
const homeStreakVal = document.getElementById('home-streak-val');
const homePurifiedVal = document.getElementById('home-purified-val');

const hudLevelBadge = document.getElementById('hud-level-badge');
const hudLevelName = document.getElementById('hud-level-name');
const tipBanner = document.getElementById('tip-banner');
const tipBannerText = document.getElementById('tip-banner-text');

const btnUndo = document.getElementById('btn-undo');
const btnHint = document.getElementById('btn-hint');
const btnExtraVial = document.getElementById('btn-extra-vial');
const btnSurge = document.getElementById('btn-surge');
const badgeHint = document.getElementById('badge-hint');
const badgeExtraVial = document.getElementById('badge-extra-vial');
const badgeSurge = document.getElementById('badge-surge');

const winModal = document.getElementById('win-modal');
const winTitle = document.getElementById('win-title');
const winSub = document.getElementById('win-sub');
const winFlawlessRow = document.getElementById('win-flawless-row');
const winStreakRow = document.getElementById('win-streak-row');
const winCoinsTotal = document.getElementById('win-coins-total');
const winDoubleBtn = document.getElementById('win-double-btn');
const winDoubleLabel = document.getElementById('win-double-label');
const winNextBtn = document.getElementById('win-next-btn');

const reviveModal = document.getElementById('revive-modal');
const reviveAdBtn = document.getElementById('revive-ad-btn');
const reviveCoinsBtn = document.getElementById('revive-coins-btn');
const reviveRestartBtn = document.getElementById('revive-restart-btn');

const shopModal = document.getElementById('shop-modal');
const shopList = document.getElementById('shop-list');
const shopCoinsVal = document.getElementById('shop-coins-val');
const shopHintsVal = document.getElementById('shop-hints-val');
const shopFlasksVal = document.getElementById('shop-flasks-val');
const shopSurgesVal = document.getElementById('shop-surges-val');

const levelsModal = document.getElementById('levels-modal');
const levelsGrid = document.getElementById('levels-grid');

const settingsModal = document.getElementById('settings-modal');
const toggleSoundBtn = document.getElementById('toggle-sound-btn');
const toggleHapticsBtn = document.getElementById('toggle-haptics-btn');
const toggleGlyphsBtn = document.getElementById('toggle-glyphs-btn');

const helpModal = document.getElementById('help-modal');

// ---------------------------------------------------------------------------
// Game & Animation State
// ---------------------------------------------------------------------------
let screenMode = 'home'; // 'home' | 'play'
let currentLevel = null;
let vials = [];
let undoStack = [];
let selectedIdx = -1;
let moveCount = 0;
let usedUndoThisLevel = false;
let revivedThisLevel = false;
let extraVialsAdded = 0;
let hintPair = null; // [from, to]
let hintTimer = 0;
let winPayout = 0;
let winDoubled = false;
let guidedActive = false;
let guidedMove = null;

// Canvas layout & animations
let vw = 440;
let vh = 956;
let dpr = 2;
let vialRects = []; // [{ x, y, w, h, cx, cy, row }]
let shelfRows = []; // [{ y, x1, x2 }]

let pourAnim = null;
// { fromIdx, toIdx, color, amount, progress, dur, srcStartLayers, dstStartLayers, result }
const particles = [];
const catalystArcs = []; // { x1, y1, x2, y2, life, maxLife, color }
const flyingCorks = [];  // { x, y, vx, vy, rot, vrot, life, maxLife }
const vialShakes = new Map(); // idx -> { t, dur }
const vialCompleteGlow = new Map(); // idx -> { t, dur }
const ambientMotes = [];

for (let i = 0; i < 42; i++) {
  ambientMotes.push({
    x: Math.random(),
    y: Math.random(),
    r: 1.2 + Math.random() * 2.6,
    vy: 0.008 + Math.random() * 0.018,
    phase: Math.random() * Math.PI * 2,
    hue: i % 3 === 0 ? '#7CF6FF' : i % 3 === 1 ? '#FFE07D' : '#C89BFF',
  });
}

// Home hero decorative vials
const HOME_VIALS = [
  { layers: [0, 0, 0, 0], catalystActive: false, sealed: false, phase: 0 },
  { layers: [2, 2, 1], catalystActive: true, sealed: false, phase: 1.4 },
  { layers: [3, 3, 3, 3], catalystActive: false, sealed: false, phase: 2.7 },
  { layers: [4, 1, 0, 2], catalystActive: false, sealed: true, phase: 3.9 },
];

let toastTimeout = null;
function showToast(msg, ms = 2100) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// ---------------------------------------------------------------------------
// HUD & Economy Sync
// ---------------------------------------------------------------------------
function updateEconomyHUD(eco = getEconomyState()) {
  document.querySelectorAll('.coin-count').forEach((el) => {
    el.textContent = String(eco.coins);
  });
  shopCoinsVal.textContent = String(eco.coins);
  shopHintsVal.textContent = String(eco.hints);
  shopFlasksVal.textContent = String(eco.extraVials);
  shopSurgesVal.textContent = String(eco.surges);

  badgeHint.textContent = eco.hints > 0 ? String(eco.hints) : String(ECONOMY_COSTS.hintCoins);
  badgeExtraVial.textContent = eco.extraVials > 0 ? String(eco.extraVials) : String(ECONOMY_COSTS.extraVialCoins);
  badgeSurge.textContent = eco.surges > 0 ? String(eco.surges) : String(ECONOMY_COSTS.surgeCoins);

  if (shopModal.classList.contains('open')) renderShop();
}

function updateHomeHUD() {
  const eco = getEconomyState();
  updateEconomyHUD(eco);
  homeLevelVal.textContent = String(progress.unlockedLevel);
  homeStreakVal.textContent = String(progress.streak);
  homePurifiedVal.textContent = String(progress.purifiedVials);
  playBtnLabel.textContent = 'PLAY LEVEL ' + progress.unlockedLevel;

  const today = getDailyKey();
  if (progress.dailyClearedKey === today) {
    dailyStatusSub.textContent = 'Completed Today · Replay';
  } else {
    dailyStatusSub.textContent = '+50 Coins · Ready';
  }
}

function updateTipBanner() {
  if (!currentLevel) return;
  if (guidedActive && guidedMove) {
    if (selectedIdx === -1) {
      tipBannerText.textContent = 'Tap the glowing vial to lift it';
    } else if (selectedIdx === guidedMove[0]) {
      tipBannerText.textContent = 'Now tap the highlighted flask to pour';
    } else {
      tipBannerText.textContent = 'Tap a matching color or empty flask';
    }
    return;
  }
  const hasCat = vials.some((v) => v.catalystActive);
  if (hasCat) {
    tipBannerText.textContent = 'Pour matching elixir into the Catalyst Ring to uncork!';
  } else {
    tipBannerText.textContent = currentLevel.subtitle || 'Sort every elixir into a single pure flask';
  }
}

// ---------------------------------------------------------------------------
// Level Loading & Layout Calculation
// ---------------------------------------------------------------------------
function startCampaignLevel(levelNum) {
  const lvl = getCampaignLevel(levelNum);
  loadLevelObject(lvl);
}

function startDailyChallenge() {
  const lvl = getDailyLevel(0);
  loadLevelObject(lvl);
}

function loadLevelObject(lvl) {
  currentLevel = lvl;
  vials = cloneVials(lvl.vials);
  undoStack = [];
  selectedIdx = -1;
  moveCount = 0;
  usedUndoThisLevel = false;
  revivedThisLevel = false;
  extraVialsAdded = 0;
  hintPair = null;
  hintTimer = 0;
  pourAnim = null;
  vialShakes.clear();
  vialCompleteGlow.clear();

  // Interactive Level 1 Guided Onboarding on cold start / Level 1
  if (!lvl.isDaily && lvl.levelNum === 1) {
    guidedActive = true;
    guidedMove = getHintMove(vials) || [0, 3];
  } else {
    guidedActive = false;
    guidedMove = null;
  }

  hudLevelBadge.textContent = lvl.isDaily ? 'DAILY' : 'LEVEL ' + lvl.levelNum;
  hudLevelName.textContent = lvl.isDaily ? 'Alchemy Brew' : lvl.title;
  updateTipBanner();

  screenMode = 'play';
  homeScreen.classList.remove('active');
  gameScreen.classList.add('active');
  closeAllModals();
  computeVialLayout();
}

function computeVialLayout() {
  const count = vials.length;
  if (!count) return;

  const isWide = vw >= 760;
  const topReserved = isWide ? 180 : 158;
  const bottomReserved = isWide ? 156 : 138;
  const availH = Math.max(260, vh - topReserved - bottomReserved);
  const availW = Math.min(vw - (isWide ? 96 : 36), isWide ? 820 : 500);

  let rowCounts;
  if (count <= 5) {
    rowCounts = [count];
  } else {
    const topRow = Math.ceil(count / 2);
    rowCounts = [topRow, count - topRow];
  }

  const numRows = rowCounts.length;
  const maxPerRow = Math.max(...rowCounts);

  const gapX = isWide ? 34 : Math.max(14, Math.min(24, availW * 0.045));
  const rawW = (availW - gapX * (maxPerRow - 1)) / maxPerRow;
  const vialW = Math.max(46, Math.min(isWide ? 98 : 74, rawW));
  const rowGap = numRows > 1 ? (isWide ? 56 : 44) : 0;
  const maxVialH = (availH - rowGap) / numRows;
  const vialH = Math.min(maxVialH, vialW * 2.95);
  const finalW = Math.min(vialW, vialH / 2.65);

  const totalH = numRows * vialH + rowGap;
  const startY = topReserved + (availH - totalH) * 0.52;

  vialRects = [];
  shelfRows = [];
  let idx = 0;
  for (let r = 0; r < numRows; r++) {
    const n = rowCounts[r];
    const rowW = n * finalW + (n - 1) * gapX;
    const startX = (vw - rowW) / 2;
    const y = startY + r * (vialH + rowGap);
    shelfRows.push({
      y: y + vialH + 10,
      x1: Math.max(18, startX - 26),
      x2: Math.min(vw - 18, startX + rowW + 26),
    });
    for (let c = 0; c < n; c++) {
      const x = startX + c * (finalW + gapX);
      vialRects.push({
        idx,
        x,
        y,
        w: finalW,
        h: vialH,
        cx: x + finalW / 2,
        cy: y + vialH / 2,
        row: r,
      });
      idx++;
    }
  }
}

// ---------------------------------------------------------------------------
// Particles & FX Helpers
// ---------------------------------------------------------------------------
function spawnBurst(x, y, color, count = 18, speed = 170) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const sp = speed * (0.45 + Math.random() * 0.85);
    particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 45,
      r: 2.2 + Math.random() * 3.8,
      color,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.45,
      gravity: 260,
    });
  }
}

function triggerShake(idx) {
  vialShakes.set(idx, { t: 0, dur: 0.32 });
}

// ---------------------------------------------------------------------------
// Gameplay Interactions
// ---------------------------------------------------------------------------
function handleVialTap(idx) {
  if (pourAnim || screenMode !== 'play') return;
  const v = vials[idx];
  if (!v) return;

  if (v.sealed) {
    AudioFX.playError();
    triggerShake(idx);
    showToast('Sealed! Pour matching elixir into a Catalyst Ring to uncork.');
    return;
  }

  // Selecting a vial
  if (selectedIdx === -1) {
    if (v.layers.length === 0) {
      AudioFX.playError();
      triggerShake(idx);
      showToast('Pick a vial with elixir to pour first!');
      return;
    }
    if (isVialComplete(v)) {
      AudioFX.playError();
      triggerShake(idx);
      showToast('This vial is already purified and sealed!');
      return;
    }
    selectedIdx = idx;
    AudioFX.playSelect();
    updateTipBanner();
    return;
  }

  // Tapping same vial deselects
  if (selectedIdx === idx) {
    selectedIdx = -1;
    AudioFX.playDeselect();
    updateTipBanner();
    return;
  }

  // Attempt pour from selectedIdx -> idx
  if (!canPour(vials, selectedIdx, idx)) {
    AudioFX.playError();
    triggerShake(idx);
    triggerShake(selectedIdx);
    showToast('Match the top elixir color or pour into an empty flask!');
    selectedIdx = -1;
    updateTipBanner();
    return;
  }

  executePour(selectedIdx, idx);
}

function executePour(fromIdx, toIdx) {
  const snapshot = cloneVials(vials);
  const dstFillBefore = vials[toIdx].layers.length;
  const srcStartLayers = vials[fromIdx].layers.slice();
  const dstStartLayers = vials[toIdx].layers.slice();

  const res = applyPour(vials, fromIdx, toIdx);
  if (!res) return;

  undoStack.push(snapshot);
  selectedIdx = -1;
  hintPair = null;
  hintTimer = 0;
  moveCount++;

  if (guidedActive) {
    if (moveCount >= 2) {
      guidedActive = false;
      guidedMove = null;
    } else {
      guidedMove = getHintMove(vials);
    }
  }
  updateTipBanner();

  AudioFX.playPour(dstFillBefore, res.amount);

  pourAnim = {
    fromIdx,
    toIdx,
    color: res.color,
    amount: res.amount,
    progress: 0,
    dur: 0.46,
    srcStartLayers,
    dstStartLayers,
    result: res,
    fxFired: false,
  };
}

function finishPourAnimation(anim) {
  const res = anim.result;
  const dstRect = vialRects[anim.toIdx];

  if (res.catalystTriggered && dstRect) {
    AudioFX.playCatalyst();
    spawnBurst(dstRect.cx, dstRect.y + dstRect.h * 0.25, '#FFE07D', 26, 220);
    spawnBurst(dstRect.cx, dstRect.y + dstRect.h * 0.25, '#37E8FF', 20, 180);
    for (const uIdx of res.uncorkedIndices) {
      const uRect = vialRects[uIdx];
      if (uRect) {
        catalystArcs.push({
          x1: dstRect.cx,
          y1: dstRect.y + dstRect.h * 0.22,
          x2: uRect.cx,
          y2: uRect.y + uRect.h * 0.12,
          life: 0,
          maxLife: 0.65,
          color: '#7CF6FF',
        });
        flyingCorks.push({
          x: uRect.cx,
          y: uRect.y - 4,
          vx: (Math.random() - 0.5) * 140,
          vy: -280 - Math.random() * 80,
          rot: 0,
          vrot: (Math.random() > 0.5 ? 1 : -1) * 7,
          life: 0,
          maxLife: 0.85,
        });
        spawnBurst(uRect.cx, uRect.y + uRect.h * 0.2, '#FFE07D', 22, 190);
      }
    }
    showToast('Chain-Purify! Mystery flask uncorked!', 2200);
    updateTipBanner();
  }

  if (res.completedVial && dstRect) {
    AudioFX.playVialComplete();
    vialCompleteGlow.set(anim.toIdx, { t: 0, dur: 0.9 });
    const elx = ELIXIRS[res.color] || ELIXIRS[0];
    spawnBurst(dstRect.cx, dstRect.y + 8, elx.top, 22, 175);
    progress.purifiedVials += 1;
    saveProgress();
  }

  if (isSolved(vials)) {
    setTimeout(() => handleLevelWin(), 280);
    return;
  }

  // Check for deadlock -> trigger Pay-to-Ride Revive / Continue modal (1 per level)
  if (!hasAnyLegalMove(vials)) {
    if (!revivedThisLevel) {
      openModal(reviveModal);
    } else {
      showToast('No moves left — tap Undo or Restart!');
    }
  }
}

function handleLevelWin() {
  AudioFX.playWin();
  for (let i = 0; i < 4; i++) {
    spawnBurst(
      vw * (0.2 + i * 0.2),
      vh * (0.28 + (i % 2) * 0.12),
      ELIXIRS[i % ELIXIRS.length].top,
      20,
      240
    );
  }

  const base = currentLevel.isDaily ? 50 : 25;
  const flawless = !usedUndoThisLevel ? 10 : 0;
  progress.streak += 1;
  const streakBonus = progress.streak >= 2 ? 15 : 0;
  winPayout = base + flawless + streakBonus;
  winDoubled = false;

  addCoins(winPayout);

  if (currentLevel.isDaily) {
    progress.dailyClearedKey = currentLevel.dailyKey;
  } else if (currentLevel.levelNum >= progress.unlockedLevel && progress.unlockedLevel < TOTAL_CAMPAIGN_LEVELS) {
    progress.unlockedLevel = currentLevel.levelNum + 1;
  }
  saveProgress();

  winTitle.textContent = currentLevel.isDaily ? 'DAILY CLEARED!' : 'LEVEL ' + currentLevel.levelNum + ' CLEARED!';
  winSub.textContent = currentLevel.title + ' purified in ' + moveCount + ' pours';
  winFlawlessRow.style.display = flawless > 0 ? 'flex' : 'none';
  winStreakRow.style.display = streakBonus > 0 ? 'flex' : 'none';
  winCoinsTotal.textContent = String(winPayout);
  winDoubleBtn.disabled = false;
  winDoubleLabel.textContent = 'WATCH AD FOR 2X (+' + winPayout + ' COINS)';
  winNextBtn.textContent = currentLevel.isDaily
    ? 'BACK TO LAB'
    : currentLevel.levelNum < TOTAL_CAMPAIGN_LEVELS
      ? 'NEXT LEVEL ' + (currentLevel.levelNum + 1)
      : 'PLAY AGAIN';

  openModal(winModal);
  Ads.onLevelComplete().catch(() => {});
}

// ---------------------------------------------------------------------------
// Power-Ups (Undo, Hint, +Flask, Catalyst Surge) & Revive
// ---------------------------------------------------------------------------
function doUndo() {
  if (pourAnim || undoStack.length === 0) {
    AudioFX.playError();
    showToast('Nothing to undo yet');
    return;
  }
  vials = undoStack.pop();
  selectedIdx = -1;
  usedUndoThisLevel = true;
  hintPair = null;
  AudioFX.playDeselect();
  computeVialLayout();
  updateTipBanner();
}

async function doHint() {
  if (pourAnim) return;
  const move = getHintMove(vials);
  if (!move) {
    AudioFX.playError();
    showToast('No legal moves — try +Flask or Undo!');
    return;
  }
  const c = consumeHint();
  if (!c.ok) {
    const watched = await Ads.showRewarded('Free Alchemist Hint');
    if (!watched) {
      openShop();
      return;
    }
  }
  hintPair = move;
  hintTimer = 4.5;
  AudioFX.playCoin();
  showToast('Hint illuminated! Follow the golden arc.');
}

async function doExtraVial(fromRevive = false) {
  if (pourAnim) return;
  if (extraVialsAdded >= 2 && !fromRevive) {
    AudioFX.playError();
    showToast('Maximum extra crystal flasks already on shelf!');
    return;
  }
  if (!fromRevive) {
    const c = consumeExtraVial();
    if (!c.ok) {
      const watched = await Ads.showRewarded('Free Extra Crystal Flask');
      if (!watched) {
        openShop();
        return;
      }
    }
  }
  vials.push({
    layers: [],
    catalystGroup: 0,
    catalystActive: false,
    sealedGroup: 0,
    sealed: false,
    extra: true,
  });
  extraVialsAdded++;
  computeVialLayout();
  const lastR = vialRects[vialRects.length - 1];
  if (lastR) spawnBurst(lastR.cx, lastR.cy, '#7CFFC0', 22, 180);
  AudioFX.playVialComplete();
  showToast('Crystal Flask added to your lab shelf!');
}

async function doCatalystSurge() {
  if (pourAnim) return;
  const sealedIdx = vials.findIndex((v) => v.sealed);
  if (sealedIdx === -1) {
    // If no sealed flasks remain, offer a free Hint-style smart pour execution!
    const move = getHintMove(vials);
    if (!move) {
      AudioFX.playError();
      showToast('No sealed flasks or moves to surge right now!');
      return;
    }
    const c = consumeSurge();
    if (!c.ok) {
      const watched = await Ads.showRewarded('Free Catalyst Surge');
      if (!watched) {
        openShop();
        return;
      }
    }
    executePour(move[0], move[1]);
    showToast('Catalyst Surge accelerated your next pour!');
    return;
  }

  const c = consumeSurge();
  if (!c.ok) {
    const watched = await Ads.showRewarded('Free Catalyst Surge');
    if (!watched) {
      openShop();
      return;
    }
  }

  undoStack.push(cloneVials(vials));
  const grp = vials[sealedIdx].sealedGroup;
  vials[sealedIdx].sealed = false;
  // Also deactivate its catalyst if no other sealed flasks share that group
  if (!vials.some((v) => v.sealed && v.sealedGroup === grp)) {
    vials.forEach((v) => { if (v.catalystGroup === grp) v.catalystActive = false; });
  }
  const uRect = vialRects[sealedIdx];
  if (uRect) {
    flyingCorks.push({
      x: uRect.cx,
      y: uRect.y - 4,
      vx: (Math.random() - 0.5) * 140,
      vy: -300,
      rot: 0,
      vrot: 8,
      life: 0,
      maxLife: 0.85,
    });
    spawnBurst(uRect.cx, uRect.y + uRect.h * 0.2, '#FFE07D', 28, 220);
  }
  AudioFX.playCatalyst();
  showToast('Catalyst Surge uncorked a Mystery Flask!');
  updateTipBanner();
}

// ---------------------------------------------------------------------------
// Modals, Shop, Levels, Settings
// ---------------------------------------------------------------------------
function openModal(el) { toastEl.classList.remove('show'); el.classList.add('open'); }
function closeModal(el) { el.classList.remove('open'); }
function closeAllModals() {
  [winModal, reviveModal, shopModal, levelsModal, settingsModal, helpModal].forEach(closeModal);
}

function shopIconSvg(id) {
  if (id.endsWith('starter_pack')) {
    return '<svg viewBox="0 0 40 40"><rect x="6" y="14" width="28" height="20" rx="5" fill="url(#gChest)" stroke="url(#gGold)" stroke-width="2"/><path d="M6 21h28" stroke="url(#gGold)" stroke-width="2.5"/><circle cx="20" cy="21" r="4" fill="url(#gGold)"/><path d="M20 4l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7L20 4Z" fill="url(#gGold)"/></svg>';
  }
  if (id.endsWith('remove_ads')) {
    return '<svg viewBox="0 0 40 40"><path d="M20 4l13 5v10c0 8.5-5.6 14.8-13 17-7.4-2.2-13-8.5-13-17V9l13-5Z" fill="url(#gCyan)" stroke="#E2FFFF" stroke-width="2"/><path d="M13 20l5 5 10-10" fill="none" stroke="#062138" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  if (id.endsWith('coins_small')) {
    return '<svg viewBox="0 0 40 40"><circle cx="20" cy="21" r="13" fill="url(#gGold)" stroke="url(#gGoldRim)" stroke-width="2.2"/><path d="M20 13l2.6 5.4L28 21l-5.4 2.6L20 29l-2.6-5.4L12 21l5.4-2.6L20 13Z" fill="#FFF8D6"/></svg>';
  }
  if (id.endsWith('coins_medium')) {
    return '<svg viewBox="0 0 40 40"><circle cx="15" cy="23" r="10" fill="url(#gGold)" stroke="url(#gGoldRim)" stroke-width="2"/><circle cx="25" cy="18" r="11" fill="url(#gGold)" stroke="#FFF8D6" stroke-width="2"/><path d="M25 11l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2 2-4.5Z" fill="#FFFDF0"/></svg>';
  }
  return '<svg viewBox="0 0 40 40"><path d="M7 16l5-9h16l5 9v16a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V16Z" fill="url(#gViolet)" stroke="url(#gGold)" stroke-width="2.2"/><circle cx="20" cy="23" r="6.5" fill="url(#gGold)"/><path d="M20 18.5l1.6 3.3 3.3 1.2-3.3 1.2L20 27.5l-1.6-3.3-3.3-1.2 3.3-1.2L20 18.5Z" fill="#FFFDF0"/></svg>';
}

function renderShop() {
  shopList.innerHTML = '';

  // Free daily rewarded ad coins card
  const today = getDailyKey();
  const canFree = canClaimFreeShopCoins(today);
  const freeCard = document.createElement('div');
  freeCard.className = 'shop-item';
  freeCard.innerHTML =
    '<span class="shop-badge cyan">FREE BONUS</span>' +
    '<div class="shop-art"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="url(#gGold)" stroke="#FFF8D6" stroke-width="2"/><path d="M16 14v12l10-6-10-6Z" fill="#3B1A00"/></svg></div>' +
    '<div class="shop-meta"><div class="shop-name">Free +60 Coins</div><div class="shop-desc">Watch a short rewarded video</div></div>' +
    '<button class="shop-buy-btn ad-btn">' + (canFree ? 'WATCH' : 'LIMIT') + '</button>';
  const freeBtn = freeCard.querySelector('button');
  freeBtn.disabled = !canFree;
  freeBtn.addEventListener('click', async () => {
    const ok = await Ads.showRewarded('Free +60 Alchemist Coins');
    if (ok && claimFreeShopCoins(today, 60)) {
      AudioFX.playCoin();
      showToast('+60 Gold Coins added!');
      renderShop();
    }
  });
  shopList.appendChild(freeCard);

  for (const item of IAP_CATALOG) {
    const owned = item.type === 'non_consumable' && isOwned(item.id);
    const featured = item.badge === 'BEST VALUE' || item.badge === 'POPULAR';
    const card = document.createElement('div');
    card.className = 'shop-item' + (featured ? ' featured' : '');
    card.innerHTML =
      (item.badge ? '<span class="shop-badge' + (item.badge === 'NO ADS' ? ' cyan' : '') + '">' + item.badge + '</span>' : '') +
      '<div class="shop-art">' + shopIconSvg(item.id) + '</div>' +
      '<div class="shop-meta"><div class="shop-name">' + item.name + '</div><div class="shop-desc">' + item.subtitle + '</div></div>' +
      '<button class="shop-buy-btn' + (owned ? ' owned' : '') + '">' + (owned ? 'OWNED' : getDisplayPrice(item.id)) + '</button>';
    const btn = card.querySelector('button');
    if (!owned) {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const res = await IAP.purchase(item.id, (removed) => Ads.setAdsRemoved(removed));
        btn.disabled = false;
        if (res.status === 'purchased') {
          AudioFX.playWin();
          showToast(item.name + ' unlocked!');
          renderShop();
        } else if (res.status === 'error') {
          showToast(res.message || 'Purchase could not complete');
        }
      });
    }
    shopList.appendChild(card);
  }
}

function openShop() {
  AudioFX.playClick();
  renderShop();
  openModal(shopModal);
}

function renderLevelsGrid() {
  levelsGrid.innerHTML = '';
  for (let n = 1; n <= TOTAL_CAMPAIGN_LEVELS; n++) {
    const btn = document.createElement('button');
    const unlocked = n <= progress.unlockedLevel;
    const cleared = n < progress.unlockedLevel;
    btn.className = 'lvl-cell' + (n === progress.unlockedLevel ? ' current' : cleared ? ' cleared' : unlocked ? '' : ' locked');
    btn.textContent = String(n);
    btn.disabled = !unlocked;
    if (unlocked) {
      btn.addEventListener('click', () => {
        AudioFX.playClick();
        startCampaignLevel(n);
      });
    }
    levelsGrid.appendChild(btn);
  }
}

function syncSettingsUI() {
  const sOn = !AudioFX.isMuted();
  toggleSoundBtn.textContent = sOn ? 'ON' : 'OFF';
  toggleSoundBtn.classList.toggle('on', sOn);

  const hOn = AudioFX.isHapticsEnabled();
  toggleHapticsBtn.textContent = hOn ? 'ON' : 'OFF';
  toggleHapticsBtn.classList.toggle('on', hOn);

  toggleGlyphsBtn.textContent = showGlyphs ? 'ON' : 'OFF';
  toggleGlyphsBtn.classList.toggle('on', showGlyphs);
}

// ---------------------------------------------------------------------------
// Canvas Rendering — Rich Luminous Alchemy Observatory & 3D Glass Vials
// ---------------------------------------------------------------------------
function drawBackdrop(t) {
  // Deep luminous twilight obsidian-indigo radial spotlight
  const bg = ctx.createRadialGradient(vw * 0.5, vh * 0.34, 30, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.85);
  bg.addColorStop(0, '#1D2963');
  bg.addColorStop(0.45, '#0E1538');
  bg.addColorStop(1, '#060813');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, vw, vh);

  // Subtle warm candlelit gold + aether cyan side blooms
  const bloomL = ctx.createRadialGradient(vw * 0.12, vh * 0.22, 10, vw * 0.12, vh * 0.22, vw * 0.65);
  bloomL.addColorStop(0, 'rgba(23, 214, 245, 0.16)');
  bloomL.addColorStop(1, 'rgba(23, 214, 245, 0)');
  ctx.fillStyle = bloomL;
  ctx.fillRect(0, 0, vw, vh);

  const bloomR = ctx.createRadialGradient(vw * 0.88, vh * 0.78, 10, vw * 0.88, vh * 0.78, vw * 0.68);
  bloomR.addColorStop(0, 'rgba(255, 184, 34, 0.13)');
  bloomR.addColorStop(1, 'rgba(255, 184, 34, 0)');
  ctx.fillStyle = bloomR;
  ctx.fillRect(0, 0, vw, vh);

  // Subtle rotating arcane brass astrolabe rings in background
  ctx.save();
  ctx.translate(vw * 0.5, vh * 0.44);
  const rBase = Math.min(vw, vh) * 0.36;
  ctx.strokeStyle = 'rgba(130, 215, 255, 0.065)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, rBase, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(t * 0.06);
  ctx.strokeStyle = 'rgba(255, 214, 102, 0.055)';
  ctx.setLineDash([8, 14]);
  ctx.beginPath();
  ctx.arc(0, 0, rBase * 0.76, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Floating luminous alchemy dust motes
  for (const m of ambientMotes) {
    m.y -= m.vy * 0.016;
    if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
    const mx = m.x * vw + Math.sin(t * 0.9 + m.phase) * 14;
    const my = m.y * vh;
    const alpha = 0.25 + 0.35 * Math.sin(t * 1.8 + m.phase);
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, alpha);
    ctx.fillStyle = m.hue;
    ctx.beginPath();
    ctx.arc(mx, my, m.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawShelf(x1, x2, y) {
  const h = 14;
  ctx.save();
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#364685');
  grad.addColorStop(0.3, '#1C2552');
  grad.addColorStop(1, '#090D22');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x1, y, x2 - x1, h, 7);
  ctx.fill();

  // Brushed brass top trim
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1 + 10, y + 1);
  ctx.lineTo(x2 - 10, y + 1);
  ctx.stroke();
  ctx.restore();
}

function drawElixirGlyph(cx, cy, r, glyph) {
  if (!showGlyphs) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (glyph === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0);
    ctx.closePath(); ctx.stroke();
  } else if (glyph === 'flame') {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.9, 0, 0, r);
    ctx.quadraticCurveTo(-r * 0.9, 0, 0, -r);
    ctx.stroke();
  } else if (glyph === 'sun') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
  } else if (glyph === 'leaf') {
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.85, r * 0.45, -0.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (glyph === 'moon') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.75, 0.6, Math.PI * 2 - 0.6);
    ctx.stroke();
  } else if (glyph === 'bolt') {
    ctx.beginPath();
    ctx.moveTo(r * 0.25, -r); ctx.lineTo(-r * 0.45, 0.05); ctx.lineTo(r * 0.15, 0.05); ctx.lineTo(-r * 0.25, r);
    ctx.stroke();
  } else if (glyph === 'star') {
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(0, r);
    ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
    ctx.stroke();
  } else if (glyph === 'drop') {
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.65, r * 0.25);
    ctx.arc(0, r * 0.25, r * 0.65, 0, Math.PI);
    ctx.closePath(); ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVialPath(w, h) {
  const r = w * 0.46;
  const neckY = -h / 2 + h * 0.1;
  ctx.beginPath();
  ctx.moveTo(-w / 2, neckY);
  ctx.lineTo(-w / 2, h / 2 - r);
  ctx.arc(0, h / 2 - r, w / 2, Math.PI, 0, true);
  ctx.lineTo(w / 2, neckY);
  ctx.closePath();
}

function drawGlassVial(cx, cy, w, h, vial, opts = {}) {
  const {
    t = 0,
    lift = 0,
    tilt = 0,
    layersOverride = null,
    fillFractionOverride = null,
    isSelected = false,
    isHintFrom = false,
    isHintTo = false,
    shakeX = 0,
    completeFlash = 0,
  } = opts;

  const layers = layersOverride || vial.layers;
  const innerPad = Math.max(3, w * 0.075);
  const innerW = w - innerPad * 2;
  const topY = -h / 2 + h * 0.12;
  const botY = h / 2 - innerPad;
  const usableH = botY - topY - 4;
  const unitH = usableH / VIAL_CAPACITY;

  ctx.save();
  ctx.translate(cx + shakeX, cy - lift);
  ctx.rotate(tilt);

  // Reflected caustic glow under vial on shelf
  if (layers.length > 0 && !vial.sealed && lift < 30) {
    const baseElx = ELIXIRS[layers[0]] || ELIXIRS[0];
    ctx.save();
    ctx.globalAlpha = 0.36;
    const cg = ctx.createRadialGradient(0, h / 2 + 8, 2, 0, h / 2 + 8, w * 0.85);
    cg.addColorStop(0, baseElx.mid);
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(0, h / 2 + 8, w * 0.85, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Selection or Hint outer aura
  if (isSelected || isHintFrom || isHintTo || completeFlash > 0) {
    ctx.save();
    ctx.shadowColor = isHintFrom || isHintTo ? '#FFE07D' : completeFlash > 0 ? '#7CFFC0' : '#37E8FF';
    ctx.shadowBlur = 24;
    ctx.strokeStyle = isHintFrom || isHintTo ? 'rgba(255, 224, 125, 0.85)' : 'rgba(124, 246, 255, 0.78)';
    ctx.lineWidth = 3;
    drawVialPath(w + 6, h + 6);
    ctx.stroke();
    ctx.restore();
  }

  // Back glass body tint
  ctx.save();
  drawVialPath(w, h);
  const glassBack = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  glassBack.addColorStop(0, 'rgba(140, 210, 255, 0.22)');
  glassBack.addColorStop(0.5, 'rgba(24, 38, 86, 0.42)');
  glassBack.addColorStop(1, 'rgba(130, 200, 255, 0.24)');
  ctx.fillStyle = glassBack;
  ctx.fill();

  // Clip interior for luminous liquid layers
  ctx.clip();

  const totalUnits = fillFractionOverride !== null ? fillFractionOverride : layers.length;
  if (layers.length > 0 && totalUnits > 0.01) {
    if (vial.sealed) {
      // Frosted mystery elixir shroud
      const fh = Math.min(VIAL_CAPACITY, layers.length) * unitH;
      const fy = botY - fh;
      const mg = ctx.createLinearGradient(0, fy, 0, botY);
      mg.addColorStop(0, '#5B4C96');
      mg.addColorStop(0.5, '#332866');
      mg.addColorStop(1, '#1B143D');
      ctx.fillStyle = mg;
      ctx.fillRect(-w / 2, fy, w, fh + 6);

      // Subtle shimmering mystery question rune
      ctx.fillStyle = 'rgba(220, 205, 255, 0.75)';
      ctx.font = '700 ' + Math.round(w * 0.48) + 'px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, fy + fh * 0.52);
    } else {
      for (let i = 0; i < layers.length; i++) {
        const layerStart = i;
        const layerEnd = Math.min(i + 1, totalUnits);
        if (layerEnd <= layerStart) break;

        const elx = ELIXIRS[layers[i]] || ELIXIRS[0];
        const yBottom = botY - layerStart * unitH + 1;
        const yTop = botY - layerEnd * unitH;
        const lh = yBottom - yTop;

        const lg = ctx.createLinearGradient(-innerW / 2, yTop, innerW / 2, yBottom);
        lg.addColorStop(0, elx.top);
        lg.addColorStop(0.45, elx.mid);
        lg.addColorStop(1, elx.bot);
        ctx.fillStyle = lg;
        ctx.fillRect(-w / 2, yTop, w, lh + 1);

        // Rising luminous micro-bubbles
        const bPhase = (t * 0.9 + i * 1.7 + cx * 0.02) % 1;
        const bx = Math.sin(t * 2.2 + i * 2.1) * (innerW * 0.22);
        const by = yBottom - bPhase * lh * 0.85;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(1.5, w * 0.042), 0, Math.PI * 2);
        ctx.fill();

        // Alchemical glyph centered in band
        if (lh > unitH * 0.65) {
          drawElixirGlyph(0, yTop + lh * 0.52, Math.min(8.5, w * 0.14), elx.glyph);
        }

        // Top glowing meniscus ellipse on topmost visible layer
        if (i === layers.length - 1 || layerEnd >= totalUnits - 0.01) {
          const slosh = Math.sin(t * 4.5 + cx * 0.04) * (isSelected ? 2.4 : 1.1);
          ctx.fillStyle = elx.top;
          ctx.beginPath();
          ctx.ellipse(0, yTop + slosh * 0.35, innerW * 0.52, Math.max(3.5, w * 0.085), 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.beginPath();
          ctx.ellipse(-innerW * 0.12, yTop - 0.5 + slosh * 0.35, innerW * 0.24, Math.max(1.6, w * 0.036), 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Left vertical crisp borosilicate glass specular highlight
  const spec = ctx.createLinearGradient(-w / 2, 0, -w / 2 + w * 0.32, 0);
  spec.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
  spec.addColorStop(0.35, 'rgba(255, 255, 255, 0.42)');
  spec.addColorStop(0.7, 'rgba(255, 255, 255, 0.05)');
  spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = spec;
  ctx.fillRect(-w / 2 + 2, -h / 2, w * 0.34, h);

  ctx.restore();

  // Glass rim outline
  ctx.save();
  drawVialPath(w, h);
  ctx.strokeStyle = vial.sealed
    ? 'rgba(196, 174, 255, 0.65)'
    : isSelected
      ? '#9CF7FF'
      : 'rgba(186, 232, 255, 0.62)';
  ctx.lineWidth = Math.max(2, w * 0.042);
  ctx.stroke();

  // Flared glass lip collar at top
  const lipW = w * 1.16;
  const lipH = Math.max(7, h * 0.055);
  const lipY = -h / 2 + h * 0.075;
  const lipGrad = ctx.createLinearGradient(-lipW / 2, lipY, lipW / 2, lipY + lipH);
  lipGrad.addColorStop(0, '#E8FBFF');
  lipGrad.addColorStop(0.5, '#72C2F0');
  lipGrad.addColorStop(1, '#BCEEFF');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.roundRect(-lipW / 2, lipY, lipW, lipH, lipH / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  // Cork & Wax Seal for Sealed Mystery Flask OR Crystal Gold Cork for Completed Vial
  if (vial.sealed) {
    ctx.save();
    const cw = w * 0.62;
    const ch = Math.max(14, h * 0.105);
    const cyCork = -h / 2 + h * 0.01;
    const cg = ctx.createLinearGradient(-cw / 2, cyCork, cw / 2, cyCork + ch);
    cg.addColorStop(0, '#D49A5A');
    cg.addColorStop(1, '#754318');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.roundRect(-cw / 2, cyCork, cw, ch, 5);
    ctx.fill();
    ctx.strokeStyle = '#FFE0B5';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Glowing Crimson-Gold Wax Rune Seal on neck
    ctx.shadowColor = '#FF5C8A';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#FF3D6E';
    ctx.beginPath();
    ctx.arc(0, lipY + lipH * 0.7, Math.max(6.5, w * 0.14), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFE58A';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  } else if (isVialComplete(vial)) {
    ctx.save();
    const cw = w * 0.56;
    const ch = Math.max(12, h * 0.09);
    const cyCork = -h / 2 + h * 0.015;
    const cg = ctx.createLinearGradient(-cw / 2, cyCork, cw / 2, cyCork + ch);
    cg.addColorStop(0, '#FFF8C8');
    cg.addColorStop(0.5, '#FFC233');
    cg.addColorStop(1, '#A65604');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.roundRect(-cw / 2, cyCork, cw, ch, 6);
    ctx.fill();
    ctx.strokeStyle = '#FFFDF0';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // GLOWING CATALYST RING around active Catalyst Vials!
  if (vial.catalystActive) {
    const pulse = 1 + 0.06 * Math.sin(t * 4.2);
    const topC = topColor(vial);
    const ringElx = topC >= 0 ? ELIXIRS[topC] : ELIXIRS[0];
    ctx.save();
    ctx.translate(0, -h * 0.22);
    ctx.scale(pulse, pulse);

    // Back glowing halo
    ctx.shadowColor = ringElx.mid;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = '#FFF3B0';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.65, w * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Secondary cyan-gold arcane energy ring
    ctx.strokeStyle = ringElx.top;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.74, w * 0.25, Math.sin(t * 1.4) * 0.08, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting catalyst sparks
    for (let k = 0; k < 3; k++) {
      const a = t * 2.6 + (k * Math.PI * 2) / 3;
      const ox = Math.cos(a) * w * 0.7;
      const oy = Math.sin(a) * w * 0.22;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ox, oy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawGuidedPointer(x, y, t, label) {
  const bob = Math.sin(t * 6) * 6;
  ctx.save();
  ctx.translate(x, y - 24 + bob);

  // Pulsing ring around pointer
  ctx.fillStyle = 'rgba(10, 20, 48, 0.88)';
  ctx.strokeStyle = '#FFE07D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-48, -28, 96, 24, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFF5C2';
  ctx.font = '700 12px Fredoka, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, -16);

  // Downward golden chevron arrow
  ctx.fillStyle = '#FFE07D';
  ctx.beginPath();
  ctx.moveTo(-8, -2);
  ctx.lineTo(8, -2);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function renderHomeShowcase(t) {
  const isWide = vw >= 760;
  const centerY = vh * 0.45;
  const vialW = isWide ? 78 : Math.min(64, vw * 0.145);
  const vialH = vialW * 2.7;
  const gap = isWide ? 34 : 22;
  const totalW = HOME_VIALS.length * vialW + (HOME_VIALS.length - 1) * gap;
  const startX = (vw - totalW) / 2;

  drawShelf(startX - 28, startX + totalW + 28, centerY + vialH / 2 + 12);

  HOME_VIALS.forEach((hv, i) => {
    const cx = startX + i * (vialW + gap) + vialW / 2;
    const hover = Math.sin(t * 2.2 + hv.phase) * 4;
    drawGlassVial(cx, centerY, vialW, vialH, hv, { t, lift: hover });
  });
}

function renderBoard(t, dt) {
  // Draw laboratory shelves
  for (const s of shelfRows) {
    drawShelf(s.x1, s.x2, s.y);
  }

  // Subtle luminous tethers linking active Catalyst Ring vials to their Sealed Mystery Flasks
  for (let i = 0; i < vials.length; i++) {
    const v = vials[i];
    if (!v.catalystActive) continue;
    const rA = vialRects[i];
    if (!rA) continue;
    for (let j = 0; j < vials.length; j++) {
      if (vials[j].sealed && vials[j].sealedGroup === v.catalystGroup) {
        const rB = vialRects[j];
        if (!rB) continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(124, 246, 255, 0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.lineDashOffset = -t * 26;
        ctx.beginPath();
        ctx.moveTo(rA.cx, rA.y + rA.h * 0.28);
        ctx.quadraticCurveTo((rA.cx + rB.cx) / 2, Math.min(rA.y, rB.y) - 28, rB.cx, rB.y + rB.h * 0.14);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // Update pour animation
  let pouringFrom = -1;
  let pouringTo = -1;
  if (pourAnim) {
    pourAnim.progress += dt / pourAnim.dur;
    pouringFrom = pourAnim.fromIdx;
    pouringTo = pourAnim.toIdx;
    if (pourAnim.progress >= 1) {
      const done = pourAnim;
      pourAnim = null;
      finishPourAnimation(done);
    }
  }

  // Draw non-pouring vials first
  for (let i = 0; i < vials.length; i++) {
    if (i === pouringFrom) continue;
    const r = vialRects[i];
    if (!r) continue;

    let shakeX = 0;
    const sh = vialShakes.get(i);
    if (sh) {
      sh.t += dt;
      if (sh.t >= sh.dur) vialShakes.delete(i);
      else shakeX = Math.sin(sh.t * 48) * 7 * (1 - sh.t / sh.dur);
    }

    let cFlash = 0;
    const cg = vialCompleteGlow.get(i);
    if (cg) {
      cg.t += dt;
      if (cg.t >= cg.dur) vialCompleteGlow.delete(i);
      else cFlash = 1 - cg.t / cg.dur;
    }

    let layersOverride = null;
    let fillFrac = null;
    if (pourAnim && i === pouringTo) {
      const p = Math.max(0, Math.min(1, (pourAnim.progress - 0.25) / 0.55));
      layersOverride = pourAnim.dstStartLayers.concat(new Array(pourAnim.amount).fill(pourAnim.color));
      fillFrac = pourAnim.dstStartLayers.length + pourAnim.amount * p;
    }

    const isSel = selectedIdx === i;
    const isHFrom = (hintPair && hintPair[0] === i) || (guidedActive && guidedMove && selectedIdx === -1 && guidedMove[0] === i);
    const isHTo = (hintPair && hintPair[1] === i) || (guidedActive && guidedMove && selectedIdx === guidedMove[0] && guidedMove[1] === i);

    drawGlassVial(r.cx, r.cy, r.w, r.h, vials[i], {
      t,
      lift: isSel ? 22 : 0,
      layersOverride,
      fillFractionOverride: fillFrac,
      isSelected: isSel,
      isHintFrom: isHFrom,
      isHintTo: isHTo,
      shakeX,
      completeFlash: cFlash,
    });
  }

  // Draw actively pouring vial on top + curved luminous liquid ribbon!
  if (pourAnim) {
    const rFrom = vialRects[pourAnim.fromIdx];
    const rTo = vialRects[pourAnim.toIdx];
    if (rFrom && rTo) {
      const p = pourAnim.progress;
      const dir = rTo.cx >= rFrom.cx ? 1 : -1;
      const hoverX = rTo.cx - dir * (rTo.w * 0.72);
      const hoverY = rTo.y - rFrom.h * 0.28;

      let curX, curY, tilt;
      if (p < 0.25) {
        const k = p / 0.25;
        const e = 1 - Math.pow(1 - k, 3);
        curX = rFrom.cx + (hoverX - rFrom.cx) * e;
        curY = rFrom.cy + (hoverY - rFrom.cy) * e - Math.sin(k * Math.PI) * 26;
        tilt = dir * 0.96 * e;
      } else if (p < 0.8) {
        curX = hoverX;
        curY = hoverY;
        tilt = dir * 0.96;
      } else {
        const k = (p - 0.8) / 0.2;
        const e = k * k * (3 - 2 * k);
        curX = hoverX + (rFrom.cx - hoverX) * e;
        curY = hoverY + (rFrom.cy - hoverY) * e;
        tilt = dir * 0.96 * (1 - e);
      }

      // Draw luminous pouring liquid stream during middle phase
      if (p >= 0.25 && p <= 0.8) {
        const elx = ELIXIRS[pourAnim.color] || ELIXIRS[0];
        const mouthX = curX + dir * (rFrom.w * 0.42);
        const mouthY = curY - rFrom.h * 0.16;
        const targetFill = pourAnim.dstStartLayers.length + pourAnim.amount * ((p - 0.25) / 0.55);
        const targetY = rTo.y + rTo.h - 10 - (targetFill / VIAL_CAPACITY) * (rTo.h * 0.82);

        ctx.save();
        ctx.strokeStyle = elx.mid;
        ctx.shadowColor = elx.top;
        ctx.shadowBlur = 14;
        ctx.lineWidth = Math.max(6, rFrom.w * 0.13);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(mouthX, mouthY);
        ctx.quadraticCurveTo(rTo.cx, mouthY + 12, rTo.cx, targetY);
        ctx.stroke();

        ctx.strokeStyle = elx.top;
        ctx.lineWidth = Math.max(2.5, rFrom.w * 0.05);
        ctx.stroke();
        ctx.restore();

        if (Math.random() < 0.45) {
          particles.push({
            x: rTo.cx + (Math.random() - 0.5) * 8,
            y: targetY,
            vx: (Math.random() - 0.5) * 70,
            vy: -40 - Math.random() * 55,
            r: 2 + Math.random() * 2,
            color: elx.top,
            life: 0,
            maxLife: 0.28,
            gravity: 240,
          });
        }
      }

      const drainP = Math.max(0, Math.min(1, (p - 0.25) / 0.55));
      const curFill = pourAnim.srcStartLayers.length - pourAnim.amount * drainP;
      drawGlassVial(curX, curY, rFrom.w, rFrom.h, vials[pourAnim.fromIdx], {
        t,
        tilt,
        layersOverride: pourAnim.srcStartLayers,
        fillFractionOverride: curFill,
      });
    }
  }

  // Draw Hint golden arc when active
  if (hintPair && hintTimer > 0) {
    hintTimer -= dt;
    const rA = vialRects[hintPair[0]];
    const rB = vialRects[hintPair[1]];
    if (rA && rB) {
      ctx.save();
      ctx.strokeStyle = '#FFE07D';
      ctx.shadowColor = '#FFC233';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -t * 42;
      ctx.beginPath();
      ctx.moveTo(rA.cx, rA.y - 12);
      ctx.quadraticCurveTo((rA.cx + rB.cx) / 2, Math.min(rA.y, rB.y) - 62, rB.cx, rB.y - 12);
      ctx.stroke();
      ctx.restore();
    }
    if (hintTimer <= 0) hintPair = null;
  }

  // Guided Onboarding animated pointer on Level 1
  if (guidedActive && guidedMove && !pourAnim) {
    const targetIdx = selectedIdx === -1 ? guidedMove[0] : selectedIdx === guidedMove[0] ? guidedMove[1] : guidedMove[0];
    const gr = vialRects[targetIdx];
    if (gr) {
      drawGuidedPointer(gr.cx, gr.y, t, selectedIdx === guidedMove[0] ? 'TAP TO POUR' : 'TAP VIAL');
    }
  }

  // Catalyst Chain-Purify lightning arcs
  for (let i = catalystArcs.length - 1; i >= 0; i--) {
    const a = catalystArcs[i];
    a.life += dt;
    if (a.life >= a.maxLife) { catalystArcs.splice(i, 1); continue; }
    const alpha = 1 - a.life / a.maxLife;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#FFF5B8';
    ctx.shadowColor = '#37E8FF';
    ctx.shadowBlur = 22;
    ctx.lineWidth = 4.5 * alpha + 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x1, a.y1);
    const midX = (a.x1 + a.x2) / 2 + Math.sin(t * 40 + i) * 18;
    const midY = Math.min(a.y1, a.y2) - 48;
    ctx.quadraticCurveTo(midX, midY, a.x2, a.y2);
    ctx.stroke();
    ctx.restore();
  }

  // Flying uncorked stoppers
  for (let i = flyingCorks.length - 1; i >= 0; i--) {
    const c = flyingCorks[i];
    c.life += dt;
    if (c.life >= c.maxLife) { flyingCorks.splice(i, 1); continue; }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 680 * dt;
    c.rot += c.vrot * dt;
    ctx.save();
    ctx.globalAlpha = 1 - c.life / c.maxLife;
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = '#D49A5A';
    ctx.beginPath();
    ctx.roundRect(-12, -8, 24, 16, 4);
    ctx.fill();
    ctx.restore();
  }

  // Sparkle particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    const alpha = 1 - p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * alpha + 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Main Loop & Input
// ---------------------------------------------------------------------------
function resize() {
  vw = window.innerWidth;
  vh = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  canvas.style.width = vw + 'px';
  canvas.style.height = vh + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (screenMode === 'play') computeVialLayout();
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const t = now / 1000;

  drawBackdrop(t);
  if (screenMode === 'home') {
    renderHomeShowcase(t);
  } else {
    renderBoard(t, dt);
  }
  requestAnimationFrame(loop);
}

canvas.addEventListener('pointerdown', (ev) => {
  if (screenMode !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;

  for (let i = 0; i < vialRects.length; i++) {
    const r = vialRects[i];
    const padX = 12;
    const padY = 26;
    if (x >= r.x - padX && x <= r.x + r.w + padX && y >= r.y - padY && y <= r.y + r.h + 14) {
      handleVialTap(i);
      return;
    }
  }
  if (selectedIdx !== -1) {
    selectedIdx = -1;
    AudioFX.playDeselect();
    updateTipBanner();
  }
});

// ---------------------------------------------------------------------------
// Event Listeners
// ---------------------------------------------------------------------------
playBtn.addEventListener('click', () => { AudioFX.playClick(); startCampaignLevel(progress.unlockedLevel); });
dailyBtn.addEventListener('click', () => { AudioFX.playClick(); startDailyChallenge(); });
levelsBtn.addEventListener('click', () => { AudioFX.playClick(); renderLevelsGrid(); openModal(levelsModal); });

document.getElementById('home-coins-btn').addEventListener('click', openShop);
document.getElementById('home-shop-btn').addEventListener('click', openShop);
document.getElementById('game-coins-btn').addEventListener('click', openShop);
document.getElementById('shop-close-btn').addEventListener('click', () => { AudioFX.playClick(); closeModal(shopModal); });
document.getElementById('levels-close-btn').addEventListener('click', () => { AudioFX.playClick(); closeModal(levelsModal); });

document.getElementById('home-settings-btn').addEventListener('click', () => { AudioFX.playClick(); syncSettingsUI(); openModal(settingsModal); });
document.getElementById('settings-close-btn').addEventListener('click', () => { AudioFX.playClick(); closeModal(settingsModal); });

document.getElementById('help-btn').addEventListener('click', () => { AudioFX.playClick(); openModal(helpModal); });
document.getElementById('help-close-btn').addEventListener('click', () => { AudioFX.playClick(); closeModal(helpModal); });
document.getElementById('help-gotit-btn').addEventListener('click', () => { AudioFX.playClick(); closeModal(helpModal); });

document.getElementById('back-home-btn').addEventListener('click', () => {
  AudioFX.playClick();
  screenMode = 'home';
  gameScreen.classList.remove('active');
  homeScreen.classList.add('active');
  updateHomeHUD();
});

document.getElementById('restart-btn').addEventListener('click', () => {
  AudioFX.playClick();
  if (!currentLevel) return;
  if (currentLevel.isDaily) startDailyChallenge();
  else startCampaignLevel(currentLevel.levelNum);
});

btnUndo.addEventListener('click', doUndo);
btnHint.addEventListener('click', doHint);
btnExtraVial.addEventListener('click', () => doExtraVial(false));
btnSurge.addEventListener('click', doCatalystSurge);

winDoubleBtn.addEventListener('click', async () => {
  if (winDoubled) return;
  const ok = await Ads.showRewarded('Double Win Coins (+' + winPayout + ')');
  if (ok) {
    winDoubled = true;
    addCoins(winPayout);
    AudioFX.playCoin();
    winCoinsTotal.textContent = String(winPayout * 2);
    winDoubleBtn.disabled = true;
    winDoubleLabel.textContent = '2X BONUS COLLECTED!';
    showToast('+' + winPayout + ' Bonus Coins!');
  }
});

winNextBtn.addEventListener('click', () => {
  AudioFX.playClick();
  closeModal(winModal);
  if (currentLevel.isDaily) {
    screenMode = 'home';
    gameScreen.classList.remove('active');
    homeScreen.classList.add('active');
    updateHomeHUD();
  } else {
    const nextN = Math.min(TOTAL_CAMPAIGN_LEVELS, currentLevel.levelNum + 1);
    startCampaignLevel(nextN);
  }
});

// Pay-to-Ride Revive / Continue handlers
reviveAdBtn.addEventListener('click', async () => {
  const ok = await Ads.showRewarded('Emergency Crystal Flask');
  if (ok) {
    revivedThisLevel = true;
    closeModal(reviveModal);
    await doExtraVial(true);
  }
});

reviveCoinsBtn.addEventListener('click', async () => {
  if (spendCoins(ECONOMY_COSTS.reviveCoins)) {
    revivedThisLevel = true;
    closeModal(reviveModal);
    await doExtraVial(true);
  } else {
    closeModal(reviveModal);
    openShop();
    showToast('Need 80 coins — grab a pack or watch a free ad!');
  }
});

reviveRestartBtn.addEventListener('click', () => {
  AudioFX.playClick();
  closeModal(reviveModal);
  if (currentLevel.isDaily) startDailyChallenge();
  else startCampaignLevel(currentLevel.levelNum);
});

async function handleRestore() {
  AudioFX.playClick();
  const res = await IAP.restorePurchases((removed) => Ads.setAdsRemoved(removed));
  if (res.ok) {
    showToast(res.restored > 0 ? 'Purchases restored!' : 'No prior purchases found.');
    renderShop();
  } else {
    showToast(res.message || 'Restore failed');
  }
}
document.getElementById('restore-btn').addEventListener('click', handleRestore);
document.getElementById('settings-restore-btn').addEventListener('click', handleRestore);

toggleSoundBtn.addEventListener('click', () => {
  AudioFX.setMuted(!AudioFX.isMuted());
  syncSettingsUI();
  AudioFX.playClick();
});

toggleHapticsBtn.addEventListener('click', () => {
  AudioFX.setHapticsEnabled(!AudioFX.isHapticsEnabled());
  syncSettingsUI();
  AudioFX.playClick();
});

toggleGlyphsBtn.addEventListener('click', () => {
  showGlyphs = !showGlyphs;
  try { localStorage.setItem(GLYPHS_KEY, showGlyphs ? '1' : '0'); } catch {}
  syncSettingsUI();
  AudioFX.playClick();
});

// Close modal on backdrop tap
[shopModal, levelsModal, settingsModal, helpModal].forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target === m) closeModal(m);
  });
});

// ---------------------------------------------------------------------------
// Init & QA Read-Only Inspection Hook
// ---------------------------------------------------------------------------
window.addEventListener('resize', resize);
subscribeEconomy(updateEconomyHUD);
Ads.onBusyChange((b) => AudioFX.setAdMuted(b));

Ads.init().catch(() => {});
IAP.init((removed) => Ads.setAdsRemoved(removed)).catch(() => {});

updateHomeHUD();
resize();
requestAnimationFrame(loop);

window.__DRIP_LAB__ = {
  getState: () => ({
    screenMode,
    levelNum: currentLevel?.levelNum ?? 0,
    isDaily: Boolean(currentLevel?.isDaily),
    vials: cloneVials(vials),
    selectedIdx,
    moveCount,
    pouring: Boolean(pourAnim),
    guidedActive,
    progress: { ...progress },
    economy: getEconomyState(),
  }),
  getVialRects: () => vialRects.map((r) => ({ ...r })),
  getHint: () => getHintMove(vials),
  openRevivePreview: () => openModal(reviveModal),
};
