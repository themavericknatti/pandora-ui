/**
 * Pandora Books — Business Dashboard Interactions
 * Zero-dependency vanilla JS, safe to include in PHP templates.
 */

const STORAGE_KEY = "pb-color-scheme";
const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
const themeButtons = document.querySelectorAll("[data-theme-value]");

function applyTheme(value) {
  const next = value === "light" || value === "dark" ? value : "light dark";
  if (colorSchemeMeta) {
    colorSchemeMeta.content = next;
  }

  themeButtons.forEach((btn) => {
    const isMatch = btn.dataset.themeValue === value;
    btn.setAttribute("aria-pressed", String(isMatch));
  });
}

function initTheme() {
  let saved = "system";
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") {
      saved = stored;
    }
  } catch {
    // Ignore storage access errors
  }
  applyTheme(saved);

  themeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.themeValue || "system";
      try {
        if (value === "system") {
          localStorage.removeItem(STORAGE_KEY);
        } else {
          localStorage.setItem(STORAGE_KEY, value);
        }
      } catch {
        // Ignore storage access errors
      }
      applyTheme(value);
    });
  });

  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      applyTheme(event.newValue || "system");
    }
  });
}

function initBalancePrivacyToggle() {
  const btn = document.getElementById("toggle-balance-btn");
  const label = document.getElementById("toggle-balance-label");
  const balanceEl = document.getElementById("wallet-balance");
  const submetricsEl = document.getElementById("wallet-submetrics");

  if (!btn || !balanceEl || !submetricsEl) return;

  btn.addEventListener("click", () => {
    const isHidden = btn.getAttribute("aria-pressed") === "true";
    const nextHidden = !isHidden;

    btn.setAttribute("aria-pressed", String(nextHidden));
    btn.setAttribute("aria-label", nextHidden ? "Show business balance" : "Hide business balance");
    if (label) label.textContent = nextHidden ? "Show" : "Hide";

    balanceEl.textContent = nextHidden ? "••••••" : (balanceEl.dataset.raw || "$42,850.00");
    submetricsEl.textContent = nextHidden ? "AR •••• • AP ••••" : (submetricsEl.dataset.raw || "AR $8,420 • AP $3,150");
  });
}

function initCatalogFilter() {
  const filterBtns = document.querySelectorAll(".filter-pill[data-category]");
  const searchInput = document.getElementById("catalog-search");
  const searchForm = document.getElementById("home-search-form");
  const cards = document.querySelectorAll("#catalog-grid .item-card");

  let activeCategory = "all";
  let searchQuery = "";

  function updateCards() {
    const q = searchQuery.trim().toLowerCase();
    cards.forEach((card) => {
      const categories = (card.dataset.category || "").split(/\s+/);
      const matchesCat = activeCategory === "all" || categories.includes(activeCategory);
      const text = card.textContent?.toLowerCase() || "";
      const matchesQuery = !q || text.includes(q);
      card.hidden = !(matchesCat && matchesQuery);
    });
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCategory = btn.dataset.category || "all";
      filterBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      updateCards();
    });
  });

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      updateCards();
    });
  }

  if (searchForm) {
    searchForm.addEventListener("submit", (event) => {
      // Prevent page reload on static demo; remove this line when wired to search.php
      event.preventDefault();
      updateCards();
    });
  }
}

function formatMoney(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(amount);
}

