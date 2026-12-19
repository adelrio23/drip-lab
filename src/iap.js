// ---------------------------------------------------------------------------
// Drip Lab — StoreKit 2 Native IAP Bridge + Economy State & Web Preview Fallback
// ---------------------------------------------------------------------------

export const BUNDLE_ID = 'com.riverdevelopment.driplab';

export const IAP_CATALOG = [
  {
    id: BUNDLE_ID + '.starter_pack',
    name: 'Starter Pack',
    subtitle: '600 Coins + 5 Hints + 3 Flasks + 2 Surges',
    type: 'non_consumable',
    badge: 'BEST VALUE',
    fallbackPrice: '$2.99',
    grant: { coins: 600, hints: 5, extraVials: 3, surges: 2, starterPack: true },
  },
  {
    id: BUNDLE_ID + '.remove_ads',
    name: 'Remove Ads',
    subtitle: 'No interstitial ads forever (opt-in rewards stay)',
    type: 'non_consumable',
    badge: 'NO ADS',
    fallbackPrice: '$3.99',
    grant: { adsRemoved: true },
  },
  {
    id: BUNDLE_ID + '.coins_small',
    name: 'Coin Pouch',
    subtitle: '250 Gold Coins',
    type: 'consumable',
    badge: null,
    fallbackPrice: '$0.99',
    grant: { coins: 250 },
  },
  {
    id: BUNDLE_ID + '.coins_medium',
    name: 'Coin Chest',
    subtitle: '900 Gold Coins + 2 Hints + 1 Surge',
    type: 'consumable',
    badge: 'POPULAR',
    fallbackPrice: '$2.99',
    grant: { coins: 900, hints: 2, surges: 1 },
  },
  {
    id: BUNDLE_ID + '.coins_large',
    name: 'Alchemist Vault',
    subtitle: '2,500 Coins + 6 Hints + 4 Flasks + 3 Surges',
    type: 'consumable',
    badge: '+40% BONUS',
    fallbackPrice: '$6.99',
    grant: { coins: 2500, hints: 6, extraVials: 4, surges: 3 },
  },
];

export const ECONOMY_COSTS = {
  hintCoins: 60,
  extraVialCoins: 100,
  surgeCoins: 90,
  reviveCoins: 80,
};

const STORAGE_KEY = 'driplab_economy_v1';

const DEFAULT_STATE = {
  coins: 150,
  hints: 2,
  extraVials: 1,
  surges: 1,
  adsRemoved: false,
  starterPackPurchased: false,
  purchasedNonConsumables: [],
  dailyFreeCoinsDate: '',
  dailyFreeCoinsCount: 0,
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_STATE,
      ...parsed,
      purchasedNonConsumables: Array.isArray(parsed.purchasedNonConsumables)
        ? parsed.purchasedNonConsumables
        : [],
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

let state = loadState();
const listeners = new Set();
const localizedPrices = new Map();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
  listeners.forEach((fn) => fn(getEconomyState()));
}

function nativeStoreKit() {
  try {
    const c = window?.Capacitor;
    if (c && c.isNativePlatform && c.isNativePlatform() && c.Plugins && c.Plugins.StoreKit) {
      return c.Plugins.StoreKit;
    }
  } catch {}
  return null;
}

export function getEconomyState() {
  return {
    ...state,
    purchasedNonConsumables: [...state.purchasedNonConsumables],
  };
}