function initRecordSale() {
  const dialog = document.getElementById("record-sale-dialog");
  const form = document.getElementById("record-sale-form");
  const openBtns = document.querySelectorAll("[data-open-sale]");
  const closeBtn = document.getElementById("close-sale-dialog");
  const cancelBtn = document.getElementById("cancel-sale-dialog");

  const customerInput = document.getElementById("sale-customer");
  const itemSelect = document.getElementById("sale-item");
  const qtyInput = document.getElementById("sale-qty");
  const totalPreview = document.getElementById("sale-total-preview");
  const submitBtn = document.getElementById("submit-sale-btn");

  const balanceEl = document.getElementById("wallet-balance");
  const submetricsEl = document.getElementById("wallet-submetrics");
  const balanceToggleBtn = document.getElementById("toggle-balance-btn");
  const targetText = document.getElementById("revenue-target-text");
  const targetProgress = document.getElementById("revenue-target-progress");
  const activityList = document.getElementById("activity-list");
  const statusToast = document.getElementById("sale-status-toast");

  if (!dialog || !form || !itemSelect || !qtyInput) return;

  let cashBalance = 42850;
  let arBalance = 8420;
  const apBalance = 3150;
  let monthlyRevenue = 38400;
  const monthlyGoal = 50000;

  function computeTotal() {
    const selectedOption = itemSelect.options[itemSelect.selectedIndex];
    const unitPrice = Number(selectedOption?.dataset.price || 0);
    const qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
    const total = unitPrice * qty;
    const formatted = formatMoney(total);
    if (totalPreview) totalPreview.textContent = formatted;
    if (submitBtn) submitBtn.textContent = `Record Sale • ${formatted}`;
    return { total, qty, itemName: selectedOption?.dataset.name || "Item" };
  }

  openBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.sku) {
        itemSelect.value = btn.dataset.sku;
      }
      computeTotal();
      dialog.showModal();
      customerInput?.focus();
    });
  });

  [closeBtn, cancelBtn].forEach((btn) => {
    btn?.addEventListener("click", () => dialog.close());
  });

  itemSelect.addEventListener("change", computeTotal);
  qtyInput.addEventListener("input", () => {
    qtyInput.setCustomValidity("");
    computeTotal();
  });

  qtyInput.addEventListener("invalid", () => {
    qtyInput.setCustomValidity("Please enter a quantity of 1 or more.");
  });

  form.addEventListener("submit", (event) => {
    // Prevent page reload on static demo; remove when wired to record-sale.php
    event.preventDefault();
    if (!form.reportValidity()) return;

    const { total, qty, itemName } = computeTotal();
    const customer = customerInput?.value.trim() || "Walk-in Customer";
    const method = form.querySelector('input[name="payment_method"]:checked')?.value || "Card";
    const isInvoiceAR = method === "Invoice";

    if (isInvoiceAR) {
      arBalance += total;
    } else {
      cashBalance += total;
    }
    monthlyRevenue += total;

    if (balanceEl && submetricsEl) {
      const rawBalance = formatMoney(cashBalance);
      const rawSub = `AR ${formatMoney(arBalance).replace(/\.00$/, "")} • AP ${formatMoney(apBalance).replace(/\.00$/, "")}`;
      balanceEl.dataset.raw = rawBalance;
      submetricsEl.dataset.raw = rawSub;
      const isHidden = balanceToggleBtn?.getAttribute("aria-pressed") === "true";
      if (!isHidden) {
        balanceEl.textContent = rawBalance;
        submetricsEl.textContent = rawSub;
      }
    }

    if (targetText && targetProgress) {
      const pct = Math.min(100, Math.round((monthlyRevenue / monthlyGoal) * 100));
      targetText.textContent = `${formatMoney(monthlyRevenue).replace(/\.00$/, "")} of $50,000 (${pct}%)`;
      targetProgress.value = pct;
      targetProgress.textContent = `${pct}%`;
    }

    if (activityList) {
      const li = document.createElement("li");
      li.className = "activity-item";

      const left = document.createElement("div");
      left.className = "activity-left";

      const icon = document.createElement("span");
      icon.className = "activity-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "✓";

      const info = document.createElement("div");
      info.className = "activity-info";

      const title = document.createElement("p");
      title.className = "activity-title";
      title.textContent = `${itemName} ×${qty} • ${customer}`;

      const date = document.createElement("p");
      date.className = "activity-date";
      date.textContent = `${isInvoiceAR ? "Invoiced (AR)" : `Paid (${method})`} • Just now`;

      info.append(title, date);
      left.append(icon, info);

      const amount = document.createElement("span");
      amount.className = "activity-amount";
      if (!isInvoiceAR) amount.dataset.type = "credit";
      amount.textContent = `+${formatMoney(total)}`;

      li.append(left, amount);
      activityList.prepend(li);
    }

    if (statusToast) {
      statusToast.textContent = `Recorded sale: ${itemName} (×${qty}) for ${customer} — ${formatMoney(total)} via ${method}.`;
      statusToast.hidden = false;
    }

    form.reset();
    computeTotal();
    dialog.close();
  });
}