export function subscribeEconomy(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isOwned(productId) {
  if (productId === BUNDLE_ID + '.remove_ads' && state.adsRemoved) return true;
  if (productId === BUNDLE_ID + '.starter_pack' && state.starterPackPurchased) return true;
  return state.purchasedNonConsumables.includes(productId);
}

export function getDisplayPrice(productId) {
  const item = IAP_CATALOG.find((p) => p.id === productId);
  return localizedPrices.get(productId) || (item ? item.fallbackPrice : '');
}

export function addCoins(n) {
  if (!n || n <= 0) return;
  state.coins += n;
  saveState();
}

export function spendCoins(n) {
  if (state.coins < n) return false;
  state.coins -= n;
  saveState();
  return true;
}

export function canClaimFreeShopCoins(todayKey) {
  if (state.dailyFreeCoinsDate !== todayKey) return true;
  return state.dailyFreeCoinsCount < 5;
}

export function claimFreeShopCoins(todayKey, amount = 60) {
  if (state.dailyFreeCoinsDate !== todayKey) {
    state.dailyFreeCoinsDate = todayKey;
    state.dailyFreeCoinsCount = 0;
  }
  if (state.dailyFreeCoinsCount >= 5) return false;
  state.dailyFreeCoinsCount += 1;
  state.coins += amount;
  saveState();
  return true;
}

export function consumeHint() {
  if (state.hints > 0) {
    state.hints -= 1;
    saveState();
    return { ok: true, usedStock: true };
  }
  if (state.coins >= ECONOMY_COSTS.hintCoins) {
    state.coins -= ECONOMY_COSTS.hintCoins;
    saveState();
    return { ok: true, usedStock: false, spent: ECONOMY_COSTS.hintCoins };
  }
  return { ok: false };
}

export function consumeExtraVial() {
  if (state.extraVials > 0) {
    state.extraVials -= 1;
    saveState();
    return { ok: true, usedStock: true };
  }
  if (state.coins >= ECONOMY_COSTS.extraVialCoins) {
    state.coins -= ECONOMY_COSTS.extraVialCoins;
    saveState();
    return { ok: true, usedStock: false, spent: ECONOMY_COSTS.extraVialCoins };
  }
  return { ok: false };
}

export function consumeSurge() {
  if (state.surges > 0) {
    state.surges -= 1;
    saveState();
    return { ok: true, usedStock: true };
  }
  if (state.coins >= ECONOMY_COSTS.surgeCoins) {
    state.coins -= ECONOMY_COSTS.surgeCoins;
    saveState();
    return { ok: true, usedStock: false, spent: ECONOMY_COSTS.surgeCoins };
  }
  return { ok: false };
}

function applyGrant(productId, isRestore = false) {
  const item = IAP_CATALOG.find((p) => p.id === productId);
  if (!item) return;

  if (item.type === 'non_consumable') {
    const already = isOwned(productId);
    if (!state.purchasedNonConsumables.includes(productId)) {
      state.purchasedNonConsumables.push(productId);
    }
    if (item.grant.adsRemoved) state.adsRemoved = true;
    if (item.grant.starterPack) state.starterPackPurchased = true;
    if (!already && !isRestore) {
      if (item.grant.coins) state.coins += item.grant.coins;
      if (item.grant.hints) state.hints += item.grant.hints;
      if (item.grant.extraVials) state.extraVials += item.grant.extraVials;
      if (item.grant.surges) state.surges += item.grant.surges;
    }
  } else if (!isRestore) {
    if (item.grant.coins) state.coins += item.grant.coins;
    if (item.grant.hints) state.hints += item.grant.hints;
    if (item.grant.extraVials) state.extraVials += item.grant.extraVials;
    if (item.grant.surges) state.surges += item.grant.surges;
  }
  saveState();
}

export const IAP = {
  async init(onAdsRemovedChange) {
    const SK = nativeStoreKit();
    if (onAdsRemovedChange) onAdsRemovedChange(state.adsRemoved);
    if (!SK) return;
    try {
      const ids = IAP_CATALOG.map((p) => p.id);
      const res = await SK.getProducts({ productIds: ids });
      if (res && Array.isArray(res.products)) {
        for (const p of res.products) {
          if (p.id && p.displayPrice) localizedPrices.set(p.id, p.displayPrice);
        }
      }
    } catch {}
    try {
      const ent = await SK.getEntitlements();
      if (ent && Array.isArray(ent.productIds)) {
        for (const pid of ent.productIds) applyGrant(pid, true);
        if (onAdsRemovedChange) onAdsRemovedChange(state.adsRemoved);
      }
    } catch {}
    try {
      SK.addListener && SK.addListener('transactionUpdate', (data) => {
        if (data && data.productId) {
          applyGrant(data.productId, false);
          if (onAdsRemovedChange) onAdsRemovedChange(state.adsRemoved);
        }
      });
    } catch {}
  },

  async purchase(productId, onAdsRemovedChange) {
    const item = IAP_CATALOG.find((p) => p.id === productId);
    if (!item) return { status: 'error', message: 'Unknown product' };
    if (item.type === 'non_consumable' && isOwned(productId)) {
      return { status: 'already_owned' };
    }

    const SK = nativeStoreKit();
    if (SK) {
      try {
        const res = await SK.purchase({ productId });
        if (res && res.status === 'purchased') {
          applyGrant(productId, false);
          if (onAdsRemovedChange) onAdsRemovedChange(state.adsRemoved);
          return { status: 'purchased', item };
        }
        return { status: res?.status || 'cancelled' };
      } catch (err) {
        return { status: 'error', message: err?.message || 'Purchase failed' };
      }
    }

    applyGrant(productId, false);
    if (onAdsRemovedChange) onAdsRemovedChange(state.adsRemoved);
    return { status: 'purchased', item, preview: true };
  },

  async restorePurchases(onAdsRemovedChange) {
    const SK = nativeStoreKit();
    if (SK) {
      try {
        const res = await SK.restorePurchases();
        const ids = Array.isArray(res?.productIds) ? res.productIds : [];
        for (const pid of ids) applyGrant(pid, true);
        if (onAdsRemovedChange) onAdsRemovedChange(state.adsRemoved);
        return { ok: true, restored: ids.length };
      } catch (err) {
        return { ok: false, message: err?.message || 'Restore failed' };
      }
    }
    return { ok: true, restored: state.purchasedNonConsumables.length, preview: true };
  },
};