function initInventoryPage() {
  const grid = document.getElementById("catalog-grid");
  const statLow = document.getElementById("stat-low-stock");
  const statOut = document.getElementById("stat-out-stock");
  const statServices = document.getElementById("stat-services");
  const availText = document.getElementById("availability-text");
  const availProgress = document.getElementById("availability-progress");
  const visibleLabel = document.getElementById("visible-count-label");
  const quickFilters = document.querySelectorAll("[data-quick-filter]");
  const filterBtns = document.querySelectorAll(".filter-pill[data-category]");
  const toast = document.getElementById("inventory-status-toast");

  const addDialog = document.getElementById("add-item-dialog");
  const addForm = document.getElementById("add-item-form");
  const openAddBtn = document.getElementById("open-add-item-btn");
  const closeAddBtn = document.getElementById("close-add-item");
  const cancelAddBtn = document.getElementById("cancel-add-item");
  const stockQtyField = document.getElementById("stock-qty-field");
  const costPriceField = document.getElementById("cost-price-field");

  if (!grid || !statLow) return;

  function refreshInventoryStats() {
    const cards = Array.from(grid.querySelectorAll(".item-card"));
    let low = 0;
    let out = 0;
    let services = 0;

    cards.forEach((card) => {
      const cats = (card.dataset.category || "").split(/\s+/);
      if (cats.includes("low-stock")) low += 1;
      if (cats.includes("out-of-stock")) out += 1;
      if (cats.includes("service")) services += 1;
    });

    const total = cards.length;
    const available = total - out;
    const pct = total ? Math.round((available / total) * 100) : 100;

    statLow.textContent = String(low);
    if (statOut) statOut.textContent = String(out);
    if (statServices) statServices.textContent = String(services);
    if (availText) availText.textContent = `${available} of ${total} items available (${pct}%)`;
    if (availProgress) {
      availProgress.value = pct;
      availProgress.textContent = `${pct}%`;
    }
    if (visibleLabel) visibleLabel.textContent = `${total} items`;
  }

  function bindStepper(card) {
    const countEl = card.querySelector("[data-stock-count]");
    const badgeEl = card.querySelector("[data-stock-badge]");
    const decBtn = card.querySelector('[data-step="-1"]');
    const reorderAt = Number(card.dataset.reorder || 10);

    card.querySelectorAll(".stepper-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!countEl || !badgeEl) return;
        const delta = Number(btn.dataset.step || 0);
        const nextQty = Math.max(0, Number(countEl.textContent || 0) + delta);
        countEl.textContent = String(nextQty);
        if (decBtn) decBtn.disabled = nextQty === 0;

        if (nextQty === 0) {
          card.dataset.category = "product out-of-stock";
          badgeEl.dataset.tone = "danger";
          badgeEl.textContent = "Out of Stock";
        } else if (nextQty <= reorderAt) {
          card.dataset.category = "product low-stock";
          badgeEl.dataset.tone = "warning";
          badgeEl.textContent = "Low Stock";
        } else {
          card.dataset.category = "product";
          delete badgeEl.dataset.tone;
          badgeEl.textContent = "In Stock";
        }
        refreshInventoryStats();
      });
    });
  }

  grid.querySelectorAll(".item-card[data-stock-item]").forEach(bindStepper);

  quickFilters.forEach((tile) => {
    tile.addEventListener("click", () => {
      const targetCat = tile.dataset.quickFilter;
      const matchingPill = Array.from(filterBtns).find((b) => b.dataset.category === targetCat);
      matchingPill?.click();
    });
  });

  if (addDialog && addForm && openAddBtn) {
    openAddBtn.addEventListener("click", () => {
      addDialog.showModal();
      document.getElementById("item-name")?.focus();
    });

    [closeAddBtn, cancelAddBtn].forEach((btn) => {
      btn?.addEventListener("click", () => addDialog.close());
    });

    addForm.querySelectorAll('input[name="item_type"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        const isService = radio.value === "service";
        if (stockQtyField) stockQtyField.hidden = isService;
        if (costPriceField) costPriceField.hidden = isService;
      });
    });

    addForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!addForm.reportValidity()) return;

      const type = addForm.querySelector('input[name="item_type"]:checked')?.value || "product";
      const name = document.getElementById("item-name")?.value.trim() || "New Item";
      const sku = document.getElementById("item-sku")?.value.trim() || "SKU-NEW";
      const sellPrice = Number(document.getElementById("item-sell-price")?.value || 0);
      const costPrice = Number(document.getElementById("item-cost-price")?.value || 0);
      const stockQty = Math.max(0, parseInt(document.getElementById("item-stock-qty")?.value || "0", 10));

      const card = document.createElement("article");
      card.className = "item-card";

      const top = document.createElement("div");
      top.className = "item-card-top";
      const badge = document.createElement("span");
      badge.className = "item-type-badge";
      const skuEl = document.createElement("span");
      skuEl.className = "item-sku";
      skuEl.textContent = sku;

      const meta = document.createElement("div");
      meta.className = "item-meta";
      const title = document.createElement("h3");
      title.className = "item-title";
      title.textContent = name;

      const footer = document.createElement("div");
      footer.className = "item-footer";
      const priceEl = document.createElement("span");
      priceEl.className = "item-price";
      priceEl.textContent = formatMoney(sellPrice);

      if (type === "service") {
        card.dataset.category = "service";
        badge.dataset.tone = "service";
        badge.textContent = "Service";
        const detail = document.createElement("p");
        detail.className = "item-detail";
        detail.textContent = "Service rate • No stock tracking";
        meta.append(title, detail);

        const activeTag = document.createElement("span");
        activeTag.className = "item-sku";
        activeTag.textContent = "Active";
        footer.append(priceEl, activeTag);
      } else {
        card.dataset.stockItem = "";
        card.dataset.reorder = "10";
        badge.dataset.stockBadge = "";
        if (stockQty === 0) {
          card.dataset.category = "product out-of-stock";
          badge.dataset.tone = "danger";
          badge.textContent = "Out of Stock";
        } else if (stockQty <= 10) {
          card.dataset.category = "product low-stock";
          badge.dataset.tone = "warning";
          badge.textContent = "Low Stock";
        } else {
          card.dataset.category = "product";
          badge.textContent = "In Stock";
        }

        const pricing = document.createElement("div");
        pricing.className = "inventory-pricing";
        const costSpan = document.createElement("span");
        costSpan.textContent = `Cost: ${formatMoney(costPrice).replace(/\.00$/, "")}`;
        const marginPct = sellPrice > 0 ? Math.round(((sellPrice - costPrice) / sellPrice) * 100) : 0;
        const marginSpan = document.createElement("span");
        marginSpan.className = "inventory-margin";
        marginSpan.textContent = `${marginPct}% margin`;
        pricing.append(costSpan, marginSpan);
        meta.append(title, pricing);

        const stepper = document.createElement("div");
        stepper.className = "stock-stepper";
        const dec = document.createElement("button");
        dec.type = "button";
        dec.className = "stepper-btn";
        dec.dataset.step = "-1";
        dec.textContent = "-";
        dec.disabled = stockQty === 0;
        const count = document.createElement("span");
        count.className = "stepper-count";
        count.dataset.stockCount = "";
        count.textContent = String(stockQty);
        const inc = document.createElement("button");
        inc.type = "button";
        inc.className = "stepper-btn";
        inc.dataset.step = "1";
        inc.textContent = "+";
        stepper.append(dec, count, inc);
        footer.append(priceEl, stepper);
      }

      top.append(badge, skuEl);
      card.append(top, meta, footer);
      grid.prepend(card);
      if (type === "product") bindStepper(card);

      refreshInventoryStats();
      if (toast) {
        toast.textContent = `Added ${type}: ${name} (${sku}) at ${formatMoney(sellPrice)}.`;
        toast.hidden = false;
      }

      addForm.reset();
      if (stockQtyField) stockQtyField.hidden = false;
      if (costPriceField) costPriceField.hidden = false;
      addDialog.close();
    });
  }
}

initTheme();
initBalancePrivacyToggle();
initCatalogFilter();
initRecordSale();
initInventoryPage();
